import 'server-only';
import { headers, cookies } from 'next/headers';
import { getSettings } from './store';
import { eligibleTagHost, tagManagerId } from './model';

export async function publicTag(settings: Awaited<ReturnType<typeof getSettings>>): Promise<{ id?: string; initialConsent?: 'allow' | 'decline' }> {
  const { site, tagManager } = settings;
  const id = tagManagerId(tagManager.containerId);
  if (process.env.NODE_ENV !== 'production' || !tagManager.enabled || !id) return {};
  const requestHeaders = await headers();
  const host = requestHeaders.get('x-forwarded-host') || requestHeaders.get('host') || '';
  if (!eligibleTagHost(site.flipbookWebsiteUrl, host)) return {};
  const consent = (await cookies()).get('scribe_reader_analytics')?.value;
  return { id, initialConsent: consent === 'allow' || consent === 'decline' ? consent : undefined };
}
