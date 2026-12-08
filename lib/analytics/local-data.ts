import type { CoreRequest, Filter, GoogleReport, RealtimeRequest } from './client';

export const localAnalyticsProperty = 'local-analytics';

export const localPublications = [
  { id: '99000001', title: 'The Winter Reading Issue' },
  { id: '99000002', title: 'The Independent Authors Issue' },
  { id: '99000003', title: 'The Short Fiction Issue' },
  { id: '99000004', title: 'The Summer Reading Issue' },
  { id: '99000005', title: 'The Debut Authors Issue' },
];

export function localDataEnabled(nodeEnv = process.env.NODE_ENV, setting = process.env.GA4_LOCAL_DATA) {
  return nodeEnv === 'development' && setting === '1';
}

const visitors = [
  ['United States', 'New York'], ['Taiwan', 'Taipei'], ['United Kingdom', 'London'],
  ['Canada', 'Toronto'], ['Australia', 'Melbourne'], ['Philippines', 'Manila'],
  ['Germany', 'Berlin'], ['Singapore', 'Singapore'], ['India', 'Bengaluru'],
  ['France', 'Paris'], ['Japan', 'Tokyo'], ['New Zealand', 'Auckland'],
];
const sponsors = ['Copperleaf Books', 'Paper Lantern Press', 'Northline Literary', 'Juniper Audio'];
const readerEvents = ['flipbook_open', 'flipbook_page_turn', 'flipbook_download', 'flipbook_share'];
const catalog: Record<string, string[]> = {
  sessionDefaultChannelGroup: ['Organic Search', 'Direct', 'Organic Social', 'Referral', 'Email', 'Paid Search', 'Unassigned'],
  sessionSourceMedium: ['google / organic', '(direct) / (none)', 'newsletter / email', 'instagram.com / social', 'goodreads.com / referral', 'facebook.com / social', 'bing / organic', 'bookblog.example / referral', 'reddit.com / referral', 'linkedin.com / social', 'duckduckgo / organic', 'google / cpc', 'pinterest.com / social'],
  sessionMedium: ['organic', '(none)', 'email', 'social', 'referral', 'cpc'],
  sessionSource: ['goodreads.com', 'bookblog.example', 'reddit.com', 'author-news.example', 'literary-calendar.example', 'reading-list.example'],
  sessionCampaignName: ['(not set)', 'winter-reading', 'monthly-newsletter', 'short-fiction-issue', 'independent-authors', 'literary-weekend'],
  newVsReturning: ['new', 'returning'],
  language: ['English', 'Chinese (Traditional)', 'Spanish', 'French', 'German', 'Japanese', 'Tagalog'],
  deviceCategory: ['mobile', 'desktop', 'tablet'],
  browser: ['Chrome', 'Safari', 'Edge', 'Firefox', 'Samsung Internet', 'Opera'],
  operatingSystem: ['Windows', 'iOS', 'Android', 'macOS', 'Linux', 'Chrome OS'],
  screenResolution: ['1920x1080', '390x844', '1366x768', '412x915', '1440x900', '1536x864', '1280x720', '393x852', '768x1024', '2560x1440'],
  'customEvent:flipbook_page': Array.from({ length: 20 }, (_, i) => String(i + 2)),
};

function hash(text: string) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return value >>> 0;
}

function condition(expression: Filter | null | undefined, field: string): NonNullable<Filter['filter']> | undefined {
  if (expression?.filter?.fieldName === field) return expression.filter;
  return expression?.andGroup?.expressions?.map(child => condition(child, field)).find(Boolean);
}

function publicationPath(expression: Filter | null | undefined) {
  const filter = condition(expression, 'pagePath')?.stringFilter;
  return filter?.matchType === 'EXACT' ? filter.value : undefined;
}

