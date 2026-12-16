# Resource Intelligence Engine (MVP)

## Architecture Overview
The `resource-intelligence` module is an independent, modular subsystem mounted inside the UltimateHealth Express backend (`modules/resource-intelligence/`).

### Module Structure
- `models/`: Mongoose schemas (`ResourceSource`, `DiscoveredItem`, `HealthResource`, `VerificationLog`, `UserPreference`, `DistributionLog`)
- `services/`:
  - `urlSecurityService.js`: SSRF protection, URL normalization, SHA-256 content hashing, HTML sanitization
  - `discoveryService.js`: URL/RSS/API ingestion and end-to-end processing pipeline
  - `openaiExtractionService.js`: Structured JSON extraction with Zod validation and bounded retries
  - `cerebrasClassificationService.js`: Modular category & tag classification with Zod validation
  - `duplicateDetectionService.js`: URL, content hash, and Jaccard title similarity checks
  - `lifecycleService.js`: Explicit state-transition enforcement
  - `locationService.js`: Privacy-first optional location filtering (20 km default radius)
  - `jobQueueService.js`: Idempotent background jobs & `node-cron` schedules
- `controllers/` & `routes/`: Versioned REST APIs (`/api/v1/resources` and `/api/v1/admin`)
- `seeds/seedDemoResources.js`: Realistic demo resources

## Environment Variables
- `OPENAI_API_KEY`: OpenAI API key (server-side only)
- `OPENAI_MODEL`: Defaults to `gpt-4o-mini`
- `CEREBRAS_API_KEY`: Cerebras API key (server-side only)
- `CEREBRAS_MODEL`: Defaults to `llama3.1-8b`
- `AI_PROVIDER_TIMEOUT_MS`: Defaults to `15000`
- `RESOURCE_DISCOVERY_RADIUS_KM`: Defaults to `20`

## Key Endpoints
- `POST /api/v1/resources/ingest` (Admin)
- `POST /api/v1/resources/process/:id` (Admin)
- `GET /api/v1/admin/resources` (Admin)
- `GET /api/v1/admin/resources/:id` (Admin)
- `PATCH /api/v1/admin/resources/:id/approve` (Admin)
- `PATCH /api/v1/admin/resources/:id/reject` (Admin)
- `PATCH /api/v1/admin/resources/:id/reverify` (Admin)
- `GET /api/v1/admin/analytics` (Admin)
- `GET /api/v1/resources` (Public)
- `GET /api/v1/resources/nearby` (Public)
- `GET /api/v1/resources/:id` (Public)

## Running Tests
```bash
npm test -- tests/resource-intelligence/resourceIntelligence.test.js
```
