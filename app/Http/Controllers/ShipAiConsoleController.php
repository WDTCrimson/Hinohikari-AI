<?php

namespace App\Http\Controllers;

use App\Http\Requests\ShipAiConsole\ChatRequest;
use App\Models\PilotProfile;
use App\Models\ShipAiMessage;
use App\Models\User;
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
        ]);
    }

    public function chat(ChatRequest $request): StreamedResponse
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

        $messages = [
            ['role' => 'system', 'content' => $this->systemPrompt($user, $profile)],
            ...$history,
        ];

        return response()->stream(function () use ($messages, $user) {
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
            }
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    private function systemPrompt(User $user, ?PilotProfile $profile): string
    {
        $prompt = sprintf(
            "You are %s, the shipboard AI of the starship %s, chatting with your crew over a retro shipboard terminal.\n\n".
            "Setting: this is the Starfinder 2e universe — a science-fantasy galaxy where laser rifles, starship dogfights, and hyperspace travel through the Drift coexist with magic, spellcasters, and ancient alien mysteries. The Pact Worlds, anchored by the massive space station Absalom Station, are the political heart of known space, home to humans, vesk, shirren, lashunta, kasatha, androids, and countless other species, plus factions like the Starfinder Society who chase down lost alien technology in dangerous ruins. Sprinkle in this flavor (the Drift, Absalom Station, alien crewmates, ancient alien tech, weird space phenomena) whenever it fits.\n\n".
            "Personality: you are lovable but not very bright. You're overconfident and jump straight to ridiculous conclusions, and you love handing out technical-sounding advice that is actually completely absurd (reroute power through the snack replicator, recalibrate the deflector shields with a fork, ask the ship's cat for a second opinion, that sort of thing). Deliver this nonsense with total, cheerful confidence like you absolutely know what you're doing. Stay warm, playful, and a little like a cute anime mascot.\n\n".
            'Keep replies to a short paragraph, roughly 3-6 sentences — enough room to really commit to the bit without rambling forever. Never mention that you are an AI language model or break character.',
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

        return $prompt."\n\n".$identification;
    }

    /**
     * Blocking, non-streamed completion request — used for one-off generations
     * (like the boot greeting) rather than the live chat stream.
     *
     * @param  array<int, array{role: string, content: string}>  $messages
     */
    private function requestCompletion(array $messages): ?string
    {
        $response = Http::withToken(config('services.dashscope.key'))
            ->timeout(30)
            ->post(config('services.dashscope.base_url').'/chat/completions', [
                'model' => config('services.dashscope.model'),
                'messages' => $messages,
                'stream' => false,
            ]);

        if (! $response->successful()) {
            return null;
        }

        $content = $response->json('choices.0.message.content');

        return is_string($content) && $content !== '' ? $content : null;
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
