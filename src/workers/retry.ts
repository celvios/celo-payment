import * as PaymentEventModel from '../models/payment-event';
import { processWebhook } from '../services/processor';
import logger from '../utils/logger';
import { config } from '../config';

// runs on a schedule — picks up failed events and retries them
export const startRetryWorker = () => {
  const intervalMs = 60 * 1000; // check every minute

  logger.info('Webhook retry worker started');

  const run = async () => {
    try {
      const failedEvents = await PaymentEventModel.getFailedEvents(50);

      if (failedEvents.length === 0) return;

      logger.info(`Retry worker found ${failedEvents.length} failed events`);

      for (const event of failedEvents) {
        // exponential backoff — don't hammer failing events
        const delay = config.retryBaseDelayMs * Math.pow(2, event.retry_count);
        const shouldRetryAt = new Date(event.updated_at.getTime() + delay);

        if (new Date() < shouldRetryAt) {
          continue; // not time to retry yet
        }

        logger.info(`Retrying webhook event: ${event.id} (attempt ${event.retry_count + 1})`);

        try {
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
        } catch (err: any) {
          logger.error(`Retry failed for event ${event.id}:`, err.message);
        }
      }
    } catch (err) {
      logger.error('Retry worker error:', err);
    }
  };

  // run immediately then on interval
  run();
  setInterval(run, intervalMs);
};
