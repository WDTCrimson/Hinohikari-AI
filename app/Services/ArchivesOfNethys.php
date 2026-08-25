<?php

namespace App\Services;

use DOMDocument;
use DOMElement;
use DOMNode;
use DOMXPath;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class ArchivesOfNethys
{
    /**
     * Search the official Starfinder 1e archive when the pilot is asking a
     * rules question. Lookup failures deliberately return no context so chat
     * remains available when the archive is down.
     */
    public function contextFor(string $message): ?string
    {
        if (! config('services.archives_of_nethys.enabled') || ! $this->shouldSearch($message)) {
            return null;
        }

        $query = $this->searchQuery($message);

        if ($query === '') {
            return null;
        }

        try {
            /** @var array<int, array{title: string, url: string, excerpt: string}> $results */
            $results = Cache::remember(
                'archives-of-nethys:sf1e:'.hash('sha256', mb_strtolower($query)),
                now()->addHours(12),
                fn (): array => $this->search($query),
            );
        } catch (Throwable) {
            return null;
        }

        if ($results === []) {
            return null;
        }

        return "Archives of Nethys — Starfinder 1e lookup for \"{$query}\":\n\n"
            .collect($results)->map(
                fn (array $result): string => "{$result['title']}\nSource: {$result['url']}\n{$result['excerpt']}",
            )->implode("\n\n---\n\n");
    }

    private function shouldSearch(string $message): bool
    {
        if (preg_match('/\b(?:archives? of nethys|aonsrd|nethys)\b/iu', $message) === 1) {
            return true;
        }

        if (! str_contains($message, '?')) {
            return false;
        }

        return preg_match(
            '/\b(?:rule|mechanic|check|dc|armor class|ac|stamina|resolve|saving throw|attack|damage|cover|range|spell|feat|class|theme|race|species|condition|action|reaction|weapon|armor|gear|item|starship|vehicle|skill|combat|initiative|level|rank)\b/iu',
            $message,
        ) === 1;
    }

    private function searchQuery(string $message): string
    {
        $query = preg_replace('/[^\p{L}\p{N}\s]/u', ' ', $message) ?? '';
        $query = preg_replace('/\b(?:please|could|would|you|search|look|up|check|find|archives?|of|nethys|aonsrd|for|me|starfinder|rules?)\b/iu', ' ', $query) ?? $query;

        return mb_substr(Str::squish($query), 0, 120);
    }

    /**
     * @return array<int, array{title: string, url: string, excerpt: string}>
     */
    private function search(string $query): array
    {
        $siteUrl = rtrim((string) config('services.archives_of_nethys.site_url'), '/');
        $response = Http::accept('text/html')
            ->withUserAgent('STARFRIT shipboard assistant/1.0')
            ->connectTimeout(3)
            ->timeout(8)
            ->get($siteUrl.'/Search.aspx', [
                'Query' => $query,
                'Filter' => '111111111111111',
                'AllTerms' => 'True',
            ]);

        if (! $response->successful()) {
            return [];
        }

        $document = $this->document($response->body());

        if (! $document instanceof DOMDocument) {
            return [];
        }

        $links = [];
        $xpath = new DOMXPath($document);
        $nodes = $xpath->query('//*[@id="ctl00_MainContent_SearchOutput"]//a[@href]');

        if ($nodes === false) {
            return [];
        }

        foreach ($nodes as $node) {
            if (! $node instanceof DOMElement) {
                continue;
            }

            $href = html_entity_decode($node->getAttribute('href'), ENT_QUOTES | ENT_HTML5, 'UTF-8');

            if ($href === '' || str_starts_with($href, 'http') || ! str_contains($href, '.aspx')) {
                continue;
            }

            $url = $siteUrl.'/'.ltrim($href, '/');

            if (isset($links[$url])) {
                continue;
            }

            $links[$url] = Str::squish($node->textContent);

            if (count($links) === 2) {
                break;
            }
        }

        $results = [];

        foreach ($links as $url => $title) {
            $page = Http::accept('text/html')
                ->withUserAgent('STARFRIT shipboard assistant/1.0')
                ->connectTimeout(3)
                ->timeout(8)
                ->get($url);

            if (! $page->successful()) {
                continue;
            }

            $pageDocument = $this->document($page->body());

            if (! $pageDocument instanceof DOMDocument) {
                continue;
            }

            $mainNodes = (new DOMXPath($pageDocument))->query('//*[@id="main"]');
            $main = $mainNodes !== false ? $mainNodes->item(0) : null;
            $excerpt = $main instanceof DOMNode ? Str::squish($main->textContent) : '';

            if ($excerpt === '') {
                continue;
            }

            $results[] = [
                'title' => $title,
                'url' => $url,
                'excerpt' => Str::limit($excerpt, 2600, '…'),
            ];
        }

        return $results;
    }

    private function document(string $html): ?DOMDocument
    {
        $document = new DOMDocument;
        $previous = libxml_use_internal_errors(true);
        $loaded = $document->loadHTML($html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        return $loaded ? $document : null;
    }
}
