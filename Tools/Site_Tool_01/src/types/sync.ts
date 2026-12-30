import type { QuoteInputV133, QuoteStatus } from './quote';

export type SyncState = 'PENDING_ONLINE' | 'UPLOADING' | 'SYNCED' | 'CONFLICT';

export interface QuoteAuditRecord {
  quoteId: string;
  vendorId: string;
  vendorName: string;
  deviceId: string;
  status: QuoteStatus;
  createdAt: string;
  syncedAt?: string;
  syncState: SyncState;
  totalWithoutDiscount: number;
  totalWithDiscount: number;
  estimatedCommission: number;
  pdfSha256: string;
  payloadSnapshot: QuoteInputV133;
  serverReceiptId?: string;
}