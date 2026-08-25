<?php

test('production deployment clears runtime caches after running tests', function () {
    $script = file_get_contents(dirname(__DIR__, 2).'/scripts/deploy-production.sh');

    expect($script)->not->toBeFalse();

    $testPosition = strpos($script, 'php artisan test');
    $clearPosition = strpos($script, 'php artisan optimize:clear');

    expect($testPosition)->not->toBeFalse()
        ->and($clearPosition)->not->toBeFalse()
        ->and($clearPosition)->toBeGreaterThan($testPosition)
        ->and(trim(substr($script, $clearPosition)))->toBe('php artisan optimize:clear');
});
