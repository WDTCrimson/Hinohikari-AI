# Hinohikari AI

**A conversational starship computer and campaign management system for Starfinder First Edition.**

Hinohikari combines a character-driven language model with persistent memory, shared campaign resources, live rules retrieval and synthesized speech. The application uses conversation as an input mechanism for maintaining structured campaign state, rather than treating chat as an isolated interface.

The project explores how probabilistic AI services can be integrated into a conventional relational web application while keeping application operations under server-side control.

<p align="center">
  <img src="public/Hinohikari.png" alt="Hinohikari character artwork" width="220">
</p>

## Contents

- [Overview](#overview)
- [Features](#features)
- [System architecture](#system-architecture)
- [Conversational AI pipeline](#conversational-ai-pipeline)
- [Campaign state and persistence](#campaign-state-and-persistence)
- [Rules retrieval](#rules-retrieval)
- [Voice synthesis](#voice-synthesis)
- [Technology stack](#technology-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Application endpoints](#application-endpoints)
- [Testing and code quality](#testing-and-code-quality)
- [Repository structure](#repository-structure)
- [Security and limitations](#security-and-limitations)

## Overview

Tabletop role-playing campaigns produce a substantial amount of information that players must otherwise track manually: character details, equipment, trade goods, shared currency and ongoing story threads. Hinohikari provides an in-universe interface for accessing and updating that information.

The assistant portrays the shipboard computer of the starship STARFRIT, with a deliberately playful personality. Behind that character is a persistent application that distinguishes individual pilot conversations from shared party resources.

A typical interaction might involve a pilot reporting recovered supplies, asking a rules question or recording a purchase. The assistant responds conversationally, then a separate model invocation extracts relevant state changes for the backend to process.

## Features

| Capability | Implementation |
| --- | --- |
| Conversational terminal | Authenticated, retro-themed React interface with streamed model responses |
| Pilot profiles | Callsigns, roles and optional character notes |
| Conversation continuity | Per-user message history and durable memories |
| Party inventory | Shared adventuring equipment and quantities |
| Ship cargo | Separate tracking of freight, trade goods and supplies |
| Credit accounting | Signed transaction amounts, reasons and recording pilot |
| Rules assistance | Conditional retrieval from the Starfinder 1e Archives of Nethys |
| Voice output | Optional ElevenLabs text-to-speech with speech-specific preprocessing |
| Account management | Provisioned pilot accounts and Laravel authentication |

## System architecture

```mermaid
flowchart TD
    UI["React / Inertia terminal"] --> APP["Laravel application"]
    APP --> DB[("Relational database")]
    APP --> CTX["Prompt construction"]
    CTX --> AON["Archives of Nethys"]
    CTX --> LLM["DashScope language model"]
    LLM --> SSE["Streamed response"]
    SSE --> UI
    APP --> ARC["Archivist extraction pass"]
    ARC --> LLM
    ARC --> OPS["Server-side operation handlers"]
    OPS --> DB
    UI --> VOICE["Voice endpoint"]
    VOICE --> TTS["ElevenLabs"]
    TTS --> UI
```

The application uses Laravel and Inertia rather than a separately deployed frontend API. React renders the terminal, inventory and cargo pages, while Laravel manages authentication, persistence, external provider requests and response streaming.

The main application controller currently coordinates most AI orchestration. Rules retrieval is separated into its own service. Database operations are performed through Eloquent models.

## Conversational AI pipeline

### Context construction

Each chat request is associated with an authenticated pilot. The server saves the incoming message, retrieves the latest 20 messages in chronological order and builds the system prompt from several sources.

| Context | Scope |
| --- | --- |
| Persona and edition instructions | Application-defined |
| Callsign, role and character notes | Individual pilot |
| Recent messages | Latest 20 for the current pilot |
| Durable memories | Latest 50 for the current pilot |
| Inventory and cargo | Shared across the party |
| Credit balance | Shared across the party |
| Relevant rules excerpts | Retrieved conditionally for the request |

This is a bounded recent-history and relational-memory implementation. It does not depend on a vector database, embeddings or semantic memory search.

### Streaming transport

The backend calls the configured DashScope chat completions endpoint with streaming enabled. Incoming provider data is buffered and parsed line by line, allowing incomplete network chunks to be assembled before decoding.

Content deltas are accumulated into a complete response and forwarded to the browser using server-sent events. The response is saved after streaming, followed by a separate extraction pass.

```mermaid
sequenceDiagram
    participant P as Pilot
    participant B as Laravel
    participant D as Database
    participant M as Language model
    P->>B: Submit message
    B->>D: Save message and load context
    B->>M: Chat completion
    loop Response chunks
        M-->>B: Content delta
        B-->>P: SSE content event
    end
    B->>D: Save completed reply
    B->>M: Extract structured state changes
    M-->>B: JSON operation proposal
    B->>D: Apply supported operations
    B-->>P: Updated resource snapshots
```

### Structured state extraction

A second, non-streamed model request acts as an archivist. It receives the latest conversation exchange, existing memories, equipment, cargo and credit balance.

The model is prompted to return a JSON object with four operation groups. For example, a fictional pilot reporting newly acquired supplies could produce:

```json
{
  "memories": ["The crew recovered supplies from an abandoned station."],
  "inventory_ops": [
    {
      "action": "add",
      "name": "Medkit",
      "quantity": 2
    }
  ],
  "cargo_ops": [],
  "credit_ops": []
}
```

The backend parses the response and maps supported actions onto explicit application handlers. Unknown actions are ignored. Names, quantities, notes and amounts receive application-level checks and bounds before persistence.

The extraction prompt instructs the model to distinguish explicitly confirmed changes from hypothetical discussions, jokes and quoted prices. This instruction reduces ambiguity but does not guarantee correct extraction.

An unusable extraction response is skipped without discarding the already generated conversation reply.

## Campaign state and persistence

The project uses a relational data model to separate private conversation context from shared game resources.

| Model | Responsibility | Scope |
| --- | --- | --- |
| User | Authentication identity | Individual |
| PilotProfile | Callsign, role and character context | Individual |
| ShipAiMessage | User and assistant conversation history | Individual |
| ShipAiMemory | Durable extracted facts | Individual |
| ShipAiInventoryItem | Adventuring equipment | Party-wide |
| ShipAiCargoItem | Shipboard freight and supplies | Party-wide |
| ShipAiCreditTransaction | Signed credit changes and reasons | Party-wide |

### Memory management

The archivist may propose up to three durable memories per exchange. Empty entries are ignored, stored text is capped at 500 characters, and exact matches against existing memories are skipped.

Memory retrieval is scoped to the current user. Shared inventory, cargo and funds are loaded separately, so pilots can access common resources without receiving one another's conversation histories.

### Inventory and cargo

Both resource categories support adding, updating and removing items. Case-insensitive name matching lets an add operation increase the quantity of an existing entry rather than creating a new row for every acquisition.

Party inventory and ship cargo remain separate collections. Moving an item between them is represented as operations against both collections, not as a single implicit transfer.

### Credit ledger

Credits are represented as signed transaction entries rather than a mutable balance field. The current balance is calculated by summing the ledger.

Adding or spending credits records a positive or negative delta. Setting an explicitly stated balance computes the difference from the current total and records that adjustment with a reason. The cargo page exposes recent transactions alongside the resulting balance.

This retains the history of adjustments, but the ledger is for fictional campaign accounting and is not designed as a financial-grade audit system.

## Rules retrieval

Hinohikari targets Starfinder First Edition. The assistant's system instructions distinguish this edition from Starfinder 2e and Pathfinder.

The Archives of Nethys service uses a lightweight retrieval pipeline:

1. Detect explicit archive requests or questions containing relevant rules terminology.
2. Normalize the input into a bounded search query.
3. Retrieve matching results from the configured archive.
4. Fetch up to two result pages and extract their main text.
5. Limit each excerpt to 2,600 characters.
6. Cache results for 12 hours using a normalized query hash.
7. Add the excerpts, titles and source URLs to the model context.

The model is instructed to cite relevant source URLs when using retrieved information. Retrieval errors or empty results fall back to normal chat rather than making the rules provider a hard application dependency.

This is heuristic retrieval-augmented generation, not exhaustive rules indexing. Retrieved text and model answers still require review when resolving disputed mechanics.

## Voice synthesis

Voice is an optional, separate request pipeline. The displayed response and persisted chat transcript remain unchanged.

The server prepares a speech-specific version by removing URLs, code blocks, visual formatting, decorative symbols and unsuitable stage directions while retaining natural punctuation.

When Eleven v3 is configured, an additional completion request may select a vocal emotion from a fixed allowlist. The selected emotion and configured pacing direction are added to the speech script before submission to ElevenLabs.

```mermaid
flowchart LR
    A["Displayed dialogue"] --> B["Speech text cleanup"]
    B --> C["Optional emotion selection"]
    C --> D["ElevenLabs synthesis"]
    D --> E["Audio response"]
```

If emotion selection fails, the cleaned dialogue can still be used. Missing voice configuration and upstream synthesis errors are reported by the endpoint. Audio responses use private, no-store cache headers.

## Technology stack

| Layer | Technology |
| --- | --- |
| Language | PHP 8.3+, TypeScript |
| Backend | Laravel 13, Eloquent |
| Frontend | React 19, Inertia 3 |
| Interface | Tailwind CSS 4, Radix UI |
| Build tooling | Vite 8 |
| Authentication | Laravel Fortify |
| Persistence | Laravel-supported relational database |
| Language model | DashScope compatible chat completions API |
| Speech | ElevenLabs text-to-speech |
| External reference | Archives of Nethys |
| Testing | Pest, Laravel feature tests |
| Static analysis | Larastan / PHPStan, TypeScript |
| Formatting and linting | Pint, ESLint, Prettier |

## Getting started

### Prerequisites

- PHP 8.3 or later and Composer.
- Node.js and npm compatible with the project's Vite version.
- A configured Laravel-compatible database, such as SQLite.
- A DashScope API key for live AI responses.
- An ElevenLabs API key and voice ID if speech is desired.

### Installation

```sh
git clone https://github.com/WDTCrimson/Hinohikari-AI.git
cd Hinohikari-AI
composer setup
```

The Composer setup script installs dependencies, creates the environment file if necessary, generates the application key, runs database migrations and builds frontend assets.

If using SQLite, make sure the database file exists before migration. Configure the provider credentials in the generated environment file.

### Create a pilot

```sh
php artisan pilot:create
```

This interactive command provisions a login with a name, email, password and optional role and notes. It can generate a password when requested.

### Run the application

```sh
composer dev
```

The development script launches the Laravel server, queue listener and Vite together. Open the URL printed by the development server, normally http://localhost:8000, and sign in with the provisioned account.

## Configuration

External service settings are defined in [config/services.php](config/services.php). Use the local environment file instead of hardcoding credentials.

| Variable | Purpose |
| --- | --- |
| DASHSCOPE_API_KEY | Language model authentication |
| DASHSCOPE_MODEL | Model identifier |
| DASHSCOPE_BASE_URL | Compatible API base URL |
| ELEVENLABS_API_KEY | Optional speech provider authentication |
| ELEVENLABS_VOICE_ID | Voice identifier |
| ELEVENLABS_MODEL | Speech model, defaults to eleven_v3 |
| ELEVENLABS_BASE_URL | Speech API base URL |
| ELEVENLABS_OUTPUT_FORMAT | Requested audio encoding |
| ELEVENLABS_PACE | Optional speech pacing direction |
| AON_SEARCH_ENABLED | Enable or disable rules retrieval |
| AON_SITE_URL | Starfinder archive base URL |

Provider availability, model access and usage charges depend on the configured accounts.

## Application endpoints

These are authenticated application routes, not a public versioned API.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | / | Conversational terminal |
| GET | /inventory | Shared party inventory |
| GET | /cargo | Ship cargo and credit ledger |
| POST | /ship-ai-console/chat | Stream an AI response and process state |
| POST | /ship-ai-console/voice | Generate audio from dialogue |
| GET | /dashboard | Application dashboard |

Profile and security settings are provided through the application's account routes.

## Testing and code quality

```sh
composer test
composer ci:check
npm run build
```

Individual checks:

```sh
composer lint:check
composer types:check
npm run lint:check
npm run format:check
npm run types:check
php artisan test --filter=ShipAiConsoleTest
```

The feature test suite includes cases for:

- Shared inventory across pilot accounts.
- Cargo and transaction ledger presentation.
- Memory extraction and duplicate prevention.
- Inventory addition, update and removal.
- Credit reconciliation without replacing transaction history.
- Prompt context and edition-specific rules retrieval.
- Malformed archivist output.
- Speech sanitization, approved emotion selection and fallback.
- Missing speech provider configuration.

Tests document expected behavior; they do not establish live provider reliability or production readiness.

## Repository structure

```text
app/
  Console/Commands/          Pilot account provisioning
  Http/Controllers/          Console, chat, speech and account operations
  Http/Requests/             Request validation
  Models/                    Relational campaign entities
  Services/                  Archives of Nethys retrieval
config/
  services.php               External provider settings
database/
  migrations/                Database schema
resources/js/
  components/ship-ai/         Shared terminal presentation
  pages/ship-ai-console.tsx   Chat workspace
  pages/ship-ai-inventory.tsx Party inventory
  pages/ship-ai-cargo.tsx     Cargo and funds
routes/                      Web and account routes
tests/                       Feature and unit tests
scripts/                     Deployment utilities
```

## Security and limitations

The application requires authenticated access to the campaign console and keeps external API credentials on the server. Model output is interpreted through explicit operation handlers rather than executed as arbitrary code.

Important boundaries remain:

- The current shared-state design assumes one trusted party per installation; it is not an isolated multi-tenant service.
- Model-extracted operations can be inaccurate and do not have a dedicated confirmation workflow.
- Exact-match memory deduplication does not resolve semantic duplicates.
- Cross-resource operations are not guaranteed to be atomic.
- Rules retrieval depends on the external archive's availability and page structure.
- Chat context and speech text are sent to external providers. Use fictional campaign data rather than confidential personal information.
- A production deployment requires an independent review of authentication, authorization, request limits, provider expenditure, backups and streaming proxy configuration.

Hinohikari is an independent personal project and is not affiliated with Paizo, Archives of Nethys, DashScope or ElevenLabs. Starfinder and third-party assets belong to their respective rights holders.
