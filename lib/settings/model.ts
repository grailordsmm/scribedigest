export const dateFormats = ['MMM DD, YYYY', 'DD MMM YYYY', 'YYYY-MM-DD'] as const;
export const languages = { 'en-US': 'English (United States)', 'en-PH': 'English (Philippines)', 'en-GB': 'English (United Kingdom)' };
export const themes = ['light', 'dark', 'system'] as const;
export const sidebars = ['expanded', 'collapsed'] as const;

export type GeneralSettings = {
  timezone: string;
  dateFormat: typeof dateFormats[number];
  language: keyof typeof languages;
  theme: typeof themes[number];
  sidebar: typeof sidebars[number];
};
export type RegionalSettings = Pick<GeneralSettings, 'timezone' | 'dateFormat' | 'language'>;
export type TagManagerSettings = { containerId: string; enabled: boolean };
export type AnalyticsSettings = { propertyId: string; flipbookStreamId: string };
export type AnalyticsConnection = {
  target: string;
  status: 'connected' | 'failed';
  checkedAt: string;
  lastSuccessAt?: string;
};

export function connectionForProperty(property: string, connection?: AnalyticsConnection) {
  if (!property || !connection) return undefined;
  if (connection.target === property) return connection;
  const [previousMain, previousFlipbook] = connection.target.split('/');
  if (connection.status === 'connected' && (previousFlipbook || previousMain) === property) {
    return { ...connection, target: property };
  }
}

export const siteDefaults = {
  applicationName: 'ScribeDigest',
  mainWebsiteUrl: 'https://scribedigest.com',
  flipbookWebsiteUrl: 'https://flipbook.scribedigest.com',
};
export const generalDefaults: GeneralSettings = {
  timezone: 'Asia/Manila',
  dateFormat: 'MMM DD, YYYY',
  language: 'en-US',
  theme: 'light',
  sidebar: 'expanded',
};
export const tagManagerDefaults: TagManagerSettings = { containerId: '', enabled: false };

export function isTimezone(value: string) {
  if (value.length > 100 || !/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(value)) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
}

export function formatWorkspaceDate(value: string, settings: RegionalSettings, withTime = false) {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? value + 'T12:00:00Z' : value);
  if (Number.isNaN(+date)) return '—';
  const timeZone = dateOnly ? 'UTC' : settings.timezone;
  const fields = new Intl.DateTimeFormat(settings.language, {
    timeZone, year: 'numeric', month: settings.dateFormat === 'YYYY-MM-DD' ? '2-digit' : 'short', day: '2-digit',
  }).formatToParts(date);
  const parts = Object.fromEntries(fields.map(({ type, value }) => [type, value]));
  const day = settings.dateFormat === 'YYYY-MM-DD' ? [parts.year, parts.month, parts.day].join('-')
    : settings.dateFormat === 'DD MMM YYYY' ? [parts.day, parts.month, parts.year].join(' ')
    : parts.month + ' ' + parts.day + ', ' + parts.year;
  if (!withTime || dateOnly) return day;
  return day + ' · ' + new Intl.DateTimeFormat(settings.language, { timeZone, timeStyle: 'short' }).format(date);
}

export class SettingsValidationError extends Error {}

function objectOf(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) {
    throw new SettingsValidationError('Unexpected settings fields.');
  }
  return value as Record<string, unknown>;
}

function field(value: unknown, name: string, max: number) {
  if (typeof value !== 'string' || value.length > max || /[\x00-\x1F\x7F]/.test(value)) {
    throw new SettingsValidationError('Enter a valid ' + name + '.');
  }
  return value.trim();
}

function choice<T extends string>(value: unknown, choices: readonly T[], label: string): T {
  const found = choices.find(option => option === value);
  if (!found) throw new SettingsValidationError('Choose a valid ' + label + '.');
  return found;
}

export function validateGeneral(value: unknown): GeneralSettings {
  const settings = objectOf(value, ['timezone', 'dateFormat', 'language', 'theme', 'sidebar']);
  const timezone = field(settings.timezone, 'time zone', 100);
  if (!isTimezone(timezone)) throw new SettingsValidationError('Use a valid IANA time zone such as Asia/Manila.');
  return {
    timezone,
    dateFormat: choice(settings.dateFormat, dateFormats, 'date format'),
    language: choice(settings.language, Object.keys(languages) as (keyof typeof languages)[], 'language'),
    theme: choice(settings.theme, themes, 'theme'),
    sidebar: choice(settings.sidebar, sidebars, 'sidebar layout'),
  };
}

export function tagManagerId(value?: string) {
  const id = value?.trim().toUpperCase() ?? '';
  return /^GTM-[A-Z0-9]{4,16}$/.test(id) ? id : '';
}

export function eligibleTagHost(siteUrl: string, requestHost: string) {
  const match = /^([a-z0-9.-]+)(?::\d+)?$/i.exec(requestHost);
  if (!match) return false;
  const host = match[1].toLowerCase();
  if (!host.includes('.') || host.endsWith('.localhost') || /^\d+(?:\.\d+){3}$/.test(host)) return false;
  const site = new URL(siteUrl);
  return site.protocol === 'https:' && site.hostname === host;
}

export function validateTagManager(value: unknown): TagManagerSettings {
  const settings = objectOf(value, ['containerId', 'enabled']);
  const input = field(settings.containerId, 'GTM container ID', 24);
  const containerId = tagManagerId(input);
  if ((input || settings.enabled === true) && !containerId) throw new SettingsValidationError('Enter a GTM container ID such as GTM-XXXXXXX.');
  if (typeof settings.enabled !== 'boolean') throw new SettingsValidationError('Choose whether to enable Google Tag Manager.');
  return { containerId, enabled: settings.enabled };
}

export function numericAnalyticsId(value?: string) {
  const id = value?.trim() ?? '';
  return /^\d{4,20}$/.test(id) ? id : '';
}

export function validateAnalytics(value: unknown): AnalyticsSettings {
  const settings = objectOf(value, ['propertyId', 'flipbookStreamId']);
  const id = (key: keyof AnalyticsSettings, label: string) => {
    const value = field(settings[key], label, 20);
    if (value && !numericAnalyticsId(value)) throw new SettingsValidationError('Enter a numeric ' + label + '.');
    return value;
  };
  return { propertyId: id('propertyId', 'GA4 property ID'), flipbookStreamId: id('flipbookStreamId', 'flipbook stream ID') };
}

export function createSettingsStore<T>(read: () => Promise<T>, write: (value: T) => Promise<void>) {
  let pending = Promise.resolve();
  return function update(change: (current: T) => T) {
    const next = pending.then(async () => {
      const current = await read();
      const value = change(current);
      if (value !== current) await write(value);
      return value;
    });
    pending = next.then(() => {}, () => {});
    return next;
  };
}