function dimensionsFor(name: string, filter: Filter | null | undefined) {
  const bookPath = publicationPath(filter);
  const publications = localPublications.map(book => ['/' + book.id, book.title]);
  if (bookPath) {
    const found = publications.find(([path]) => path === bookPath);
    if (!found) publications.unshift([bookPath, 'Publication ' + bookPath.slice(1)]);
  }
  if (name === 'pageTitle') return publications.map(([path, title]) => [title, path]);
  if (name === 'unifiedScreenName') return publications.map(([, title]) => [title]);
  if (name === 'pagePath') return publications.filter(([path]) => !bookPath || path === bookPath).map(([path]) => [path]);
  if (name === 'landingPage') return publications.map(([path]) => [path]);
  if (name === 'country') return visitors;
  if (name === 'eventName') {
    const allowed = condition(filter, 'eventName')?.inListFilter?.values;
    const siteEvents = ['page_view', 'session_start', 'user_engagement', 'first_visit', 'scroll'];
    return (allowed ?? [...siteEvents, ...readerEvents, 'view_promotion', 'select_promotion']).map(event => [event]);
  }
  if (name === 'itemBrand') return sponsors.map((sponsor, i) => [sponsor, localPublications[i].id, 'page-' + (2 + i * 2)]);
  return (catalog[name] ?? []).map(value => [value]);
}

function metricValues(base: number, seed: string) {
  const variation = (hash(seed) % 100) / 100;
  const activeUsers = Math.round(base);
  const sessions = Math.round(base * (1.26 + variation * 0.32));
  const views = Math.round(sessions * (1.54 + variation * 0.87));
  const engagement = 0.49 + variation * 0.27;
  const impressions = Math.round(base * 0.45);
  const clicks = Math.round(impressions * (0.023 + variation * 0.058));
  return {
    activeUsers, sessions, screenPageViews: views, engagedSessions: Math.round(sessions * engagement),
    totalUsers: Math.round(activeUsers * 1.14), newUsers: Math.round(activeUsers * (0.55 + variation * 0.15)),
    userEngagementDuration: Math.round(activeUsers * (33 + variation * 44)),
    engagementRate: engagement, bounceRate: 1 - engagement, screenPageViewsPerSession: sessions ? views / sessions : 0,
    eventCount: Math.round(sessions * (3.1 + variation * 1.1)), keyEvents: Math.round(sessions * 0.058),
    itemsViewedInPromotion: impressions, itemsClickedInPromotion: clicks,
    itemPromotionClickThroughRate: impressions ? clicks / impressions : 0,
  } satisfies Record<string, number>;
}

export function localReport(request: CoreRequest | RealtimeRequest, now = Date.now()): GoogleReport {
  const bookPath = publicationPath(request.dimensionFilter);
  const scale = bookPath ? 0.05 + (hash(bookPath) % 8) / 100 : 1;
  const range = 'dateRanges' in request ? request.dateRanges?.[0] : undefined;
  const start = range?.startDate || '';
  const end = range?.endDate || '';
  const dayMs = 86_400_000;
  const startDay = Date.parse(start) / dayMs;
  const days = range ? Math.round(Date.parse(end) / dayMs - startDay) + 1 : 1;
  const minute = Math.floor(now / 60_000);
  const first = request.dimensions?.[0]?.name;

  const baseForDay = (day: number) => {
    const weekday = new Date(day * dayMs).getUTCDay();
    const weekly = weekday === 0 || weekday === 6 ? 0.72 : 1;
    return (225 + 65 * Math.sin(day / 9) + hash(String(day)) % 110) * weekly * scale;
  };
  const total = range
    ? Array.from({ length: days }, (_, i) => baseForDay(startDay + i)).reduce((sum, day) => sum + day, 0)
    : (75 + hash(String(minute)) % 45) * scale;
  const groups = !first ? [[]]
    : first === 'date' ? Array.from({ length: days }, (_, i) => [new Date((startDay + i) * dayMs).toISOString().slice(0, 10).replaceAll('-', '')])
    : first === 'minutesAgo' ? Array.from({ length: 30 }, (_, i) => [String(i)])
    : dimensionsFor(first, request.dimensionFilter);

  const rows = groups.slice(0, Number(request.limit) || groups.length).map((group, index) => {
    const base = first === 'date' ? baseForDay(startDay + index)
      : first === 'minutesAgo' ? (4 + hash(String(minute - index)) % 24) * scale
      : first ? total * 0.62 / (1 + index * 0.63) : total;
    const metrics = metricValues(base, start + end + group.join('/') + (range ? '' : minute));
    return {
      dimensionValues: group.slice(0, request.dimensions?.length).map(value => ({ value })),
      metricValues: (request.metrics ?? []).map(({ name }) => ({ value: String(metrics[name as keyof typeof metrics] ?? 0) })),
    };
  });

  return { rows, rowCount: groups.length };
}
