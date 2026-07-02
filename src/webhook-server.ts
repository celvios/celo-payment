import express from 'express';
import { config } from '../config';
import { verifyPaystackSignature, verifyFlutterwaveSignature, verifyMonoSignature } from '../utils/signature';
import { parsePaystackWebhook } from '../services/paystack-parser';
import { parseFlutterwaveWebhook } from '../services/flutterwave-parser';
import { parseMonoWebhook } from '../services/mono-parser';
import { processWebhook } from '../services/processor';
import logger from '../utils/logger';

export const startWebhookServer = (port: string) => {
  const app = express();

  // raw body needed for signature verification
  app.use(express.json({
    verify: (req: any, res, buf) => {
      req.rawBody = buf.toString();
    }
  }));

  // Paystack webhook
  app.post('/webhooks/paystack', async (req: any, res) => {
    // always respond 200 immediately — Paystack retries if we don't
    res.sendStatus(200);

    const signature = req.headers['x-paystack-signature'] as string;
    if (!verifyPaystackSignature(req.rawBody, signature)) {
      logger.warn('Invalid Paystack webhook signature');
      return;
    }

    const parsed = await parsePaystackWebhook(req.body);
    if (!parsed) return;

    await processWebhook({
      provider:   'PAYSTACK',
      eventType:  parsed.eventType,
      reference:  parsed.reference,
      amount:     parsed.amount,
      currency:   parsed.currency,
      invoiceId:  parsed.invoiceId,
      businessId: parsed.businessId,
      rawPayload: req.rawBody,
    });
  });

  // Flutterwave webhook
  app.post('/webhooks/flutterwave', async (req: any, res) => {
    res.sendStatus(200);

    const secretHash = req.headers['verif-hash'] as string;
    if (!verifyFlutterwaveSignature(secretHash)) {
      logger.warn('Invalid Flutterwave webhook signature');
      return;
    }

    const parsed = await parseFlutterwaveWebhook(req.body);
    if (!parsed) return;

    await processWebhook({
      provider:   'FLUTTERWAVE',
      eventType:  parsed.eventType,
      reference:  parsed.reference,
      amount:     parsed.amount,
      currency:   parsed.currency,
      invoiceId:  parsed.invoiceId,
      businessId: parsed.businessId,
      rawPayload: req.rawBody,
    });
  });

  // Mono webhook
  app.post('/webhooks/mono', async (req: any, res) => {
    res.sendStatus(200);

    const signature = req.headers['mono-webhook-secret'] as string;
    if (!verifyMonoSignature(req.rawBody, signature)) {
      logger.warn('Invalid Mono webhook signature');
      return;
    }

    const parsed = await parseMonoWebhook(req.body);
    if (!parsed) return;

    await processWebhook({
      provider:   'MONO',
      eventType:  parsed.eventType,
      reference:  parsed.reference,
      amount:     parsed.amount,
      currency:   parsed.currency,
      invoiceId:  parsed.invoiceId,
      businessId: parsed.businessId,
      rawPayload: req.rawBody,
    });
  });

  // health check
  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'celo-payment' }));

  app.listen(port, () => {
    logger.info(`Webhook receiver running on port ${port}`);
  });
};
