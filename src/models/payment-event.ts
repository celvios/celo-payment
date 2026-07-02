import { query } from '../utils/db';
import { v4 as uuidv4 } from 'uuid';

export type Provider      = 'PAYSTACK' | 'FLUTTERWAVE' | 'MONO';
export type EventStatus   = 'RECEIVED' | 'PROCESSING' | 'PROCESSED' | 'FAILED' | 'RETRYING';

export interface PaymentEvent {
  id:             string;
  invoice_id:     string;
  business_id:    string;
  provider:       Provider;
  event_type:     string;
  reference:      string;
  amount:         number;
  currency:       string;
  raw_payload:    string;
  status:         EventStatus;
  retry_count:    number;
  failure_reason: string;
  created_at:     Date;
  updated_at:     Date;
}

// store the raw webhook — always persist before processing
// if processing crashes we still have the event
export const createPaymentEvent = async (
  provider:    Provider,
  eventType:   string,
  reference:   string,
  amount:      number,
  currency:    string,
  rawPayload:  string,
  invoiceId:   string,
  businessId:  string
): Promise<PaymentEvent> => {
  const result = await query(
    `INSERT INTO payment_events
      (id, invoice_id, business_id, provider, event_type, reference, amount, currency,
       raw_payload, status, retry_count, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'RECEIVED',0,NOW(),NOW())
     RETURNING *`,
    [uuidv4(), invoiceId, businessId, provider, eventType,
     reference, amount, currency, rawPayload]
  );
  return result.rows[0];
};

// update event status after processing attempt
export const updateEventStatus = async (
  id:            string,
  status:        EventStatus,
  failureReason?: string
): Promise<void> => {
  await query(
    `UPDATE payment_events
     SET status=$2, failure_reason=$3, updated_at=NOW()
     WHERE id=$1`,
    [id, status, failureReason || '']
  );
};

// increment retry count
export const incrementRetryCount = async (id: string): Promise<number> => {
  const result = await query(
    `UPDATE payment_events
     SET retry_count=retry_count+1, status='RETRYING', updated_at=NOW()
     WHERE id=$1 RETURNING retry_count`,
    [id]
  );
  return result.rows[0].retry_count;
};

// get events that failed and need retry — called by background worker
export const getFailedEvents = async (limit: number = 50): Promise<PaymentEvent[]> => {
  const result = await query(
    `SELECT * FROM payment_events
     WHERE status IN ('FAILED', 'RETRYING') AND retry_count < 3
     ORDER BY created_at ASC LIMIT $1`,
    [limit]
  );
  return result.rows;
};

export const getEvent = async (id: string): Promise<PaymentEvent | null> => {
  const result = await query('SELECT * FROM payment_events WHERE id=$1', [id]);
  return result.rows[0] || null;
};

export const listEvents = async (
  businessId: string,
  status:     string,
  limit:      number,
  offset:     number
): Promise<{ events: PaymentEvent[]; total: number }> => {
  const conditions = ['business_id=$1'];
  const params: unknown[] = [businessId];

  if (status) {
    conditions.push(`status=$${params.length + 1}`);
    params.push(status);
  }

  const where = conditions.join(' AND ');

  const [eventsResult, countResult] = await Promise.all([
    query(
      `SELECT * FROM payment_events WHERE ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
    query(`SELECT COUNT(*) as total FROM payment_events WHERE ${where}`, params),
  ]);

  return {
    events: eventsResult.rows,
    total:  parseInt(countResult.rows[0].total),
  };
};

export const getInvoiceEvents = async (
  invoiceId:  string,
  businessId: string
): Promise<PaymentEvent[]> => {
  const result = await query(
    `SELECT * FROM payment_events
     WHERE invoice_id=$1 AND business_id=$2
     ORDER BY created_at DESC`,
    [invoiceId, businessId]
  );
  return result.rows;
};
