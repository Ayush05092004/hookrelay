# HookRelay — Fault-Tolerant Webhook & Async Job Queue Platform

HookRelay is a production-style developer infrastructure platform for reliable webhook delivery, built with **NestJS**, **TypeScript**, **PostgreSQL (Prisma)**, **Redis (BullMQ)**, **Next.js**, **Docker**, and **GitHub Actions**.

## Key Engineering Features
- **Async Job Queue & Exponential Backoff:** Uses Redis + BullMQ workers to dispatch webhook events asynchronously with bounded exponential backoff + jitter.
- **Dead-Letter Queue (DLQ) & 1-Click Replay:** Exhausted deliveries move to `DEAD_LETTER` state and can be inspected and replayed from the dashboard or API.
- **HMAC-SHA256 Payload Signing:** Every outbound webhook includes `X-HookRelay-Signature` (`t=<unix>,v1=<hmac>`) with constant-time verification support.
- **Idempotency Keys:** Prevents duplicate event fan-out on client retries using a composite `(userId, idempotencyKey)` unique constraint in PostgreSQL.
- **Scoped API Keys & Redis Rate Limiting:** Stores only SHA-256 hashes of `hr_live_...` API keys and enforces per-key fixed-window rate limits in Redis (`X-RateLimit-*` headers).
- **1-Click Demo Workspace & Swagger Docs:** Includes a demo workspace login for instant testing and OpenAPI docs at `/api/docs`.

## Architecture
```
Client / Service ──(x-api-key + idempotencyKey)──▶ NestJS Ingestion API
                                                         │
                                      ┌──────────────────┴──────────────────┐
                                      ▼                                     ▼
                            PostgreSQL (Prisma)                      Redis (BullMQ + Rate Limit)
                      Events, Endpoints, DeliveryLogs                       │
                                                                            ▼
                                                                 BullMQ Worker (Concurrency 10)
                                                                 HMAC-SHA256 + Exponential Backoff
                                                                            │
                                                                   ┌────────┴────────┐
                                                                   ▼                 ▼
                                                              DELIVERED         DEAD_LETTER (Replay)
```

## Quick Start (Local)
1. **Start PostgreSQL & Redis:**
   ```bash
   docker compose up -d
   ```
2. **Configure environment:**
   Copy `.env.example` to `apps/api/.env` and `apps/web/.env.local`.
3. **Push schema & run API:**
   ```bash
   cd apps/api
   npm install
   npx prisma db push
   npm run start:dev
   ```
   Swagger API docs: `http://localhost:4000/api/docs`
4. **Run Dashboard:**
   ```bash
   cd apps/web
   npm install
   npm run dev
   ```
   Open `http://localhost:3000` and click **Try 1-Click Demo Workspace**.

## Running Tests
```bash
npm --prefix apps/api test
```
