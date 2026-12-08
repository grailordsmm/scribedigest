import type { Column } from './model';
import type { Filter } from './client';

export type Definition = {
  title: string;
  dimensions: Column[];
  metrics: Column[];
  filter?: Filter;
  limit?: number;
};

const columns = (entries: [string, string][]): Column[] => entries.map(([key, label]) => ({ key, label }));
export const active = { key: 'activeUsers', label: 'Active Users' };
const users = { key: 'totalUsers', label: 'Total Users' };
const newUsers = { key: 'newUsers', label: 'New Users' };
export const sessions = { key: 'sessions', label: 'Sessions' };
export const views = { key: 'screenPageViews', label: 'Views' };
const eventCount = { key: 'eventCount', label: 'Events' };
const duration: Column = { key: 'userEngagementDuration', label: 'Engagement Time', format: 'duration' };
const engagement: Column = { key: 'engagementRate', label: 'Engagement Rate', format: 'percent' };
const bounce: Column = { key: 'bounceRate', label: 'Bounce Rate', format: 'percent' };
const viewsPerSession: Column = { key: 'screenPageViewsPerSession', label: 'Views per Session', format: 'decimal' };
const average: Column = { key: 'averageEngagement', label: 'Avg. Engagement per User', format: 'duration' };
export const overviewMetrics = [active, newUsers, sessions, views, duration, engagement, bounce, viewsPerSession, users];
export const overviewKpis = [active, newUsers, sessions, views, average, engagement, bounce, viewsPerSession];

function report(title: string, dimensions: [string, string][], metrics: Column[], limit?: number): Definition {
  return { title, dimensions: columns(dimensions), metrics, limit };
}

export const totals = report('Totals', [], overviewMetrics);
export const trend = report('Daily Traffic', [['date', 'Date']], overviewMetrics, 366);
export const topPages = report('Top Flipbook Pages', [['pageTitle', 'Page Title'], ['pagePath', 'Path']], [views, active, duration]);
const devices = report('Devices', [['deviceCategory', 'Device']], [active, sessions]);

export const coreDefinitions = {
  acquisition: [
    report('Traffic Channels', [['sessionDefaultChannelGroup', 'Channel']], [sessions, { key: 'engagedSessions', label: 'Engaged Sessions' }]),
    report('Sources and Mediums', [['sessionSourceMedium', 'Source / Medium']], [sessions, active]),
    report('Traffic Mediums', [['sessionMedium', 'Medium']], [sessions, active]),
    {
      ...report('Referrals', [['sessionSource', 'Referring Source']], [sessions, active]),
      filter: { filter: { fieldName: 'sessionMedium', stringFilter: { value: 'referral', matchType: 'EXACT' as const } } },
    },
    report('Campaigns', [['sessionCampaignName', 'Campaign']], [sessions, { key: 'keyEvents', label: 'Key Events' }]),
  ],
  audience: [
    report('New and Returning Visitors', [['newVsReturning', 'Visitor Type']], [active, sessions]),
    report('Countries', [['country', 'Country']], [active]),
    report('Cities', [['country', 'Country'], ['city', 'City']], [active]),
    report('Languages', [['language', 'Language']], [active]),
  ],
  content: [
    topPages,
    report('Landing Pages', [['landingPage', 'Landing Page']], [sessions, bounce, viewsPerSession]),
    report('Events', [['eventName', 'Event']], [eventCount]),
  ],
  technology: [
    devices,
    report('Browsers', [['browser', 'Browser']], [active]),
    report('Operating Systems', [['operatingSystem', 'Operating system']], [active]),
    report('Screen Resolutions', [['screenResolution', 'Resolution']], [active]),
  ],
  advertisers: [
    report('Advertiser Performance', [['itemBrand', 'Advertiser']], [
      { key: 'itemsViewedInPromotion', label: 'Impressions' }, { key: 'itemsClickedInPromotion', label: 'Clicks' },
      { key: 'itemPromotionClickThroughRate', label: 'Users’ Click-Through Rate', format: 'percent' },
    ]),
    report('Placements by Publication', [['itemBrand', 'Advertiser'], ['itemId', 'Publication ID'], ['itemPromotionCreativeSlot', 'Placement']], [
      { key: 'itemsViewedInPromotion', label: 'Impressions' }, { key: 'itemsClickedInPromotion', label: 'Clicks' },
      { key: 'itemPromotionClickThroughRate', label: 'Users’ Click-Through Rate', format: 'percent' },
    ]),
  ],
};

export const publicationPaths = report('Publications by Reader Path', [['pagePath', 'Reader Path']], [views, active, duration], 100);
export const publicationEvents = {
  ...report('Reader Interactions', [['eventName', 'Event']], [eventCount]),
  filter: {
    filter: {
      fieldName: 'eventName',
      inListFilter: { values: ['flipbook_open', 'flipbook_page_turn', 'flipbook_download', 'flipbook_share'], caseSensitive: true },
    },
  },
};
export const publicationByPage = {
  ...report('Page Turns by Page', [['customEvent:flipbook_page', 'Page']], [eventCount]),
  filter: { filter: { fieldName: 'eventName', stringFilter: { value: 'flipbook_page_turn', matchType: 'EXACT' as const } } },
};
export const realtimeDefinitions = [
  report('Active in the Last 30 Minutes', [], [active]),
  report('Users by Minute', [['minutesAgo', 'Minutes Ago']], [active], 30),
  report('Countries', [['country', 'Country']], [active]),
  report('Cities', [['country', 'Country'], ['city', 'City']], [active]),
  report('Page Titles', [['unifiedScreenName', 'Page Title']], [views, active]),
  report('Live Events', [['eventName', 'Event']], [eventCount]),
];
