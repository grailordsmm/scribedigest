import 'server-only';
import { BetaAnalyticsDataClient, protos } from '@google-analytics/data';
import { analyticsCredentials } from './config';

export type CoreRequest = protos.google.analytics.data.v1beta.IRunReportRequest;
export type RealtimeRequest = protos.google.analytics.data.v1beta.IRunRealtimeReportRequest;
export type Filter = protos.google.analytics.data.v1beta.IFilterExpression;
export type GoogleReport = Pick<protos.google.analytics.data.v1beta.IRunReportResponse, 'rows' | 'rowCount' | 'metadata'>;

let client: BetaAnalyticsDataClient | undefined;
export const reportOptions = { timeout: 15_000 };
export function analyticsClient() {
  return client ??= new BetaAnalyticsDataClient({
    credentials: analyticsCredentials(),
    scopes: ['https://www.googleapis.com/auth/analytics.readonly'],
  });
}

export function valuesFilter(fieldName: string, values: string[]): Filter {
  return { filter: { fieldName, inListFilter: { values, caseSensitive: false } } };
}
export function exactFilter(fieldName: string, value: string): Filter {
  return { filter: { fieldName, stringFilter: { value, matchType: 'EXACT', caseSensitive: true } } };
}
export function combineFilters(...filters: (Filter | undefined)[]) {
  const expressions = filters.filter((filter): filter is Filter => Boolean(filter));
  return expressions.length > 1 ? { andGroup: { expressions } } : expressions[0];
}
