"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildTransactionId = buildTransactionId;
exports.normalizeTransaction = normalizeTransaction;
const node_crypto_1 = require("node:crypto");
function toIsoDate(value) {
    if (!value) {
        return null;
    }
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
function normalizeStatus(rawStatus) {
    // Scrapers vary status casing/labels; default to completed when finalized.
    return rawStatus?.toLowerCase() === 'pending' ? 'pending' : 'completed';
}
function cleanMerchantText(text) {
    return text.trim().replace(/\s+/g, ' ');
}
// Deterministic ID prevents duplicate docs and re-running AI classification on re-scrapes.
function buildTransactionId(accountId, tx) {
    const isoDate = toIsoDate(tx.date) ?? String(tx.date);
    const description = cleanMerchantText(tx.description);
    const rawKey = tx.identifier !== undefined && String(tx.identifier).trim() !== ''
        ? `${accountId}:${String(tx.identifier).trim()}`
        : `${accountId}:${isoDate}:${tx.chargedAmount}:${description}`;
    return (0, node_crypto_1.createHash)('sha256').update(rawKey).digest('hex').slice(0, 24);
}
function normalizeTransaction(accountId, companyId, raw) {
    const isoDate = toIsoDate(raw.date) ?? new Date(0).toISOString();
    const description = cleanMerchantText(raw.description);
    return {
        id: buildTransactionId(accountId, raw),
        accountId,
        companyId,
        date: isoDate,
        processedDate: toIsoDate(raw.processedDate),
        originalAmount: raw.originalAmount,
        originalCurrency: raw.originalCurrency?.trim() || 'ILS',
        chargedAmount: raw.chargedAmount,
        description,
        memo: raw.memo ? cleanMerchantText(raw.memo) : '',
        status: normalizeStatus(raw.status),
        type: raw.type?.trim() || 'normal'
    };
}
//# sourceMappingURL=normalize.js.map