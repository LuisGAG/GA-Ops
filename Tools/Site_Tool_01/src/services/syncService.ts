import { appConfig } from '../config/app.config';
import type { CloudAttachmentRef } from '../types/quote';
import type { QuoteAuditRecord } from '../types/sync';
import { listPendingSyncRecords, markQuoteSyncState } from './quoteStorage';

export interface SyncBatchResult {
  attempted: number;
  synced: number;
  conflicts: number;
  errors: Array<{ quoteId: string; message: string }>;
}

export async function computeSha256Hex(data: ArrayBuffer | string): Promise<string> {
  const buffer =
    typeof data === 'string' ? new TextEncoder().encode(data).buffer : data;

  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback determinístico leve para ambientes sem WebCrypto
  const bytes = new Uint8Array(buffer);
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export async function uploadTempClientAttachment(
  file: File,
  quoteId: string,
  vendorId: string,
  bearerToken?: string
): Promise<CloudAttachmentRef> {
  const buffer = await file.arrayBuffer();
  const sha256 = await computeSha256Hex(buffer);

  if (!appConfig.apiBaseUrl) {
    const expiresAt = new Date(
      Date.now() + appConfig.tempUploadTtlDays * 24 * 60 * 60 * 1000
    ).toISOString();

    return {
      attachmentId: `local-att-${quoteId}`,
      provider: 'r2',
      objectKey: `temp-quotes/${vendorId}/${quoteId}/${file.name}`,
      uploadedAt: new Date().toISOString(),
      expiresOrArchivedAt: expiresAt,
      sha256,
    };
  }

  const formData = new FormData();
  formData.append('quoteId', quoteId);
  formData.append('vendorId', vendorId);
  formData.append('ttlDays', String(appConfig.tempUploadTtlDays));
  formData.append('file', file);

  const response = await fetch(`${appConfig.apiBaseUrl}/attachments/temp`, {
    method: 'POST',
    headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : undefined,
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Falha ao enviar anexo temporário (${response.status}).`);
  }

  return (await response.json()) as CloudAttachmentRef;
}

export async function flushQuoteSyncQueue(bearerToken?: string): Promise<SyncBatchResult> {
  const pending = await listPendingSyncRecords();
  const result: SyncBatchResult = {
    attempted: pending.length,
    synced: 0,
    conflicts: 0,
    errors: [],
  };

  if (pending.length === 0 || !appConfig.apiBaseUrl) {
    return result;
  }

  for (const record of pending) {
    await markQuoteSyncState(record.quoteId, 'UPLOADING');

    try {
      const response = await fetch(`${appConfig.apiBaseUrl}/quotes/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        },
        body: JSON.stringify(record),
      });

      if (response.status === 409) {
        await markQuoteSyncState(record.quoteId, 'CONFLICT');
        result.conflicts += 1;
        result.errors.push({
          quoteId: record.quoteId,
          message: 'Conflito de versão/auditoria no servidor.',
        });
        continue;
      }

      if (!response.ok) {
        await markQuoteSyncState(record.quoteId, 'PENDING_ONLINE');
        result.errors.push({
          quoteId: record.quoteId,
          message: `HTTP ${response.status}`,
        });
        continue;
      }

      const ack = (await response.json()) as {
        receiptId?: string;
        syncedAt?: string;
      };

      await markQuoteSyncState(record.quoteId, 'SYNCED', {
        syncedAt: ack.syncedAt ?? new Date().toISOString(),
        serverReceiptId: ack.receiptId ?? `rcpt-${record.quoteId}`,
      });
      result.synced += 1;
    } catch (err) {
      await markQuoteSyncState(record.quoteId, 'PENDING_ONLINE');
      result.errors.push({
        quoteId: record.quoteId,
        message: err instanceof Error ? err.message : 'Erro de rede',
      });
    }
  }

  return result;
}

export async function buildAuditRecord(params: {
  record: Omit<QuoteAuditRecord, 'pdfSha256' | 'syncState'>;
  pdfBytes?: ArrayBuffer;
}): Promise<QuoteAuditRecord> {
  const hashSource = params.pdfBytes ?? JSON.stringify(params.record.payloadSnapshot);
  const pdfSha256 = await computeSha256Hex(hashSource);

  return {
    ...params.record,
    pdfSha256,
    syncState: 'PENDING_ONLINE',
  };
}