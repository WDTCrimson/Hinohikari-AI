# Hinohikari AI

A conversational starship computer for Starfinder First Edition tabletop campaigns. Hinohikari combines a character-driven AI assistant with persistent campaign memory, shared party inventory, ship cargo and credit accounting in a single web application.

## Capabilities

- Streaming conversational responses through a configurable DashScope language model.
- Persistent campaign memories and pilot-specific profile context.
- Structured extraction of inventory, cargo and credit changes from conversations.
- Shared party inventory and ship cargo across authenticated pilot accounts.
- Credit transaction ledger with reasons for balance changes.
- Starfinder 1e rules context retrieved from Archives of Nethys.
- Optional ElevenLabs speech synthesis with dialogue cleanup, pacing and emotion direction.

## Architecture

The React console submits chat requests to Laravel. The backend assembles the conversation, pilot profile, campaign memory, shared state and relevant rules context before requesting a model response. Responses are streamed to the client. A separate extraction step interprets relevant conversation details and applies structured updates to persistent campaign state.

Voice synthesis is a separate server-side integration, keeping provider credentials out of the browser.

| Layer | Technology |
| --- | --- |
| Backend | PHP 8.3+, Laravel 13 |
| Frontend | React 19, TypeScript, Inertia 3 |
| Styling | Tailwind CSS 4, Radix UI |
| Language model | DashScope chat completions API |
| Speech | ElevenLabs |
| Authentication | Laravel Fortify |
| Validation | Pest, Larastan/PHPStan, Pint, ESLint, Prettier |

## Local development

Install PHP 8.3+, Composer, Node.js and npm. Configure a supported local database in the environment file.

```sh
composer setup
php artisan pilot:create
composer dev
```

The setup script installs dependencies, creates the environment file if needed, generates the application key, runs migrations and builds frontend assets. The development command starts Laravel, the queue listener and Vite.

Configure the following variables in the local `.env` file:

- `DASHSCOPE_API_KEY`, `DASHSCOPE_MODEL`, `DASHSCOPE_BASE_URL` for chat.
- `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` and optional model/output settings for speech.

Keep provider credentials outside version control. Chat and voice requests use external services and may incur usage charges.

## Quality checks

```sh
composer ci:check
npm run build
```

Feature tests cover shared campaign state, memory extraction and deduplication, inventory operations, credit reconciliation, rules context and speech preparation. Static analysis and frontend type checking are also configured.

## Project structure

- `app/Http/Controllers/`: chat streaming, voice synthesis and campaign state.
- `app/Services/`: rules reference integration.
- `app/Models/`: pilot profiles, messages, memories, inventory, cargo and credit transactions.
- `resources/`: React interface and styles.
- `database/migrations/`: persistent data schema.
- `tests/`: automated application checks.

## Scope and limitations

Hinohikari is an independent tabletop companion, not an official Starfinder product. It is designed around a shared party rather than isolated multi-tenant campaigns. Model-generated rules answers and state changes should be reviewed by players or the game master. This repository documents a personal project; production security and model accuracy are not guaranteed.
