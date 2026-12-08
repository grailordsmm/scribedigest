import 'server-only';
import type { AnalyticsOptions } from './model';
import { localDataEnabled } from './local-data';
import { getSettings } from '@/lib/settings/store';

export function analyticsCredentials() {
  const email = process.env.GA4_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GA4_PRIVATE_KEY?.trim();
  return email && privateKey
    ? { client_email: email, private_key: privateKey.replace(/\\n/g, '\n') }
    : undefined;
}

export async function analyticsOptions(settings?: Awaited<ReturnType<typeof getSettings>>): Promise<AnalyticsOptions> {
  const { general, analytics } = settings ?? await getSettings();
  let today: string;
  try {
    today = new Intl.DateTimeFormat('sv-SE', { timeZone: general.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format();
  } catch {
    today = new Date().toISOString().slice(0, 10);
  }
  return {
    today, configured: Boolean(analytics.propertyId), localData: localDataEnabled(),
  };
}
