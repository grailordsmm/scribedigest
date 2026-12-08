import 'server-only';
import { analyticsClient, combineFilters, exactFilter, reportOptions, valuesFilter, type CoreRequest, type Filter, type GoogleReport } from './client';
import { analyticsOptions } from './config';
import { createReportCache } from './cache';
import { alignedComparisonDays, comparisonFor, datesForPreset, daysIn, defaultAnalyticsDateRange, defaultComparison, periodLength, validDate, type ComparisonMode } from './dates';
import { active, coreDefinitions, overviewKpis, publicationByPage, publicationEvents, publicationPaths, realtimeDefinitions, topPages, totals, trend, type Definition } from './definitions';
import { localAnalyticsProperty, localReport } from './local-data';
import { getSettings, saveConnection } from '@/lib/settings/store';
import type { Column, Period, Report, ReportTable, Row, Section } from './model';

type ReportSection = Section | 'summary';
type ReportParameters = {
  property: string;
  filter?: Filter;
  period?: Period;
  comparison?: Period;
  compare?: ComparisonMode;
  book?: string;
  connectionTarget?: string;
};
const cache = createReportCache<Report>();
const ttl: Record<ReportSection, number> = {
  summary: 15, overview: 15, acquisition: 30, audience: 30, content: 30, technology: 60,
  realtime: 1, publications: 30, advertisers: 30,
};
export class ReportError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function parameters(section: ReportSection, search: URLSearchParams, settings: Awaited<ReturnType<typeof getSettings>>, options: Awaited<ReturnType<typeof analyticsOptions>>): ReportParameters {
  const { propertyId: property, flipbookStreamId } = settings.analytics;
  const connectionTarget = options.localData ? undefined : property;
  if (!property && !options.localData) throw new ReportError('Connect a GA4 property in Settings → Integrations to load reports.', 503);
  const propertyPath = options.localData ? localAnalyticsProperty : 'properties/' + property;
  if (section === 'realtime') {
    return { property: propertyPath, filter: flipbookStreamId ? valuesFilter('streamId', [flipbookStreamId]) : undefined, connectionTarget };
  }

  const fallback = datesForPreset(section === 'summary' ? '30' : defaultAnalyticsDateRange, options.today);
  const start = search.get('start') ?? (search.has('end') ? '' : fallback.start);
  const end = search.get('end') ?? (search.has('start') ? '' : fallback.end);
  const period = { start, end };
  if (!validDate(start) || !validDate(end) || end > options.today || start > end || periodLength(period) > 366) {
    throw new ReportError('Choose a valid date range of up to 366 days ending today or earlier.', 400);
  }
  const compare = search.get('compare') ?? defaultComparison;
  if (compare !== 'previous' && compare !== 'year') throw new ReportError('Invalid comparison period.', 400);
  const book = search.get('book') || '';
  if (book && (section !== 'publications' || !/^[1-9]\d{7}$/.test(book))) throw new ReportError('Invalid publication ID.', 400);
  const readerHost = new URL(settings.site.flipbookWebsiteUrl).hostname;
  const filter = combineFilters(valuesFilter('hostName', [readerHost]), book ? exactFilter('pagePath', '/' + book) : undefined);
  return { property: propertyPath, filter, period, comparison: comparisonFor(period, compare), compare, book, connectionTarget };
}

function rowsFor(definition: Definition, response: GoogleReport): Row[] {
  return (response.rows ?? []).map(row => {
    const fields: Row = {};
    definition.dimensions.forEach(({ key }, index) => {
      const value = row.dimensionValues?.[index]?.value ?? '';
      fields[key] = key === 'date' ? value.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') : value;
    });
    definition.metrics.forEach(({ key }, index) => {
      const value = Number(row.metricValues?.[index]?.value);
      fields[key] = Number.isFinite(value) ? value : 0;
    });
    return fields;
  });
}

function buildCore(definition: Definition, period: Period, filter?: Filter): CoreRequest {
  const { dimensions, metrics } = definition;
  return {
    dateRanges: [{ startDate: period.start, endDate: period.end }],
    dimensions: dimensions.map(({ key }) => ({ name: key })),
    metrics: metrics.map(({ key }) => ({ name: key })),
    dimensionFilter: combineFilters(filter, definition.filter),
    limit: definition.limit ?? 50,
    ...(dimensions.length > 0 ? {
      orderBys: dimensions[0].key === 'date'
        ? [{ dimension: { dimensionName: 'date' } }]
        : [{ metric: { metricName: metrics[0].key }, desc: true }],
    } : {}),
  };
}

