import path from 'path';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import * as PaymentEventModel from './models/payment-event';
import { retryWebhookEvent } from './services/processor';
import logger from './utils/logger';

const packageDef = protoLoader.loadSync(
  path.join(__dirname, '../proto/payment.proto'),
  { keepCase: true, longs: String, enums: String, defaults: true, oneofs: true }
);

const proto = grpc.loadPackageDefinition(packageDef) as any;

const formatEvent = (e: any) => ({
  id:             e.id,
  invoice_id:     e.invoice_id,
  business_id:    e.business_id,
  provider:       e.provider,
  event_type:     e.event_type,
  reference:      e.reference,
  amount:         e.amount,
  currency:       e.currency,
  status:         e.status,
  retry_count:    e.retry_count,
  failure_reason: e.failure_reason,
  created_at:     e.created_at?.toISOString?.() || e.created_at,
});

const handlers = {
  GetPaymentEvent: async (call: any, callback: any) => {
    try {
      const event = await PaymentEventModel.getEvent(call.request.id);
      if (!event) return callback({ code: grpc.status.NOT_FOUND, message: 'Event not found' });
      callback(null, formatEvent(event));
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  ListPaymentEvents: async (call: any, callback: any) => {
    try {
      const { business_id, status, limit, offset } = call.request;
      const result = await PaymentEventModel.listEvents(
        business_id, status, limit || 20, offset || 0
      );
      callback(null, { events: result.events.map(formatEvent), total: result.total });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  RetryWebhook: async (call: any, callback: any) => {
    try {
      const { id, business_id } = call.request;
      await retryWebhookEvent(id, business_id);
      callback(null, { success: true, message: 'Webhook retried successfully' });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  GetInvoicePayments: async (call: any, callback: any) => {
    try {
      const { invoice_id, business_id } = call.request;
      const events = await PaymentEventModel.getInvoiceEvents(invoice_id, business_id);
      callback(null, { events: events.map(formatEvent), total: events.length });
    } catch (err: any) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },
};

export const startGRPCServer = (port: string) => {
  const server = new grpc.Server();
  server.addService(proto.payment.PaymentService.service, handlers);

  server.bindAsync(
    `0.0.0.0:${port}`,
    grpc.ServerCredentials.createInsecure(),
    (err, boundPort) => {
      if (err) {
        logger.error('Failed to start gRPC server:', err);
        process.exit(1);
      }
      logger.info(`Payment gRPC server running on port ${boundPort}`);
    }
  );

  return server;
};
