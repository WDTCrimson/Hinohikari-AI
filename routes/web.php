<?php

use App\Http\Controllers\ShipAiConsoleController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/', [ShipAiConsoleController::class, 'index'])->name('home');

    Route::post('ship-ai-console/chat', [ShipAiConsoleController::class, 'chat'])
        ->name('ship-ai-console.chat');

    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