async function runCore(property: string, requests: CoreRequest[]) {
  if (property === localAnalyticsProperty) return requests.map(request => localReport(request));
  const groups: CoreRequest[][] = [];
  for (let index = 0; index < requests.length; index += 5) groups.push(requests.slice(index, index + 5));
  const results = await Promise.all(groups.map(async batch => {
    const [result] = await analyticsClient().batchRunReports({ property, requests: batch }, reportOptions);
    if (result.reports?.length !== batch.length) throw new Error('Incomplete GA4 response');
    return result.reports;
  }));
  return results.flat();
}

const rowKey = (row: Row, dimensions: Column[]) => JSON.stringify(dimensions.map(({ key }) => row[key]));
function tableFor(definition: Definition, current: GoogleReport, previous?: GoogleReport): ReportTable {
  const rows = rowsFor(definition, current);
  const columns = [...definition.dimensions, ...definition.metrics];
  if (previous) {
    const prior = new Map(rowsFor(definition, previous).map(row => [rowKey(row, definition.dimensions), row]));
    const metric = definition.metrics[0];
    columns.push({ ...metric, key: 'prior', label: 'Previous ' + metric.label });
    for (const row of rows) row.prior = prior.get(rowKey(row, definition.dimensions))?.[metric.key] ?? null;
  }
  return { title: definition.title, columns, rows };
}
function metricOf(row: Row | undefined, key: string) {
  if (key === 'averageEngagement') {
    const users = Number(row?.activeUsers || 0);
    return users ? Number(row?.userEngagementDuration || 0) / users : 0;
  }
  return Number(row?.[key] ?? 0);
}
function periodsWithTrend(current: GoogleReport, previous: GoogleReport, period: Period, comparison: Period, mode: ComparisonMode) {
  const currentByDate = new Map(rowsFor(trend, current).map(row => [row.date, row]));
  const previousByDate = new Map(rowsFor(trend, previous).map(row => [row.date, row]));
  const previousDays = alignedComparisonDays(period, comparison, mode);
  return daysIn(period).map((date, index) => {
    const previousDate = previousDays[index];
    return { date, current: currentByDate.get(date), previousDate, previous: previousDate ? previousByDate.get(previousDate) : undefined };
  });
}
function realtimeTable(definition: Definition, result: GoogleReport) {
  const table = tableFor(definition, result);
  if (!definition.dimensions.length && table.rows.length === 0) table.rows.push({ [active.key]: 0 });
  return table;
}

async function loadRealtime(property: string, filter?: Filter): Promise<Report> {
  const now = Date.now();
  const tables = await Promise.all(realtimeDefinitions.map(async definition => {
    const request = {
      property, dimensionFilter: filter,
      dimensions: definition.dimensions.map(({ key }) => ({ name: key })),
      metrics: definition.metrics.map(({ key }) => ({ name: key })),
      limit: definition.limit ?? 25,
      ...(definition.dimensions.length ? { orderBys: [{ metric: { metricName: definition.metrics[0].key }, desc: true }] } : {}),
    };
    const result = property === localAnalyticsProperty ? localReport(request, now)
      : (await analyticsClient().runRealtimeReport(request, reportOptions))[0];
    return realtimeTable(definition, result);
  }));
  return { updatedAt: new Date().toISOString(), tables };
}

