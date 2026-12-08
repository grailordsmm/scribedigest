import 'server-only';

export type Promotion = { id: string; advertiser: string; label: string; url: string; page?: number };

function isPromotion(value: unknown): value is Promotion {
  if (!value || typeof value !== 'object') return false;
  const { id, advertiser, label, url, page } = value as Partial<Promotion>;
  if (typeof id !== 'string' || !/^[\w-]{1,60}$/.test(id)
    || typeof advertiser !== 'string' || !advertiser.trim() || advertiser.length > 80
    || typeof label !== 'string' || !label.trim() || label.length > 80
    || typeof url !== 'string' || url.length > 1024
    || (page !== undefined && (!Number.isSafeInteger(page) || page < 1))) return false;
  try {
    const destination = new URL(url);
    return destination.protocol === 'https:' && !destination.username && !destination.password;
  } catch {
    return false;
  }
}

export function promotionsFor(bookId: string, pages: number): Promotion[] {
  try {
    const entries = JSON.parse(process.env.GA4_READER_PROMOTIONS || '{}')?.[bookId];
    if (!Array.isArray(entries)) return [];
    const byId = new Map<string, Promotion>();
    for (const entry of entries) {
      if (isPromotion(entry) && (entry.page === undefined || entry.page <= pages)) {
        const { id, advertiser, label, url, page } = entry;
        byId.set(id, { id, advertiser, label, url, page });
      }
    }
    return [...byId.values()];
  } catch {
    return [];
  }
}
