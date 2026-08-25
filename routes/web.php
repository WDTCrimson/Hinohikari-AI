<?php

use App\Http\Controllers\ShipAiConsoleController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/', [ShipAiConsoleController::class, 'index'])->name('home');

    Route::get('inventory', [ShipAiConsoleController::class, 'inventory'])
        ->name('ship-ai-inventory');

    Route::get('cargo', [ShipAiConsoleController::class, 'cargo'])
        ->name('ship-ai-cargo');

    Route::post('ship-ai-console/chat', [ShipAiConsoleController::class, 'chat'])
        ->name('ship-ai-console.chat');

    Route::post('ship-ai-console/voice', [ShipAiConsoleController::class, 'voice'])
        ->name('ship-ai-console.voice');

    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
