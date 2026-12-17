export function slugifyBusinessName(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return base || 'mon-entreprise';
}

export function sanitizeExternalHttpUrl(rawUrl: string | undefined | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function formatWhatsAppDigits(phone: string | undefined | null): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) {
    return digits.slice(1);
  }
  if (digits.startsWith('0') && digits.length >= 10) {
    return `33${digits.slice(1)}`;
  }
  return digits;
}

export function buildPublicReviewUrl(slug: string, source?: 'qr' | 'nfc' | 'direct'): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://businessprolocal.fr';
  const suffix = source ? `?src=${source}` : '';
  return `${origin}/r/${encodeURIComponent(slug)}${suffix}`;
}

export function buildPublicMiniSiteUrl(slug: string, googleUtm = false): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://businessprolocal.fr';
  const suffix = googleUtm ? '?utm_source=google&utm_medium=fiche' : '';
  return `${origin}/site/${encodeURIComponent(slug)}${suffix}`;
}
