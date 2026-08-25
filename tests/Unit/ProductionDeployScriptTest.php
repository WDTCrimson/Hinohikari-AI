<?php

test('production deployment migrates then clears runtime caches after running tests', function () {
    $script = file_get_contents(dirname(__DIR__, 2).'/scripts/deploy-production.sh');

    expect($script)->not->toBeFalse();

    $pullPosition = strpos($script, 'git pull');
    $migrationPosition = strpos($script, 'php artisan migrate --force');
    $testPosition = strpos($script, 'php artisan test');
    $clearPosition = strpos($script, 'php artisan optimize:clear');

    expect($pullPosition)->not->toBeFalse()
        ->and($migrationPosition)->not->toBeFalse()
        ->and($migrationPosition)->toBeGreaterThan($pullPosition)
        ->and($testPosition)->not->toBeFalse()
        ->and($testPosition)->toBeGreaterThan($migrationPosition)
        ->and($clearPosition)->not->toBeFalse()
        ->and($clearPosition)->toBeGreaterThan($testPosition)
        ->and(trim(substr($script, $clearPosition)))->toBe('php artisan optimize:clear');
});
