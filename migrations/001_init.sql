-- every webhook received is stored here before processing
-- raw payload preserved so we can replay events
CREATE TABLE IF NOT EXISTS payment_events (
    id             UUID PRIMARY KEY,
    invoice_id     UUID NOT NULL,
    business_id    UUID NOT NULL,
    provider       VARCHAR(20) NOT NULL CHECK (provider IN ('PAYSTACK','FLUTTERWAVE','MONO')),
    event_type     VARCHAR(100) NOT NULL,
    reference      VARCHAR(255) NOT NULL,
    amount         NUMERIC(15,2) NOT NULL,
    currency       VARCHAR(10) NOT NULL,
    raw_payload    TEXT NOT NULL,
    status         VARCHAR(20) NOT NULL DEFAULT 'RECEIVED'
                   CHECK (status IN ('RECEIVED','PROCESSING','PROCESSED','FAILED','RETRYING')),
    retry_count    INT NOT NULL DEFAULT 0,
    failure_reason TEXT,
    created_at     TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMP NOT NULL DEFAULT NOW()
);

-- unique reference per provider prevents duplicate records
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_events_ref
  ON payment_events(provider, reference);

CREATE INDEX IF NOT EXISTS idx_payment_events_invoice   ON payment_events(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_events_business  ON payment_events(business_id);
CREATE INDEX IF NOT EXISTS idx_payment_events_status    ON payment_events(status);
CREATE INDEX IF NOT EXISTS idx_payment_events_created   ON payment_events(created_at);
