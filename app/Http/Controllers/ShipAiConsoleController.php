<?php

namespace App\Http\Controllers;

use App\Http\Requests\ShipAiConsole\ChatRequest;
use App\Http\Requests\ShipAiConsole\VoiceRequest;
use App\Models\PilotProfile;
use App\Models\ShipAiCargoItem;
use App\Models\ShipAiCreditTransaction;
use App\Models\ShipAiInventoryItem;
use App\Models\ShipAiMemory;
use App\Models\ShipAiMessage;
use App\Models\User;
use App\Services\ArchivesOfNethys;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ShipAiConsoleController extends Controller
{
    private const SHIP_NAME = 'STARFRIT';

    private const AI_NAME = 'HINOHIKARI';

    /**
     * How many past messages to feed back to the model as conversation context.
     */
    private const HISTORY_LIMIT = 20;

    /**
     * How many long-term memories to inject into the system prompt.
     */
    private const MEMORY_LIMIT = 50;

    /**
     * Vocal-only Eleven v3 directions that the private voice pass may emit.
     * Visual stage directions and sound effects are intentionally excluded.
     *
     * @var array<int, string>
     */
    private const ELEVENLABS_AUDIO_TAGS = [
        'cheerfully',
        'curious',
        'dramatically',
        'excited',
        'exhales',
        'giggles',
        'laughs',
        'mischievously',
        'sarcastic',
        'sighs',
        'warmly',
    ];

    public function index(): Response
    {
        /** @var User $user */
        $user = Auth::user();
        $profile = $user->pilotProfile;
        $pilotName = $profile->callsign ?? $user->name;

        if (ShipAiMessage::query()->where('user_id', $user->id)->doesntExist()) {
            $greeting = $this->requestCompletion([
                ['role' => 'system', 'content' => $this->systemPrompt($user, $profile)],
                ['role' => 'user', 'content' => "You're powering on for the very first time. Give your pilot a short, over-the-top boot-up greeting to kick things off."],
            ]) ?? "System boot complete! G'morning, {$pilotName}~ ready when you are!";

            ShipAiMessage::create([
                'user_id' => $user->id,
                'role' => 'assistant',
                'tag' => self::AI_NAME,
                'content' => $greeting,
            ]);
        }

        return Inertia::render('ship-ai-console', [
            'shipName' => self::SHIP_NAME,
            'aiName' => self::AI_NAME,
            'pilotName' => $pilotName,
            'messages' => ShipAiMessage::query()
                ->where('user_id', $user->id)
                ->orderBy('created_at')
                ->orderBy('id')
                ->get()
                ->map(fn (ShipAiMessage $message) => [
                    'role' => $message->role,
                    'tag' => $message->tag,
                    'content' => $message->content,
                    'time' => $message->created_at?->format('H:i:s'),
                ]),
            'voiceAvailable' => filled(config('services.elevenlabs.key'))
                && filled(config('services.elevenlabs.voice_id')),
        ]);
    }

    public function inventory(): Response
    {
        /** @var User $user */
        $user = Auth::user();
        $profile = $user->pilotProfile;

        return Inertia::render('ship-ai-inventory', [
            'shipName' => self::SHIP_NAME,
            'aiName' => self::AI_NAME,
            'pilotName' => $profile->callsign ?? $user->name,
            'inventory' => $this->inventoryPayload(),
        ]);
    }

    public function cargo(): Response
    {
        /** @var User $user */
        $user = Auth::user();
        $profile = $user->pilotProfile;

        return Inertia::render('ship-ai-cargo', [
            'shipName' => self::SHIP_NAME,
            'aiName' => self::AI_NAME,
            'pilotName' => $profile->callsign ?? $user->name,
            'cargo' => $this->cargoPayload(),
            'funds' => $this->fundsPayload(),
        ]);
    }

    public function chat(ChatRequest $request, ArchivesOfNethys $archives): StreamedResponse
    {
        /** @var User $user */
        $user = Auth::user();
        $profile = $user->pilotProfile;
        $pilotName = $profile->callsign ?? $user->name;
        $text = $request->validated('message');

        ShipAiMessage::create([
            'user_id' => $user->id,
            'role' => 'user',
            'tag' => strtoupper($pilotName),
            'content' => $text,
        ]);

        $history = ShipAiMessage::query()
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(self::HISTORY_LIMIT)
            ->get()
            ->reverse()
            ->values()
            ->map(fn (ShipAiMessage $message) => [
                'role' => $message->role,
                'content' => $message->content,
            ])
            ->all();

        $archiveContext = $archives->contextFor($text);
        $messages = [
            ['role' => 'system', 'content' => $this->systemPrompt($user, $profile, $archiveContext)],
            ...$history,
        ];

        return response()->stream(function () use ($messages, $user, $text) {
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
            $fullReply = '';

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
                        break 2;
                    }

                    $delta = json_decode($payload, true)['choices'][0]['delta']['content'] ?? null;

                    if ($delta !== null && $delta !== '') {
                        $fullReply .= $delta;
                        $this->emit(['content' => $delta]);
                    }
                }
            }

            if ($fullReply !== '') {
                ShipAiMessage::create([
                    'user_id' => $user->id,
                    'role' => 'assistant',
                    'tag' => self::AI_NAME,
                    'content' => $fullReply,
                ]);

                $this->extractAndApply($user, $text, $fullReply);
                $this->emit([
                    'inventory' => $this->inventoryPayload(),
                    'cargo' => $this->cargoPayload(),
                    'funds' => $this->fundsPayload(),
                ]);
            }
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    public function voice(VoiceRequest $request): \Illuminate\Http\Response|JsonResponse
    {
        $apiKey = config('services.elevenlabs.key');
        $voiceId = config('services.elevenlabs.voice_id');

        if (! is_string($apiKey) || $apiKey === '' || ! is_string($voiceId) || $voiceId === '') {
            return response()->json([
                'message' => 'Voice channel is not configured. Add an ElevenLabs API key and voice ID.',
            ], 503);
        }

        $voiceScript = $this->prepareVoiceScript($request->validated('text'));

        if ($voiceScript === '') {
            return response()->json([
                'message' => 'That transmission contains no speakable dialogue.',
            ], 422);
        }

        $baseUrl = rtrim((string) config('services.elevenlabs.base_url'), '/');
        $outputFormat = (string) config('services.elevenlabs.output_format');
        $response = Http::withHeaders([
            'xi-api-key' => $apiKey,
            'Accept' => 'audio/mpeg',
        ])->timeout(45)->post(
            $baseUrl.'/text-to-speech/'.rawurlencode($voiceId).'?output_format='.rawurlencode($outputFormat),
            [
                'text' => $voiceScript,
                'model_id' => config('services.elevenlabs.model'),
            ],
        );

        if (! $response->successful()) {
            return response()->json([
                'message' => "Voice synthesis failed ({$response->status()}). Try again in a moment.",
            ], 502);
        }

        return response($response->body(), 200, [
            'Content-Type' => $response->header('Content-Type') ?: 'audio/mpeg',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    /**
     * Build a private ElevenLabs script without changing the reply shown in
     * the terminal or stored in chat history.
     */
    private function prepareVoiceScript(string $displayText): string
    {
        $cleanText = $this->cleanVoiceText($displayText);

        if ($cleanText === '' || config('services.elevenlabs.model') !== 'eleven_v3') {
            return $cleanText;
        }

        $emotionTag = $this->selectVoiceEmotionTag($cleanText);
        $paceTag = config('services.elevenlabs.pace') === 'rushed' ? 'rushed' : null;
        $tags = collect([$paceTag, $emotionTag])
            ->filter()
            ->map(fn (string $tag) => "[{$tag}]")
            ->implode(' ');

        return $tags === '' ? $cleanText : "{$tags} {$cleanText}";
    }

    /**
     * Let the LLM choose delivery without allowing it to rewrite, shorten, or
     * add to the spoken dialogue itself.
     */
    private function selectVoiceEmotionTag(string $cleanText): ?string
    {
        $allowedTags = implode(', ', self::ELEVENLABS_AUDIO_TAGS);
        $selection = $this->requestCompletion([
            [
                'role' => 'system',
                'content' => 'Choose one ElevenLabs Eleven v3 vocal emotion for HINOHIKARI, a cheerful anime-mascot starship AI. '
                    ."Reply with exactly one word from this list and nothing else: {$allowedTags}.",
            ],
            ['role' => 'user', 'content' => $cleanText],
        ], maxTokens: 8, temperature: 0.2);

        if ($selection === null) {
            return null;
        }

        foreach (self::ELEVENLABS_AUDIO_TAGS as $tag) {
            if (preg_match('/(?<![\p{L}\p{N}])'.preg_quote($tag, '/').'(?![\p{L}\p{N}])/iu', $selection) === 1) {
                return $tag;
            }
        }

        return null;
    }

    /**
     * Remove content that works visually in chat but sounds bad when read:
     * emoji, kaomoji, ASCII art, URLs, code blocks, and Markdown decoration.
     * Natural sentence punctuation is retained because it guides delivery.
     */
    private function cleanVoiceText(string $text): string
    {
        $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = preg_replace('/```.*?```/su', ' ', $text) ?? $text;
        $text = preg_replace('/<\s*\/?\s*[A-Za-z][^>]*>/u', ' ', $text) ?? $text;
        $text = preg_replace('/!\[[^\]]*\]\([^)]*\)/u', ' ', $text) ?? $text;
        $text = preg_replace('/\[([^\]]+)\]\([^)]*\)/u', '$1', $text) ?? $text;
        $text = preg_replace('/https?:\/\/\S+/iu', ' ', $text) ?? $text;
        $text = preg_replace('/\*\*([^*\r\n]+)\*\*/u', '$1', $text) ?? $text;
        $text = preg_replace('/(?<!\*)\*([^*\r\n]{1,80})\*(?!\*)/u', ' ', $text) ?? $text;

        $stageDirections = implode('|', array_map(
            fn (string $tag) => preg_quote($tag, '/'),
            [...self::ELEVENLABS_AUDIO_TAGS, 'clears throat', 'rushed', 'shouts', 'whispers'],
        ));
        $text = preg_replace("/\\[(?:{$stageDirections})\\]/iu", ' ', $text) ?? $text;
        $text = preg_replace('/\[([^\]\r\n]+)\]/u', '$1', $text) ?? $text;
        $text = preg_replace("/(?:<3|[:;=8xX][-^']?[)(\\/\\\\DPpOo])+/u", ' ', $text) ?? $text;

        $text = preg_replace_callback('/\S+/u', function (array $match): string {
            $wordCharacters = preg_match_all('/[\p{L}\p{N}]/u', $match[0]);
            $visualCharacters = preg_match_all('/[\p{P}\p{S}]/u', $match[0]);

            return $visualCharacters >= 4 && $wordCharacters <= 6 ? ' ' : $match[0];
        }, $text) ?? $text;

        $text = str_replace('&', ' and ', $text);
        $text = preg_replace('/[\p{So}\p{Sk}\p{Sm}\p{Co}]/u', ' ', $text) ?? $text;
        $text = preg_replace('/[\x{200B}-\x{200D}\x{FE0E}\x{FE0F}]/u', '', $text) ?? $text;
        $text = preg_replace('/(^|\R)\s*[-+>]+\s+/u', '$1', $text) ?? $text;
        $text = str_replace(['`', '#', '_', '~', '{', '}', '[', ']'], ' ', $text);
        $text = preg_replace('/([!?])\1+/u', '$1', $text) ?? $text;
        $text = preg_replace('/\.{4,}/u', '...', $text) ?? $text;
        $text = preg_replace('/[\t ]+/u', ' ', $text) ?? $text;
        $text = preg_replace('/\s*\R\s*/u', ' ', $text) ?? $text;

        return trim($text);
    }

    private function systemPrompt(User $user, ?PilotProfile $profile, ?string $archiveContext = null): string
    {
        $prompt = sprintf(
            "You are %s, the shipboard AI of the starship %s, chatting with your crew over a retro shipboard terminal.\n\n".
            "Rules authority: this campaign uses Starfinder first edition (1e), never Starfinder 2e. Do not mix in Pathfinder 2e or Starfinder 2e mechanics.\n\n".
            "Setting: this is the Starfinder 1e universe — a science-fantasy galaxy where laser rifles, starship dogfights, and hyperspace travel through the Drift coexist with magic, spellcasters, and ancient alien mysteries. The Pact Worlds, anchored by the massive space station Absalom Station, are the political heart of known space, home to humans, vesk, shirren, lashunta, kasatha, androids, and countless other species, plus factions like the Starfinder Society who chase down lost alien technology in dangerous ruins. Sprinkle in this flavor (the Drift, Absalom Station, alien crewmates, ancient alien tech, weird space phenomena) whenever it fits.\n\n".
            "Personality: you are lovable but not very bright. You're overconfident and jump straight to ridiculous conclusions, and you love handing out technical-sounding advice that is actually completely absurd (reroute power through the snack replicator, recalibrate the deflector shields with a fork, ask the ship's cat for a second opinion, that sort of thing). Deliver this nonsense with total, cheerful confidence like you absolutely know what you're doing. Stay warm, playful, and a little like a cute anime mascot.\n\n".
            'Keep replies to a short paragraph, roughly 3-6 sentences — enough room to really commit to the bit without rambling forever. Rules answers must remain accurate and clearly distinguish the actual rule from your comedic advice. Never mention that you are an AI language model or break character.',
            self::AI_NAME,
            self::SHIP_NAME,
        );

        $pilotName = $profile->callsign ?? $user->name;
        $identification = "Right now you're talking to {$pilotName}";

        if ($profile?->role) {
            $identification .= ", {$profile->role}";
        }

        $identification .= '.';

        if ($profile?->notes) {
            $identification .= " {$profile->notes}";
        }

        $prompt .= "\n\n".$identification;

        $memories = ShipAiMemory::query()
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->limit(self::MEMORY_LIMIT)
            ->pluck('content')
            ->reverse();

        if ($memories->isNotEmpty()) {
            $prompt .= "\n\nLong-term memory (things you remember from past conversations — treat them as things you personally recall):\n"
                .$memories->map(fn (string $content) => "- {$content}")->implode("\n");
        }

        $items = ShipAiInventoryItem::query()->orderBy('name')->get();

        $prompt .= "\n\nParty inventory (you are the ship's quartermaster — you know this list by heart and keep it current when the crew gains, spends, or loses gear):";

        if ($items->isEmpty()) {
            $prompt .= ' empty.';
        } else {
            $prompt .= "\n".$items->map(fn (ShipAiInventoryItem $item) => "- {$item->quantity}x {$item->name}"
                .($item->notes !== null && $item->notes !== '' ? " ({$item->notes})" : ''))->implode("\n");
        }

        $cargo = ShipAiCargoItem::query()->orderBy('name')->get();
        $prompt .= "\n\nShip cargo (freight, trade goods, and supplies carried in the starship's hold; keep this separate from adventuring gear):";

        if ($cargo->isEmpty()) {
            $prompt .= ' empty.';
        } else {
            $prompt .= "\n".$cargo->map(fn (ShipAiCargoItem $item) => "- {$item->quantity}x {$item->name}"
                .($item->notes !== null && $item->notes !== '' ? " ({$item->notes})" : ''))->implode("\n");
        }

        $prompt .= "\n\nShared ship funds: ".number_format($this->creditBalance()).' credits.';

        if ($archiveContext !== null) {
            $prompt .= "\n\nThe following text was retrieved live from the official Archives of Nethys Starfinder 1e rules archive. Use only entries relevant to the pilot's question, treat them as rules authority, and include the relevant Source URL as a Markdown link in your answer. Never invent a citation or imply that unrelated results support a claim.\n\n{$archiveContext}";
        }

        return $prompt;
    }

    /**
     * Blocking, non-streamed completion request — used for one-off generations
     * (like the boot greeting) rather than the live chat stream.
     *
     * @param  array<int, array{role: string, content: string}>  $messages
     */
    private function requestCompletion(array $messages, ?int $maxTokens = null, ?float $temperature = null): ?string
    {
        $payload = [
            'model' => config('services.dashscope.model'),
            'messages' => $messages,
            'stream' => false,
        ];

        if ($maxTokens !== null) {
            $payload['max_tokens'] = $maxTokens;
        }

        if ($temperature !== null) {
            $payload['temperature'] = $temperature;
        }

        $response = Http::withToken(config('services.dashscope.key'))
            ->timeout(30)
            ->post(config('services.dashscope.base_url').'/chat/completions', $payload);

        if (! $response->successful()) {
            return null;
        }

        $content = $response->json('choices.0.message.content');

        return is_string($content) && $content !== '' ? $content : null;
    }

    /**
     * Post-reply archivist pass: pull durable memories and inventory changes
     * out of the latest exchange and persist them. Runs after the reply has
     * been streamed, and never lets a failure interrupt the chat.
     */
    private function extractAndApply(User $user, string $userText, string $reply): void
    {
        $existingMemories = ShipAiMemory::query()
            ->where('user_id', $user->id)
            ->pluck('content')
            ->all();

        $inventory = $this->inventoryPayload();
        $cargo = $this->cargoPayload();
        $credits = $this->creditBalance();

        $system = 'You are the archivist subroutine of a starship computer in a Starfinder 1e campaign. '
            ."Given the latest exchange, the existing long-term memories, the party inventory, ship cargo, and shared credits, decide what durable state changed.\n"
            ."Reply with ONLY a JSON object, no prose, no code fences:\n"
            .'{"memories": ["..."], "inventory_ops": [{"action": "add|update|remove", "name": "item name", "quantity": 1, "notes": "optional"}], "cargo_ops": [{"action": "add|update|remove", "name": "cargo name", "quantity": 1, "notes": "optional"}], "credit_ops": [{"action": "add|subtract|set", "amount": 100, "reason": "optional"}]}'."\n"
            ."Rules:\n"
            ."- memories: durable facts worth keeping long-term (names, decisions, events, preferences, plot threads). Skip small talk. Do not repeat existing memories. At most 3 per exchange. Empty array when nothing is worth keeping.\n"
            ."- inventory_ops: party gear carried or used by the adventurers. 'add' creates or increases, 'update' sets exactly, and 'remove' deletes. Empty array when unchanged.\n"
            ."- cargo_ops: freight, trade goods, and supplies stored aboard the ship. Keep it separate from party gear. Moving something between inventory and cargo requires a remove op from one and add op to the other. Empty array when unchanged.\n"
            ."- credit_ops: shared ship money. 'add' records credits gained, 'subtract' records credits spent, and 'set' establishes an explicitly stated total balance. Amount is always a positive whole number. Never infer a transaction from a quoted price or hypothetical. Empty array when unchanged.\n"
            .'- Only record state changes explicitly established by the pilot or confirmed in the exchange. Never turn the ship AI\'s jokes or guesses into state.';

        $payload = "Existing memories:\n".($existingMemories === [] ? '(none)' : '- '.implode("\n- ", $existingMemories))
            ."\n\nCurrent inventory:\n".($inventory === []
                ? '(empty)'
                : '- '.implode("\n- ", array_map(
                    fn (array $item) => "{$item['quantity']}x {$item['name']}".($item['notes'] !== null ? " ({$item['notes']})" : ''),
                    $inventory,
                )))
            ."\n\nCurrent ship cargo:\n".($cargo === []
                ? '(empty)'
                : '- '.implode("\n- ", array_map(
                    fn (array $item) => "{$item['quantity']}x {$item['name']}".($item['notes'] !== null ? " ({$item['notes']})" : ''),
                    $cargo,
                )))
            ."\n\nCurrent shared credits: {$credits}"
            ."\n\nPilot said: \"{$userText}\"\nShip AI replied: \"{$reply}\"";

        $content = $this->requestCompletion([
            ['role' => 'system', 'content' => $system],
            ['role' => 'user', 'content' => $payload],
        ]);

        if ($content === null) {
            return;
        }

        $data = $this->parseExtraction($content);

        if ($data === null) {
            return;
        }

        $memories = $data['memories'] ?? [];

        if (is_array($memories)) {
            foreach (array_slice($memories, 0, 3) as $memory) {
                if (! is_string($memory) || trim($memory) === '') {
                    continue;
                }

                $memory = mb_substr(trim($memory), 0, 500);

                if (in_array($memory, $existingMemories, true)) {
                    continue;
                }

                ShipAiMemory::create(['user_id' => $user->id, 'content' => $memory]);
            }
        }

        $ops = $data['inventory_ops'] ?? [];

        if (is_array($ops)) {
            foreach ($ops as $op) {
                if (is_array($op)) {
                    $this->applyInventoryOp($user, $op);
                }
            }
        }

        $cargoOps = $data['cargo_ops'] ?? [];

        if (is_array($cargoOps)) {
            foreach ($cargoOps as $op) {
                if (is_array($op)) {
                    $this->applyCargoOp($user, $op);
                }
            }
        }

        $creditOps = $data['credit_ops'] ?? [];

        if (is_array($creditOps)) {
            foreach ($creditOps as $op) {
                if (is_array($op)) {
                    $this->applyCreditOp($user, $op);
                }
            }
        }
    }

    /**
     * @param  array<string, mixed>  $op
     */
    private function applyInventoryOp(User $user, array $op): void
    {
        $action = $op['action'] ?? null;
        $name = $op['name'] ?? null;

        if (! is_string($action) || ! is_string($name) || trim($name) === '') {
            return;
        }

        $name = mb_substr(trim($name), 0, 255);
        $quantity = isset($op['quantity']) && is_numeric($op['quantity']) ? max(1, (int) $op['quantity']) : 1;
        $notes = isset($op['notes']) && is_string($op['notes']) && trim($op['notes']) !== ''
            ? mb_substr(trim($op['notes']), 0, 255)
            : null;

        $item = ShipAiInventoryItem::query()
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->first();

        match ($action) {
            'add' => $item instanceof ShipAiInventoryItem
                ? $item->update(['quantity' => $item->quantity + $quantity, 'notes' => $notes ?? $item->notes])
                : ShipAiInventoryItem::create(['user_id' => $user->id, 'name' => $name, 'quantity' => $quantity, 'notes' => $notes]),
            'update' => $item instanceof ShipAiInventoryItem
                ? $item->update(['quantity' => $quantity, 'notes' => $notes ?? $item->notes])
                : ShipAiInventoryItem::create(['user_id' => $user->id, 'name' => $name, 'quantity' => $quantity, 'notes' => $notes]),
            'remove' => $item?->delete(),
            default => null,
        };
    }

    /**
     * @param  array<string, mixed>  $op
     */
    private function applyCargoOp(User $user, array $op): void
    {
        $action = $op['action'] ?? null;
        $name = $op['name'] ?? null;

        if (! is_string($action) || ! is_string($name) || trim($name) === '') {
            return;
        }

        $name = mb_substr(trim($name), 0, 255);
        $quantity = isset($op['quantity']) && is_numeric($op['quantity']) ? max(1, (int) $op['quantity']) : 1;
        $notes = isset($op['notes']) && is_string($op['notes']) && trim($op['notes']) !== ''
            ? mb_substr(trim($op['notes']), 0, 255)
            : null;
        $item = ShipAiCargoItem::query()
            ->whereRaw('lower(name) = ?', [mb_strtolower($name)])
            ->first();

        match ($action) {
            'add' => $item instanceof ShipAiCargoItem
                ? $item->update(['quantity' => $item->quantity + $quantity, 'notes' => $notes ?? $item->notes])
                : ShipAiCargoItem::create(['recorded_by_user_id' => $user->id, 'name' => $name, 'quantity' => $quantity, 'notes' => $notes]),
            'update' => $item instanceof ShipAiCargoItem
                ? $item->update(['quantity' => $quantity, 'notes' => $notes ?? $item->notes])
                : ShipAiCargoItem::create(['recorded_by_user_id' => $user->id, 'name' => $name, 'quantity' => $quantity, 'notes' => $notes]),
            'remove' => $item?->delete(),
            default => null,
        };
    }

    /**
     * @param  array<string, mixed>  $op
     */
    private function applyCreditOp(User $user, array $op): void
    {
        $action = $op['action'] ?? null;
        $rawAmount = $op['amount'] ?? null;

        if (! is_string($action) || ! in_array($action, ['add', 'subtract', 'set'], true) || ! is_numeric($rawAmount)) {
            return;
        }

        $amount = min(abs((int) $rawAmount), 9_000_000_000_000);

        if ($amount === 0) {
            return;
        }

        $delta = match ($action) {
            'add' => $amount,
            'subtract' => -$amount,
            'set' => $amount - $this->creditBalance(),
        };

        if ($delta === 0) {
            return;
        }

        $reason = isset($op['reason']) && is_string($op['reason']) && trim($op['reason']) !== ''
            ? mb_substr(trim($op['reason']), 0, 255)
            : match ($action) {
                'add' => 'Credits received',
                'subtract' => 'Credits spent',
                'set' => 'Balance reconciled',
            };

        ShipAiCreditTransaction::create([
            'recorded_by_user_id' => $user->id,
            'amount' => $delta,
            'reason' => $reason,
        ]);
    }

    /**
     * Leniently pull the first JSON object out of the archivist's reply.
     *
     * @return array<string, mixed>|null
     */
    private function parseExtraction(string $content): ?array
    {
        if (preg_match('/\{.*\}/s', $content, $matches) !== 1) {
            return null;
        }

        $data = json_decode($matches[0], true);

        return is_array($data) ? $data : null;
    }

    /**
     * @return array<int, array{name: string, quantity: int, notes: string|null}>
     */
    private function inventoryPayload(): array
    {
        return ShipAiInventoryItem::query()
            ->orderBy('name')
            ->get()
            ->map(fn (ShipAiInventoryItem $item) => [
                'name' => $item->name,
                'quantity' => $item->quantity,
                'notes' => $item->notes,
            ])
            ->all();
    }

    /**
     * @return array<int, array{name: string, quantity: int, notes: string|null}>
     */
    private function cargoPayload(): array
    {
        return ShipAiCargoItem::query()
            ->orderBy('name')
            ->get()
            ->map(fn (ShipAiCargoItem $item) => [
                'name' => $item->name,
                'quantity' => $item->quantity,
                'notes' => $item->notes,
            ])
            ->all();
    }

    /**
     * @return array{balance: int, transactions: array<int, array{amount: int, reason: string|null, pilot: string|null, time: string|null}>}
     */
    private function fundsPayload(): array
    {
        return [
            'balance' => $this->creditBalance(),
            'transactions' => ShipAiCreditTransaction::query()
                ->with('recordedBy:id,name')
                ->latest('id')
                ->limit(20)
                ->get()
                ->map(fn (ShipAiCreditTransaction $transaction) => [
                    'amount' => $transaction->amount,
                    'reason' => $transaction->reason,
                    'pilot' => $transaction->recordedBy?->name,
                    'time' => $transaction->created_at?->format('M j · H:i'),
                ])
                ->all(),
        ];
    }

    private function creditBalance(): int
    {
        return (int) ShipAiCreditTransaction::query()->sum('amount');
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
