# celo-payment

Payment Service for Celo — webhook processing with Redis idempotency, signature verification for Paystack, Flutterwave and Mono, automatic retry with exponential backoff, and orchestration of invoice, settlement and notification on payment confirmation.

## Stack

Node.js · TypeScript · PostgreSQL · Redis · gRPC · Express · Paystack · Flutterwave · Mono

## What It Does

Two servers run simultaneously:

**Webhook Receiver (HTTP :3001)**
- Receives webhooks from Paystack, Flutterwave, Mono
- Verifies signature before processing anything
- Responds 200 immediately — never makes providers wait
- Processes asynchronously after response

**gRPC Server (:50054)**
- Query payment events
- Retry failed webhooks manually
- Get all payments for an invoice

**Background Worker**
- Runs every 60 seconds
- Picks up failed events with retry_count < 3
- Respects exponential backoff before retrying

## Payment Flow

```
Webhook received
→ Verify signature (reject if invalid)
→ Respond 200 immediately
→ Check Redis idempotency key (skip if duplicate)
→ Acquire processing lock (prevent race conditions)
→ Store raw payload in DB
→ Mark invoice as PAID
→ Trigger settlement (split and disburse)
→ Mark event as PROCESSED
→ Set Redis idempotency key (24h TTL)
```

## Idempotency

Redis key format: `webhook:{provider}:{reference}`

Same webhook fired twice → second one exits silently after Redis check.

## Retry Strategy

Failed events retry up to 3 times with exponential backoff:
- Attempt 1 fails → wait 2 min → attempt 2  
- Attempt 2 fails → wait 4 min → attempt 3
- Attempt 3 fails → status FAILED (manual intervention required)

## Webhook Endpoints

```
POST /webhooks/paystack      ← x-paystack-signature header
POST /webhooks/flutterwave   ← verif-hash header
POST /webhooks/mono          ← mono-webhook-secret header
GET  /health
```

## Run

```bash
cp .env.example .env
docker-compose up --build
```

## Author

Tolu King · Systems Architect & Blockchain Engineer
[LinkedIn](https://linkedin.com/in/toluking) · [Celvios Systems](https://github.com/celvios)
