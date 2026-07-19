<?php

use App\Http\Controllers\ShipAiConsoleController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'ship-ai-console', [
    'shipName' => 'STARFRIT',
    'aiName' => 'HINOHIKARI',
    'pilotName' => 'Koshihikari',
    'accentColor' => 'magenta',
])->name('home');

Route::post('ship-ai-console/chat', [ShipAiConsoleController::class, 'chat'])
    ->name('ship-ai-console.chat');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
