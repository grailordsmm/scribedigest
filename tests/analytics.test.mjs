import test from 'node:test';
import assert from 'node:assert/strict';
import { createReportCache } from '../lib/analytics/cache.ts';
import { reportCsv } from '../lib/analytics/csv.ts';
import { alignedComparisonDays, comparisonFor, datesForPreset, daysIn, validDate } from '../lib/analytics/dates.ts';
import { localDataEnabled, localPublications, localReport } from '../lib/analytics/local-data.ts';

test('analytics date ranges are inclusive and handle leap years', () => {
  const period = datesForPreset('7', '2024-03-03');
  assert.deepEqual(period, { start: '2024-02-26', end: '2024-03-03' });
  assert.deepEqual(datesForPreset('lastMonth', '2024-03-03'), { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(comparisonFor(period, 'previous'), { start: '2024-02-19', end: '2024-02-25' });
  assert.deepEqual(comparisonFor({ start: '2024-02-29', end: '2024-03-03' }, 'year'), { start: '2023-02-28', end: '2023-03-03' });
  assert.equal(daysIn(period).length, 7);
  assert.equal(validDate('2026-02-30'), false);
  const leapPeriod = { start: '2024-02-28', end: '2024-03-01' };
  assert.deepEqual(alignedComparisonDays(leapPeriod, comparisonFor(leapPeriod, 'year'), 'year'), ['2023-02-28', undefined, '2023-03-01']);
});

test('the report cache shares requests, throttles refresh, expires, and retries failures', async context => {
  let now = 0;
  context.mock.method(Date, 'now', () => now);
  const get = createReportCache();
  let calls = 0;
  const load = async () => ({ value: ++calls });
  const [first, second] = await Promise.all([get('key', 60_000, false, load), get('key', 60_000, true, load)]);
  assert.equal(first, second);
  now = 10_000;
  assert.equal(await get('key', 60_000, true, load), first);
  now = 30_000;
  assert.equal((await get('key', 60_000, true, load)).value, 2);
  now = 90_000;
  await assert.rejects(get('key', 60_000, false, async () => { throw new Error('unavailable'); }), /unavailable/);
  assert.equal((await get('key', 60_000, false, load)).value, 3);
});

test('CSV preserves report labels without allowing spreadsheet formulas', () => {
  const csv = reportCsv({ updatedAt: '', tables: [{
    title: 'Top pages',
    columns: [{ key: 'title', label: 'Title' }, { key: 'count', label: 'Views' }],
    rows: [{ title: ' =HYPERLINK("https://example.com")', count: 42 }, { title: 'A, B', count: null }],
  }] });
  assert.match(csv, /"' =HYPERLINK\(""https:\/\/example\.com""\)",42\r\n/);
  assert.match(csv, /"A, B",\r\n/);
});

test('local analytics is opt-in and stays off in production', () => {
  assert.equal(localDataEnabled('development', '1'), true);
  assert.equal(localDataEnabled('development', '0'), false);
  assert.equal(localDataEnabled('production', '1'), false);
});

test('local analytics keeps history stable and reports flipbook pages and publication details', () => {
  const report = {
    dateRanges: [{ startDate: '2025-02-27', endDate: '2025-03-02' }],
    dimensions: [{ name: 'date' }], metrics: [{ name: 'activeUsers' }],
  };
  const historical = localReport(report, 0);
  assert.deepEqual(historical, localReport(report, 60_000));
  assert.equal(historical.rows.length, 4);
  assert.equal(historical.rows[0].dimensionValues[0].value, '20250227');
  const top = localReport({ ...report, dimensions: [{ name: 'pageTitle' }, { name: 'pagePath' }] });
  assert.deepEqual(top.rows.map(row => row.dimensionValues[1].value), localPublications.map(book => '/' + book.id));
  const bookPath = '/' + localPublications[0].id;
  const publications = localReport({ ...report, dimensions: [{ name: 'pagePath' }],
    dimensionFilter: { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'EXACT', value: bookPath } } },
  });
  assert.deepEqual(publications.rows.map(row => row.dimensionValues[0].value), [bookPath]);
  const realtime = localReport({ dimensions: [{ name: 'minutesAgo' }], metrics: [{ name: 'activeUsers' }] }, 60_000);
  assert.equal(realtime.rows.length, 30);
  assert.notEqual(realtime.rows[0].metricValues[0].value, realtime.rows[1].metricValues[0].value);
});
