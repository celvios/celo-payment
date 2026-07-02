import { query } from '../utils/db';
import logger from '../utils/logger';

export interface ParsedFlutterwaveEvent {
  eventType:  string;
  reference:  string;
  amount:     number;
  currency:   string;
  invoiceId:  string;
  businessId: string;
  isPayment:  boolean;
}

// parse Flutterwave webhook payload
export const parseFlutterwaveWebhook = async (
  payload: any
): Promise<ParsedFlutterwaveEvent | null> => {
  const eventType = payload.event;
  const data      = payload.data;

  // only process successful charges
  if (eventType !== 'charge.completed' || data.status !== 'successful') {
    logger.debug(`Ignoring Flutterwave event: ${eventType} / ${data?.status}`);
    return null;
  }

  const reference = data.tx_ref;
  const amount    = data.amount;
  const currency  = data.currency;

  // Flutterwave puts invoice ID in tx_ref — format: INV-{invoiceId}-{timestamp}
  const invoiceId = extractInvoiceId(reference);
  if (!invoiceId) {
    logger.warn(`Cannot extract invoice ID from Flutterwave ref: ${reference}`);
    return null;
  }

  const invoiceResult = await query(
    'SELECT business_id FROM invoices WHERE id=$1',
    [invoiceId]
  );

  if (!invoiceResult.rows[0]) {
    logger.warn(`Invoice not found for Flutterwave webhook: ${invoiceId}`);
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

// extract invoice ID from tx_ref — format: INV-{uuid}-{timestamp}
const extractInvoiceId = (txRef: string): string | null => {
  const match = txRef.match(/^INV-([a-f0-9-]{36})/);
  return match ? match[1] : null;
};
