import * as PaymentEventModel from '../models/payment-event';
import { markInvoicePaid, triggerSettlement } from './downstream';
import { isAlreadyProcessed, markAsProcessed, acquireLock, releaseLock } from '../utils/redis';
import { config } from '../config';
import logger from '../utils/logger';

export interface WebhookPayload {
  provider:   PaymentEventModel.Provider;
  eventType:  string;
  reference:  string;
  amount:     number;
  currency:   string;
  invoiceId:  string;
  businessId: string;
  rawPayload: string;
}

// process a payment webhook end to end
// idempotent — safe to call multiple times with the same event
export const processWebhook = async (payload: WebhookPayload): Promise<void> => {
  const idempotencyKey = `webhook:${payload.provider}:${payload.reference}`;

  // check Redis — if already processed, skip silently
  if (await isAlreadyProcessed(idempotencyKey)) {
    logger.info(`Duplicate webhook ignored: ${payload.reference}`);
    return;
  }

  // acquire processing lock — prevents race condition if webhook fires twice simultaneously
  const lockAcquired = await acquireLock(idempotencyKey);
  if (!lockAcquired) {
    logger.warn(`Could not acquire lock for webhook: ${payload.reference} — already being processed`);
    return;
  }

  // store the raw event first — we have a record regardless of what happens next
  const event = await PaymentEventModel.createPaymentEvent(
    payload.provider,
    payload.eventType,
    payload.reference,
    payload.amount,
    payload.currency,
    payload.rawPayload,
    payload.invoiceId,
    payload.businessId
  );

  try {
    await PaymentEventModel.updateEventStatus(event.id, 'PROCESSING');

    // step 1 — mark invoice as paid
    await markInvoicePaid(payload.invoiceId, payload.businessId, payload.reference);
    logger.info(`Invoice marked paid: ${payload.invoiceId}`);

    // step 2 — trigger settlement (splits and disburses funds)
    await triggerSettlement(
      payload.invoiceId,
      payload.businessId,
      payload.amount,
      payload.currency,
      payload.reference
    );
    logger.info(`Settlement triggered for invoice: ${payload.invoiceId}`);

    // mark as processed in both DB and Redis
    await PaymentEventModel.updateEventStatus(event.id, 'PROCESSED');
    await markAsProcessed(idempotencyKey);

    logger.info(`Webhook processed successfully: ${payload.reference}`);

  } catch (err: any) {
    logger.error(`Webhook processing failed: ${payload.reference}`, err.message);
    await handleFailure(event.id, err.message);
  } finally {
    await releaseLock(idempotencyKey);
  }
};

// handle failure with retry logic
const handleFailure = async (eventId: string, reason: string): Promise<void> => {
  const retryCount = await PaymentEventModel.incrementRetryCount(eventId);

  if (retryCount >= config.maxWebhookRetries) {
    // exhausted retries — needs manual intervention
    await PaymentEventModel.updateEventStatus(eventId, 'FAILED', reason);
    logger.error(`Webhook ${eventId} failed after ${config.maxWebhookRetries} retries: ${reason}`);
  }
  // if retries remain, the background worker will pick it up
};

// retry a failed webhook event
export const retryWebhookEvent = async (
  eventId:    string,
  businessId: string
): Promise<void> => {
  const event = await PaymentEventModel.getEvent(eventId);
  if (!event) throw new Error('Event not found');
  if (event.business_id !== businessId) throw new Error('Unauthorized');
  if (event.status === 'PROCESSED') throw new Error('Event already processed');

  const payload = JSON.parse(event.raw_payload);

  await processWebhook({
    provider:   event.provider,
    eventType:  event.event_type,
    reference:  event.reference,
    amount:     event.amount,
    currency:   event.currency,
    invoiceId:  event.invoice_id,
    businessId: event.business_id,
    rawPayload: event.raw_payload,
  });
};
