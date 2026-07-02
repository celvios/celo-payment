import { query } from '../utils/db';
import logger from '../utils/logger';

export interface ParsedMonoEvent {
  eventType:  string;
  reference:  string;
  amount:     number;
  currency:   string;
  invoiceId:  string;
  businessId: string;
  isPayment:  boolean;
}

// parse Mono webhook payload
// Mono fires events for bank account transactions and BVN verification
export const parseMonoWebhook = async (
  payload: any
): Promise<ParsedMonoEvent | null> => {
  const eventType = payload.event;
  const data      = payload.data;

  // only process successful transaction events
  if (eventType !== 'mono.events.account_updated') {
    logger.debug(`Ignoring Mono event: ${eventType}`);
    return null;
  }

  // Mono account update contains transaction details
  const transaction = data?.transaction;
  if (!transaction || transaction.type !== 'credit') {
    return null;
  }

  const reference = transaction.narration || transaction._id;
  const amount    = Math.abs(transaction.amount);
  const currency  = 'NGN'; // Mono is Nigeria-focused

  // try to match transaction narration to an invoice reference
  const invoiceResult = await query(
    `SELECT id, business_id FROM invoices
     WHERE invoice_number = $1 OR id::text = $2`,
    [reference, reference]
  );

  if (!invoiceResult.rows[0]) {
    // bank transfer with no matching invoice — log for manual reconciliation
    logger.warn(`Mono transaction with no matching invoice: ${reference}`);
    return null;
  }

  return {
    eventType,
    reference,
    amount,
    currency,
    invoiceId:  invoiceResult.rows[0].id,
    businessId: invoiceResult.rows[0].business_id,
    isPayment:  true,
  };
};
