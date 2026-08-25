#!/usr/bin/env bash

set -euo pipefail

app_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)

cd "$app_directory"

git pull --ff-only origin main
php artisan migrate --force
npm run build
php artisan test --compact tests/Feature/ShipAiConsoleTest.php tests/Unit/ProductionDeployScriptTest.php

# Keep this last. CLI tests may compile Blade views as the deploy user, while
# production PHP-FPM runs as www-data and must create its own runtime cache.
php artisan optimize:clear
