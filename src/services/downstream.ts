import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import path from 'path';
import { config } from '../config';
import logger from '../utils/logger';

// lazy-loaded clients — connect on first use
let invoiceClient: any    = null;
let settlementClient: any = null;

const loadClient = (protoPath: string, pkg: string, service: string, address: string) => {
  const def = protoLoader.loadSync(protoPath, {
    keepCase: true, longs: String, enums: String, defaults: true, oneofs: true
  });
  const proto = grpc.loadPackageDefinition(def) as any;
  return new proto[pkg][service](
    address,
    grpc.credentials.createInsecure()
  );
};

const getInvoiceClient = () => {
  if (!invoiceClient) {
    invoiceClient = loadClient(
      path.join(__dirname, '../../proto/invoice.proto'),
      'invoice', 'InvoiceService',
      config.services.invoice
    );
  }
  return invoiceClient;
};

const getSettlementClient = () => {
  if (!settlementClient) {
    settlementClient = loadClient(
      path.join(__dirname, '../../proto/settlement.proto'),
      'settlement', 'SettlementService',
      config.services.settlement
    );
  }
  return settlementClient;
};

// mark invoice as paid
export const markInvoicePaid = (
  invoiceId:  string,
  businessId: string,
  paymentRef: string
): Promise<void> => {
  return new Promise((resolve, reject) => {
    getInvoiceClient().MarkAsPaid(
      { id: invoiceId, business_id: businessId, payment_ref: paymentRef },
      (err: any) => err ? reject(err) : resolve()
    );
  });
};

// trigger settlement after payment confirmed
export const triggerSettlement = (
  invoiceId:  string,
  businessId: string,
  amount:     number,
  currency:   string,
  paymentRef: string
): Promise<void> => {
  return new Promise((resolve, reject) => {
    getSettlementClient().ExecuteSettlement(
      { invoice_id: invoiceId, business_id: businessId, amount, currency, payment_ref: paymentRef },
      (err: any) => err ? reject(err) : resolve()
    );
  });
};
