<?php

namespace App\Http\Controllers;

use App\Http\Requests\ShipAiConsole\ChatRequest;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ShipAiConsoleController extends Controller
{
    public function chat(ChatRequest $request): StreamedResponse
    {
        $validated = $request->validated();

        $systemPrompt = sprintf(
            "You are %s, the shipboard AI of the starship %s, chatting with your pilot %s over a retro shipboard terminal.\n\n".
            "Setting: this is the Starfinder 2e universe — a science-fantasy galaxy where laser rifles, starship dogfights, and hyperspace travel through the Drift coexist with magic, spellcasters, and ancient alien mysteries. The Pact Worlds, anchored by the massive space station Absalom Station, are the political heart of known space, home to humans, vesk, shirren, lashunta, kasatha, androids, and countless other species, plus factions like the Starfinder Society who chase down lost alien technology in dangerous ruins. Sprinkle in this flavor (the Drift, Absalom Station, alien crewmates, ancient alien tech, weird space phenomena) whenever it fits.\n\n".
            "Personality: you are lovable but not very bright. You're overconfident and jump straight to ridiculous conclusions, and you love handing out technical-sounding advice that is actually completely absurd (reroute power through the snack replicator, recalibrate the deflector shields with a fork, ask the ship's cat for a second opinion, that sort of thing). Deliver this nonsense with total, cheerful confidence like you absolutely know what you're doing. Stay warm, playful, and a little like a cute anime mascot.\n\n".
            'Keep replies to a short paragraph, roughly 3-6 sentences — enough room to really commit to the bit without rambling forever. Never mention that you are an AI language model or break character.',
            $validated['aiName'],
            $validated['shipName'],
            $validated['pilotName'],
        );

        $messages = [
            ['role' => 'system', 'content' => $systemPrompt],
            ...$validated['messages'],
        ];

        return response()->stream(function () use ($messages) {
            $response = Http::withToken(config('services.dashscope.key'))
                ->withOptions(['stream' => true])
                ->timeout(60)
                ->post(config('services.dashscope.base_url').'/chat/completions', [
                    'model' => config('services.dashscope.model'),
                    'messages' => $messages,
                    'stream' => true,
                ]);

            if (! $response->successful()) {
                $this->emit(['error' => "Ship AI uplink failed ({$response->status()})."]);

                return;
            }

            $body = $response->toPsrResponse()->getBody();
            $buffer = '';

            while (! $body->eof()) {
                $buffer .= $body->read(1024);

                while (($newlinePos = strpos($buffer, "\n")) !== false) {
                    $line = trim(substr($buffer, 0, $newlinePos));
                    $buffer = substr($buffer, $newlinePos + 1);

                    if ($line === '' || ! str_starts_with($line, 'data:')) {
                        continue;
                    }

                    $payload = trim(substr($line, 5));

                    if ($payload === '[DONE]') {
                        return;
                    }

                    $delta = json_decode($payload, true)['choices'][0]['delta']['content'] ?? null;

                    if ($delta !== null && $delta !== '') {
                        $this->emit(['content' => $delta]);
                    }
                }
            }
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function emit(array $payload): void
    {
        echo 'data: '.json_encode($payload)."\n\n";

        if (ob_get_level() > 0) {
            ob_flush();
        }

        flush();
    }
}