async function loadHistorical(section: Exclude<ReportSection, 'realtime'>, property: string, filter: Filter | undefined, period: Period, comparison: Period, mode: ComparisonMode, book?: string): Promise<Report> {
  const includeSummary = section === 'overview' || section === 'summary' || (section === 'publications' && !!book);
  let definitions: Definition[];
  if (section === 'summary') definitions = [{ ...topPages, limit: 5 }];
  else if (section === 'overview') definitions = [];
  else if (section === 'publications') {
    const paths = { ...publicationPaths, filter: {
      filter: { fieldName: 'pagePath', stringFilter: { matchType: 'FULL_REGEXP' as const, value: '^/[1-9][0-9]{7}$' } },
    } };
    definitions = [paths, { ...publicationEvents, filter: combineFilters(paths.filter, publicationEvents.filter) }];
  } else definitions = coreDefinitions[section];
  if (includeSummary) definitions = [totals, trend, ...definitions];

  const reports = await runCore(property, definitions.flatMap(definition => [
    buildCore(definition, period, filter), buildCore(definition, comparison, filter),
  ]));
  const output: Report = { updatedAt: new Date().toISOString(), period, comparison, tables: [] };
  if (includeSummary) {
    const currentTotal = rowsFor(totals, reports[0])[0];
    const priorTotal = rowsFor(totals, reports[1])[0];
    const days = periodsWithTrend(reports[2], reports[3], period, comparison, mode);
    const kpis = section === 'summary' ? overviewKpis.filter(({ key }) => ['activeUsers', 'sessions', 'screenPageViews', 'engagementRate'].includes(key)) : overviewKpis;
    output.kpis = kpis.map(metric => ({
      ...metric, value: metricOf(currentTotal, metric.key), previous: metricOf(priorTotal, metric.key),
      points: days.map(({ date, current }) => ({ date, value: metricOf(current, metric.key) })),
    }));
    output.trend = days.map(({ date, current, previous, previousDate }) => ({
      date, activeUsers: metricOf(current, 'activeUsers'), sessions: metricOf(current, 'sessions'), screenPageViews: metricOf(current, 'screenPageViews'),
      comparisonDate: previousDate ?? null, previousActiveUsers: previousDate ? metricOf(previous, 'activeUsers') : null,
      previousSessions: previousDate ? metricOf(previous, 'sessions') : null, previousViews: previousDate ? metricOf(previous, 'screenPageViews') : null,
    }));
    if (section === 'overview') output.tables.push({
      title: 'Audience Totals', columns: [{ key: 'label', label: 'Metric' }, { key: 'value', label: 'Current' }, { key: 'prior', label: 'Previous' }],
      rows: [{ label: 'Total Users', value: metricOf(currentTotal, 'totalUsers'), prior: metricOf(priorTotal, 'totalUsers') }],
    });
  }
  definitions.forEach((definition, index) => {
    if (includeSummary && index < 2) return;
    output.tables.push(tableFor(definition, reports[index * 2], reports[index * 2 + 1]));
  });
  if (reports.some(report => report.metadata?.subjectToThresholding || report.metadata?.dataLossFromOtherRow)) {
    output.notes = ['Google Analytics applied reporting thresholds or grouped some rows for this date range.'];
  }
  if (section === 'publications' && book) {
    const canReportPages = property === localAnalyticsProperty || (await analyticsClient().getMetadata({ name: property + '/metadata' }, reportOptions))[0]
      .dimensions?.some(dimension => dimension.apiName === 'customEvent:flipbook_page');
    if (canReportPages) {
      const [current, previous] = await runCore(property, [buildCore(publicationByPage, period, filter), buildCore(publicationByPage, comparison, filter)]);
      output.tables.push(tableFor(publicationByPage, current, previous));
    } else {
      (output.notes ??= []).push('Register the GA4 event parameter flipbook_page as a custom dimension to see page-level turns.');
    }
  }
  return output;
}

export async function getAnalytics(section: ReportSection, search: URLSearchParams) {
  const settings = await getSettings();
  const options = await analyticsOptions(settings);
  const params = parameters(section, search, settings, options);
  const key = JSON.stringify([section, params]);
  const old = params.period && params.period.end < datesForPreset('7', options.today).start;
  const lifetime = (old ? 360 : ttl[section]) * 60_000;
  try {
    return await cache(key, lifetime, search.get('refresh') === '1', async () => {
      const report = params.period && params.comparison && params.compare
        ? await loadHistorical(section as Exclude<ReportSection, 'realtime'>, params.property, params.filter, params.period, params.comparison, params.compare, params.book)
        : await loadRealtime(params.property, params.filter);
      if (params.connectionTarget) await saveConnection(params.connectionTarget, true).catch(() => {});
      return report;
    });
  } catch (error) {
    const code = (error as { code?: number }).code;
    if (code === 7 || code === 16) throw new ReportError('Google denied access. Check the service account, enabled API and GA4 Viewer permission.', 502);
    if (code === 8) throw new ReportError('The GA4 reporting quota is temporarily exhausted. Try again shortly.', 429);
    if (code === 3 || code === 5) throw new ReportError('Google could not run this report. Check the GA4 property ID and report configuration.', 502);
    throw new ReportError('Could not load Google Analytics. Check the connection or try again.', 502);
  }
}
