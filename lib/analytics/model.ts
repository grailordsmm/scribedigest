export const analyticsSections = {
  overview: 'Overview',
  acquisition: 'Acquisition',
  audience: 'Audience',
  content: 'Content',
  technology: 'Technology',
  realtime: 'Realtime',
  publications: 'Publication Performance',
  advertisers: 'Advertiser Performance',
} as const;
export type Section = keyof typeof analyticsSections;
export type Period = { start: string; end: string };
export type MetricFormat = 'number' | 'decimal' | 'percent' | 'duration';
export type Column = { key: string; label: string; format?: MetricFormat };
export type Row = Record<string, string | number | null>;
export type ReportTable = { title: string; columns: Column[]; rows: Row[] };
export type Kpi = Column & { value: number; previous: number; points: Row[] };
export type Report = {
  updatedAt: string;
  period?: Period;
  comparison?: Period;
  kpis?: Kpi[];
  trend?: Row[];
  tables: ReportTable[];
  notes?: string[];
};
export type AnalyticsOptions = {
  today: string;
  configured: boolean;
  localData: boolean;
};

export function isSection(value: string): value is Section {
  return Object.hasOwn(analyticsSections, value);
}

export function formatMetric(value: number, format: MetricFormat = 'number', locale = 'en-US') {
  if (format === 'percent') return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(value);
  if (format === 'duration') {
    const seconds = Math.round(value);
    if (seconds < 60) return seconds + 's';
    if (seconds < 3600) return Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's';
    return Math.floor(seconds / 3600) + 'h ' + Math.floor(seconds % 3600 / 60) + 'm';
  }
  return new Intl.NumberFormat(locale, { maximumFractionDigits: format === 'decimal' ? 2 : 0 }).format(value);
}
