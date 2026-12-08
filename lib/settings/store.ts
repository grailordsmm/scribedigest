import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { cache } from 'react';
import { connectionForProperty, generalDefaults, isTimezone, siteDefaults, tagManagerDefaults, createSettingsStore, numericAnalyticsId, tagManagerId,
  type AnalyticsConnection, type AnalyticsSettings, type GeneralSettings, type TagManagerSettings } from './model';

type SavedSettings = {
  general?: GeneralSettings & Partial<typeof siteDefaults>;
  tagManager?: TagManagerSettings;
  analytics?: AnalyticsSettings & { mainStreamId?: string };
  connection?: AnalyticsConnection;
};

const root = path.resolve(process.env.DATA_DIR || './data');
const filename = path.join(root, 'settings.json');
async function read(): Promise<SavedSettings> {
  try {
    return JSON.parse(await readFile(filename, 'utf8')) as SavedSettings;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}
const readOnce = cache(read);

async function write(value: SavedSettings) {
  await mkdir(root, { recursive: true });
  const temporary = path.join(root, 'settings-' + randomUUID() + '.tmp');
  try {
    await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(temporary, filename);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

const globalStore = globalThis as typeof globalThis & { scribeSettingsStore?: ReturnType<typeof createSettingsStore<SavedSettings>> };
export const updateSettings = globalStore.scribeSettingsStore ??= createSettingsStore(read, write);

function effectiveAnalytics(saved: SavedSettings): AnalyticsSettings {
  const previous = saved.analytics;
  const fallbackProperty = numericAnalyticsId(process.env.GA4_FLIPBOOK_PROPERTY_ID);
  // With the old form, propertyId could refer to the main website.
  const propertyId = previous
    ? (previous.mainStreamId !== undefined && fallbackProperty ? fallbackProperty : previous.propertyId)
    : fallbackProperty || numericAnalyticsId(process.env.GA4_PROPERTY_ID);
  return { propertyId, flipbookStreamId: previous?.flipbookStreamId ?? numericAnalyticsId(process.env.GA4_FLIPBOOK_STREAM_ID) };
}

export async function getSettings() {
  const saved = await readOnce();
  const timezone = process.env.GA4_TIME_ZONE?.trim() ?? '';
  const envContainer = tagManagerId(process.env.GTM_CONTAINER_ID);
  const { dateFormat, language, theme, sidebar } = { ...generalDefaults, ...saved.general };
  const analytics = effectiveAnalytics(saved);
  return {
    general: { timezone: saved.general?.timezone ?? (isTimezone(timezone) ? timezone : generalDefaults.timezone), dateFormat, language, theme, sidebar },
    site: {
      applicationName: saved.general?.applicationName ?? siteDefaults.applicationName,
      mainWebsiteUrl: saved.general?.mainWebsiteUrl ?? siteDefaults.mainWebsiteUrl,
      flipbookWebsiteUrl: saved.general?.flipbookWebsiteUrl ?? siteDefaults.flipbookWebsiteUrl,
    },
    tagManager: saved.tagManager ?? { ...tagManagerDefaults, containerId: envContainer, enabled: !!envContainer && process.env.GTM_ENABLED === '1' },
    analytics,
    connection: connectionForProperty(analytics.propertyId, saved.connection),
  };
}

export function saveConnection(target: string, successful: boolean, explicitlyTested = false) {
  return updateSettings(current => {
    if (effectiveAnalytics(current).propertyId !== target) return current;
    if (current.connection?.target !== target && !successful && !explicitlyTested) return current;
    const previous = connectionForProperty(target, current.connection);
    const now = new Date();
    if (!explicitlyTested && previous?.status === 'connected' && previous.lastSuccessAt
      && +now - Date.parse(previous.lastSuccessAt) < 5 * 60_000) return current;
    return { ...current, connection: {
      target, status: successful ? 'connected' : 'failed', checkedAt: now.toISOString(),
      lastSuccessAt: successful ? now.toISOString() : previous?.lastSuccessAt,
    } };
  });
}
