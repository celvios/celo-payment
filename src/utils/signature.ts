import crypto from 'crypto';
import { config } from '../config';

// Paystack signs with HMAC-SHA512
export const verifyPaystackSignature = (
  payload: string,
  signature: string
): boolean => {
  const hash = crypto
    .createHmac('sha512', config.paystack.webhookSecret)
    .update(payload)
    .digest('hex');

  return hash === signature;
};

// Flutterwave uses a secret hash header
export const verifyFlutterwaveSignature = (
  secretHash: string
): boolean => {
  return secretHash === config.flutterwave.webhookSecret;
};

// Mono signs with HMAC-SHA512
export const verifyMonoSignature = (
  payload: string,
  signature: string
): boolean => {
  const hash = crypto
    .createHmac('sha512', config.mono.webhookSecret)
    .update(payload)
    .digest('hex');

  return hash === signature;
};
