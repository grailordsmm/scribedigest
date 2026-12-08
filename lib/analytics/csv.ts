import type { Report } from './model';

function csvCell(value: string | number | null) {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  // Labels can come from public page titles, campaigns and custom dimensions.
  const text = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function reportCsv(report: Report) {
  const lines: string[] = [];
  const add = (...values: (string | number | null)[]) => lines.push(values.map(csvCell).join(','));
  if (report.period) add('Date Range', report.period.start, report.period.end);
  if (report.comparison) add('Comparison', report.comparison.start, report.comparison.end);
  if (report.kpis) {
    add('Metric', 'Current', 'Previous', 'Unit');
    for (const kpi of report.kpis) add(kpi.label, kpi.value, kpi.previous, kpi.format ?? 'number');
    lines.push('');
  }
  if (report.trend?.length) {
    add('Date', 'Active Users', 'Sessions', 'Views', 'Comparison Date', 'Previous Active Users', 'Previous Sessions', 'Previous Views');
    for (const row of report.trend) add(row.date, row.activeUsers, row.sessions, row.screenPageViews, row.comparisonDate ?? null, row.previousActiveUsers ?? null, row.previousSessions ?? null, row.previousViews ?? null);
    lines.push('');
  }
  for (const table of report.tables) {
    add(table.title);
    add(...table.columns.map(column => column.label));
    for (const row of table.rows) add(...table.columns.map(column => row[column.key] ?? null));
    lines.push('');
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
