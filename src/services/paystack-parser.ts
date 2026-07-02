import { query } from '../utils/db';
import logger from '../utils/logger';

export interface ParsedPaystackEvent {
  eventType:  string;
  reference:  string;
  amount:     number; // in naira — we convert from kobo
  currency:   string;
  invoiceId:  string;
  businessId: string;
  isPayment:  boolean; // true only for successful charge events
}

// parse Paystack webhook payload into something we can work with
export const parsePaystackWebhook = async (
  payload: any
): Promise<ParsedPaystackEvent | null> => {
  const eventType = payload.event;
  const data      = payload.data;

  // we only care about successful charges
  if (eventType !== 'charge.success') {
    logger.debug(`Ignoring Paystack event: ${eventType}`);
    return null;
  }

  const reference = data.reference;
  const amount    = data.amount / 100; // convert kobo to naira
  const currency  = data.currency;

  // extract invoice ID from metadata
  const invoiceId = data.metadata?.invoice_id;
  if (!invoiceId) {
    logger.warn(`Paystack webhook has no invoice_id in metadata: ${reference}`);
    return null;
  }

  // look up business from invoice
  const invoiceResult = await query(
    'SELECT business_id FROM invoices WHERE id=$1',
    [invoiceId]
  );

  if (!invoiceResult.rows[0]) {
    logger.warn(`Invoice not found for Paystack webhook: ${invoiceId}`);
    return null;
  }

  return {
    eventType,
    reference,
    amount,
    currency,
    invoiceId,
    businessId: invoiceResult.rows[0].business_id,
    isPayment:  true,
  };
};
