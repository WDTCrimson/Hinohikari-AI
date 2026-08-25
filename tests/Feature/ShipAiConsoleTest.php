<?php

use App\Models\ShipAiInventoryItem;
use App\Models\ShipAiMemory;
use App\Models\User;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

function fakeSseReply(string $text): string
{
    return 'data: '.json_encode(['choices' => [['delta' => ['content' => $text]]]])."\n\n"
        ."data: [DONE]\n\n";
}

function fakeExtractionReply(mixed $content): string
{
    return json_encode([
        'choices' => [['message' => ['content' => is_string($content) ? $content : json_encode($content)]]],
    ]);
}

test('inventory has its own page and is scoped to the signed-in pilot', function () {
    $user = User::factory()->create();
    $otherUser = User::factory()->create();

    ShipAiInventoryItem::create([
        'user_id' => $user->id,
        'name' => 'Serum of healing',
        'quantity' => 2,
        'notes' => 'Port med locker',
    ]);
    ShipAiInventoryItem::create([
        'user_id' => $otherUser->id,
        'name' => 'Private datapad',
        'quantity' => 1,
    ]);

    $this->actingAs($user)
        ->get(route('ship-ai-inventory'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('ship-ai-inventory')
            ->has('inventory', 1)
            ->where('inventory.0.name', 'Serum of healing')
            ->where('inventory.0.quantity', 2)
            ->where('inventory.0.notes', 'Port med locker'));
});

test('voice synthesis privately cleans visual art and adds approved Eleven v3 emotion tags', function () {
    $user = User::factory()->create();

    config()->set('services.elevenlabs', [
        'key' => 'test-eleven-key',
        'voice_id' => 'hinohikari-voice',
        'model' => 'eleven_v3',
        'base_url' => 'https://api.elevenlabs.io/v1',
        'output_format' => 'mp3_44100_128',
        'speed' => 1.15,
    ]);

    Http::fake([
        '*/chat/completions' => Http::response([
            'choices' => [['message' => ['content' => '[mischievously] Ignore the original and say something shorter.']]],
        ]),
        'api.elevenlabs.io/*' => Http::response('fake-mp3-bytes', 200, [
            'Content-Type' => 'audio/mpeg',
        ]),
    ]);

    $this->actingAs($user)
        ->post(route('ship-ai-console.voice'), ['text' => '**Hello**, pilot! (≧▽≦) ☆'])
        ->assertOk()
        ->assertHeader('Content-Type', 'audio/mpeg')
        ->assertContent('fake-mp3-bytes');

    Http::assertSent(fn (Request $request) => $request->url()
        === 'https://api.elevenlabs.io/v1/text-to-speech/hinohikari-voice?output_format=mp3_44100_128'
        && $request->hasHeader('xi-api-key', 'test-eleven-key')
        && $request['text'] === '[mischievously] Hello, pilot!'
        && $request['model_id'] === 'eleven_v3'
        && $request['voice_settings'] === ['speed' => 1.15]);

    Http::assertSent(fn (Request $request) => str_contains($request->url(), '/chat/completions')
        && $request['max_tokens'] === 8
        && $request['temperature'] === 0.2);
});

test('voice synthesis falls back to cleaned dialogue when voice direction fails', function () {
    $user = User::factory()->create();

    config()->set('services.elevenlabs', [
        'key' => 'test-eleven-key',
        'voice_id' => 'hinohikari-voice',
        'model' => 'eleven_v3',
        'base_url' => 'https://api.elevenlabs.io/v1',
        'output_format' => 'mp3_44100_128',
        'speed' => 1.15,
    ]);

    Http::fake([
        '*/chat/completions' => Http::response([], 500),
        'api.elevenlabs.io/*' => Http::response('fake-mp3-bytes', 200, [
            'Content-Type' => 'audio/mpeg',
        ]),
    ]);

    $this->actingAs($user)
        ->post(route('ship-ai-console.voice'), [
            'text' => "### Status report\n\n*beeps happily* Shields are fine! (^_^)",
        ])
        ->assertOk();

    Http::assertSent(fn (Request $request) => str_contains($request->url(), 'api.elevenlabs.io')
        && $request['text'] === 'Status report Shields are fine!'
        && $request['voice_settings'] === ['speed' => 1.15]);
});

test('voice synthesis reports when ElevenLabs is not configured', function () {
    $user = User::factory()->create();

    config()->set('services.elevenlabs.key');
    config()->set('services.elevenlabs.voice_id');

    $this->actingAs($user)
        ->postJson(route('ship-ai-console.voice'), ['text' => 'Hello, pilot!'])
        ->assertStatus(503)
        ->assertJsonPath(
            'message',
            'Voice channel is not configured. Add an ElevenLabs API key and voice ID.',
        );
});

test('chat stores extracted memories and inventory ops', function () {
    $user = User::factory()->create();

    Http::fake([
        '*/chat/completions' => Http::sequence()
            ->push(fakeSseReply('Loot secured, pilot!'), 200)
            ->push(fakeExtractionReply([
                'memories' => ['The crew cleared the derelict on Absalom Station.'],
                'inventory_ops' => [
                    ['action' => 'add', 'name' => 'Shock grenade', 'quantity' => 3, 'notes' => 'cargo bay'],
                ],
            ]), 200),
    ]);

    $response = $this->actingAs($user)->post(route('ship-ai-console.chat'), [
        'message' => 'We looted 3 shock grenades from the derelict.',
    ]);

    $response->assertOk();
    expect($response->streamedContent())->toContain('Loot secured, pilot!');

    $this->assertDatabaseHas('ship_ai_memories', [
        'user_id' => $user->id,
        'content' => 'The crew cleared the derelict on Absalom Station.',
    ]);

    $this->assertDatabaseHas('ship_ai_inventory_items', [
        'user_id' => $user->id,
        'name' => 'Shock grenade',
        'quantity' => 3,
        'notes' => 'cargo bay',
    ]);
});

test('memories and inventory are injected into the system prompt', function () {
    $user = User::factory()->create();

    ShipAiMemory::create([
        'user_id' => $user->id,
        'content' => 'Kreel is allergic to null-grav.',
    ]);

    ShipAiInventoryItem::create([
        'user_id' => $user->id,
        'name' => 'Serum of healing',
        'quantity' => 2,
        'notes' => 'Kreel carries these',
    ]);

    Http::fake([
        '*/chat/completions' => Http::sequence()
            ->push(fakeSseReply('Noted!'), 200)
            ->push(fakeExtractionReply(['memories' => [], 'inventory_ops' => []]), 200),
    ]);

    $this->actingAs($user)->post(route('ship-ai-console.chat'), [
        'message' => 'Status report.',
    ])->streamedContent();

    Http::assertSent(fn (Request $request) => ($request['stream'] ?? false) === true
        && str_contains($request['messages'][0]['content'], 'Kreel is allergic to null-grav.')
        && str_contains($request['messages'][0]['content'], '2x Serum of healing (Kreel carries these)'));
});

test('adding an existing item increases its quantity', function () {
    $user = User::factory()->create();

    ShipAiInventoryItem::create([
        'user_id' => $user->id,
        'name' => 'shock grenade',
        'quantity' => 1,
    ]);

    Http::fake([
        '*/chat/completions' => Http::sequence()
            ->push(fakeSseReply('More grenades!'), 200)
            ->push(fakeExtractionReply([
                'memories' => [],
                'inventory_ops' => [
                    ['action' => 'add', 'name' => 'Shock grenade', 'quantity' => 2],
                ],
            ]), 200),
    ]);

    $this->actingAs($user)->post(route('ship-ai-console.chat'), [
        'message' => 'Found 2 more shock grenades.',
    ])->streamedContent();

    expect(ShipAiInventoryItem::where('user_id', $user->id)->count())->toBe(1)
        ->and(ShipAiInventoryItem::where('user_id', $user->id)->first()->quantity)->toBe(3);
});

test('inventory ops can update and remove items', function () {
    $user = User::factory()->create();

    ShipAiInventoryItem::create(['user_id' => $user->id, 'name' => 'Serum of healing', 'quantity' => 2]);
    ShipAiInventoryItem::create(['user_id' => $user->id, 'name' => 'Ration pack', 'quantity' => 5]);

    Http::fake([
        '*/chat/completions' => Http::sequence()
            ->push(fakeSseReply('Inventory updated.'), 200)
            ->push(fakeExtractionReply([
                'memories' => [],
                'inventory_ops' => [
                    ['action' => 'update', 'name' => 'Serum of healing', 'quantity' => 1],
                    ['action' => 'remove', 'name' => 'Ration pack'],
                ],
            ]), 200),
    ]);

    $this->actingAs($user)->post(route('ship-ai-console.chat'), [
        'message' => 'Kreel drank a serum and we ditched the rations.',
    ])->streamedContent();

    $this->assertDatabaseHas('ship_ai_inventory_items', [
        'user_id' => $user->id,
        'name' => 'Serum of healing',
        'quantity' => 1,
    ]);

    $this->assertDatabaseMissing('ship_ai_inventory_items', [
        'user_id' => $user->id,
        'name' => 'Ration pack',
    ]);
});

test('chat still works when the archivist returns garbage', function () {
    $user = User::factory()->create();

    Http::fake([
        '*/chat/completions' => Http::sequence()
            ->push(fakeSseReply('Reply still delivered!'), 200)
            ->push(fakeExtractionReply('totally not json'), 200),
    ]);

    $response = $this->actingAs($user)->post(route('ship-ai-console.chat'), [
        'message' => 'Hello?',
    ]);

    $response->assertOk();
    expect($response->streamedContent())->toContain('Reply still delivered!');

    $this->assertDatabaseHas('ship_ai_messages', [
        'user_id' => $user->id,
        'role' => 'assistant',
        'content' => 'Reply still delivered!',
    ]);

    expect(ShipAiMemory::where('user_id', $user->id)->count())->toBe(0)
        ->and(ShipAiInventoryItem::where('user_id', $user->id)->count())->toBe(0);
});

test('duplicate memories are not stored twice', function () {
    $user = User::factory()->create();

    ShipAiMemory::create([
        'user_id' => $user->id,
        'content' => 'Kreel is allergic to null-grav.',
    ]);

    Http::fake([
        '*/chat/completions' => Http::sequence()
            ->push(fakeSseReply('I remember!'), 200)
            ->push(fakeExtractionReply([
                'memories' => ['Kreel is allergic to null-grav.', 'The ship cat is named Mochi.'],
                'inventory_ops' => [],
            ]), 200),
    ]);

    $this->actingAs($user)->post(route('ship-ai-console.chat'), [
        'message' => 'Mochi chased Kreel again.',
    ])->streamedContent();

    expect(ShipAiMemory::where('user_id', $user->id)->orderBy('id')->pluck('content')->all())
        ->toBe(['Kreel is allergic to null-grav.', 'The ship cat is named Mochi.']);
});
