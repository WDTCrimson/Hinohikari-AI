# Production view-cache 500 — 2026-08-25

## Debug report

- **Symptom:** The production login page returned HTTP 500 immediately after deployment.
- **Root cause:** Focused tests ran as the `crimson` deploy user after `php artisan optimize:clear`. Those tests compiled Blade views owned by `crimson`, but PHP-FPM runs as `www-data` and could not update their timestamps. Laravel failed with `touch(): Utime failed: Operation not permitted`.
- **Fix:** Cleared compiled views so PHP-FPM regenerated them as `www-data`. Added `scripts/deploy-production.sh`, which runs builds and tests before making `php artisan optimize:clear` the final deployment step.
- **Evidence:** `/login` returned HTTP 200 after the cache clear; generated views were owned by `www-data`; an authenticated production voice request returned HTTP 200 with `audio/mpeg`.
- **Regression test:** `tests/Unit/ProductionDeployScriptTest.php` verifies cache clearing remains after test execution and is the final deploy operation.
- **Related:** A default-ACL approach was tested and rejected because file creation modes reduced the effective ACL mask to read/execute, so it did not guarantee cross-user write access.
- **Status:** DONE
