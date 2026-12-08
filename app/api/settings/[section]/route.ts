import { sameOrigin, signedIn } from '@/lib/auth';
import { analyticsClient, reportOptions } from '@/lib/analytics/client';
import { readLimitedBody } from '@/lib/request-body';
import { getSettings, saveConnection, updateSettings } from '@/lib/settings/store';
import { connectionForProperty, SettingsValidationError, validateAnalytics, validateGeneral, validateTagManager } from '@/lib/settings/model';

const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
type Params = { params: Promise<{ section: string }> };
const json = (data: object, status = 200) => Response.json(data, { status, headers });

async function deny() {
  if (!await signedIn()) return json({ error: 'Sign in to manage settings.' }, 401);
  if (!await sameOrigin()) return json({ error: 'Invalid request origin.' }, 403);
}

export async function PUT(request: Request, { params }: Params) {
  const denied = await deny();
  if (denied) return denied;
  const { section } = await params;
  if (section !== 'general' && section !== 'tag-manager' && section !== 'analytics') return json({ error: 'Settings section not found.' }, 404);
  let data: unknown;
  try {
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new Error();
    data = JSON.parse(await readLimitedBody(request, 4096));
  } catch { return json({ error: 'Invalid settings request.' }, 400); }
  try {
    if (section === 'general') {
      const general = validateGeneral(data);
      await updateSettings(current => ({ ...current, general: { ...current.general, ...general } }));
      return json({ settings: general });
    }
    if (section === 'tag-manager') {
      const tagManager = validateTagManager(data);
      await updateSettings(current => ({ ...current, tagManager }));
      return json({ settings: tagManager });
    }
    const analytics = validateAnalytics(data);
    const saved = await updateSettings(current => ({
      ...current, analytics,
      connection: connectionForProperty(analytics.propertyId, current.connection),
    }));
    return json({ settings: analytics, connection: saved.connection ?? null });
  } catch (error) {
    if (error instanceof SettingsValidationError) return json({ error: error.message }, 400);
    return json({ error: 'Could not save settings. Check that the data directory is writable.' }, 500);
  }
}

export async function POST(_request: Request, { params }: Params) {
  const denied = await deny();
  if (denied) return denied;
  if ((await params).section !== 'analytics') return json({ error: 'Settings section not found.' }, 404);
  try {
    const { analytics } = await getSettings();
    const target = analytics.propertyId;
    if (!target) return json({ error: 'Save a GA4 property ID before testing the connection.' }, 400);
    let error: string | undefined;
    try {
      await analyticsClient().runReport({
        property: 'properties/' + target,
        dateRanges: [{ startDate: 'yesterday', endDate: 'yesterday' }],
        metrics: [{ name: 'activeUsers' }], limit: 1,
      }, reportOptions);
    } catch (cause) {
      const code = (cause as { code?: number }).code;
      error = code === 3 || code === 5 ? 'Google did not recognize the GA4 property. Check the property ID.'
        : code === 8 ? 'The property reporting quota is temporarily exhausted.'
        : 'Could not connect to GA4. Check the server credentials, Google Analytics Data API, and the service account’s Viewer access.';
    }
    const saved = await saveConnection(target, !error, true);
    if (saved.connection?.target !== target) {
      return json({ error: 'GA4 settings changed during the test. Test the current configuration again.' }, 409);
    }
    return error ? json({ error, connection: saved.connection }, 502) : json({ connection: saved.connection });
  } catch {
    return json({ error: 'Could not check the GA4 connection or save its status.' }, 500);
  }
}
