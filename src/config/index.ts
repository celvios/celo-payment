import dotenv from 'dotenv';
dotenv.config();

export const config = {
  grpcPort: process.env.GRPC_PORT || '50054',
  httpPort: process.env.HTTP_PORT || '3001', // webhook receiver runs on HTTP
  nodeEnv:  process.env.NODE_ENV  || 'development',

  db: {
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME     || 'celo_platform',
    user:     process.env.DB_USER     || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
  },

  redis: {
    host:     process.env.REDIS_HOST     || 'localhost',
    port:     parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || '',
  },

  // webhook secrets for signature verification
  paystack: {
    secretKey:     process.env.PAYSTACK_SECRET_KEY     || '',
    webhookSecret: process.env.PAYSTACK_WEBHOOK_SECRET || '',
  },

  flutterwave: {
    secretKey:     process.env.FLUTTERWAVE_SECRET_KEY     || '',
    webhookSecret: process.env.FLUTTERWAVE_WEBHOOK_SECRET || '',
  },

  mono: {
    secretKey:     process.env.MONO_SECRET_KEY     || '',
    webhookSecret: process.env.MONO_WEBHOOK_SECRET || '',
  },

  // downstream service addresses
  services: {
    invoice:      process.env.INVOICE_SERVICE_ADDR      || 'localhost:50052',
    settlement:   process.env.SETTLEMENT_SERVICE_ADDR   || 'localhost:50053',
    notification: process.env.NOTIFICATION_SERVICE_ADDR || 'localhost:50055',
  },

  // idempotency key TTL in Redis — 24 hours
  idempotencyTTLSeconds: 86400,

  // retry config
  maxWebhookRetries: 3,
  retryBaseDelayMs:  2000,
};
