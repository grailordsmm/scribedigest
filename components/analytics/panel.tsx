'use client';

import Link from 'next/link';
import { createContext, useContext, useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { WorkspacePageHeader } from '@/components/dashboard/page-header';
import { datesForPreset, defaultAnalyticsDateRange, defaultComparison, presets, validDate, periodLength, type Preset } from '@/lib/analytics/dates';
import { analyticsSections, formatMetric, type AnalyticsOptions, type Report, type Section } from '@/lib/analytics/model';
import { fetchReport, useReport } from './query';
import { useWorkspacePreferences } from '@/components/settings/preferences';
import { formatWorkspaceDate } from '@/lib/settings/model';
import { AnalyticsTable, BreakdownChart, KpiCards, TrafficChart } from './visuals';

type BookChoice = { id: string; title: string };
function useFilterState(options: AnalyticsOptions) {
  const [preset, setPreset] = useState<Preset>(defaultAnalyticsDateRange);
  const [custom, setCustom] = useState(() => datesForPreset(defaultAnalyticsDateRange, options.today));
  const [compare, setCompare] = useState<string>(defaultComparison);
  return { options, preset, setPreset, custom, setCustom, compare, setCompare };
}
const Filters = createContext<ReturnType<typeof useFilterState> | null>(null);

export function AnalyticsFiltersProvider({ options, children }: { options: AnalyticsOptions; children: React.ReactNode }) {
  return <Filters.Provider value={useFilterState(options)}>{children}</Filters.Provider>;
}

export function SetupMessage() {
  return <Card>
    <CardHeader><CardTitle><h2>Connect Google Analytics</h2></CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <p className="text-sm text-muted-foreground">Add a GA4 property and grant the service account Viewer access.</p>
      <Button asChild variant="outline"><Link href="/dashboard/settings/integrations">View Integrations</Link></Button>
    </CardContent>
  </Card>;
}

export function RealtimeHeadline({ report }: { report: Report }) {
  const { language } = useWorkspacePreferences();
  return <Card>
    <CardHeader><CardTitle><h2>Active Users in the Last 30 Minutes</h2></CardTitle></CardHeader>
    <CardContent><p className="text-2xl font-semibold tabular-nums sm:text-3xl">{formatMetric(Number(report.tables[0]?.rows[0]?.activeUsers ?? 0), 'number', language)}</p></CardContent>
  </Card>;
}

export function ReportPanel({ section, publications = [], initialBook = '' }: {
  section: Section; publications?: BookChoice[]; initialBook?: string;
}) {
  const filters = useContext(Filters);
  if (!filters) throw new Error('Analytics filters are unavailable');
  const { options, preset, custom, compare } = filters;
  const regional = useWorkspacePreferences();
  const dateId = useId();
  const client = useQueryClient();
  const [selectedBook, setBook] = useState<string | undefined>();
  const book = selectedBook ?? initialBook;
  const [refreshingUrl, setRefreshingUrl] = useState('');
  const [refreshError, setRefreshError] = useState<{ url: string; message: string }>();
  const realtime = section === 'realtime';
  const readerOnly = section === 'publications' || section === 'advertisers';
  const period = preset === 'custom' ? custom : datesForPreset(preset, options.today);
  const valid = realtime || (validDate(period.start) && validDate(period.end) && period.start <= period.end && period.end <= options.today && periodLength(period) <= 366);
  const params = new URLSearchParams();
  if (!realtime) {
    params.set('start', period.start);
    params.set('end', period.end);
    params.set('compare', compare);
  }
  if (section === 'publications' && book) params.set('book', book);
  const url = '/api/analytics/' + section + (params.size ? '?' + params : '');
  const separator = params.size ? '&' : '?';
  const available = options.configured || options.localData;
  const report = useReport(url, available && valid, realtime);
  const data = report.data;
  const busy = report.isFetching || refreshingUrl === url;
  const titles = Object.fromEntries(publications.map(item => [item.id, item.title]));
  const lead = data?.tables[0];
  async function refresh() {
    setRefreshingUrl(url);
    setRefreshError(undefined);
    try {
      await client.cancelQueries({ queryKey: ['analytics', url], exact: true });
      client.setQueryData(['analytics', url], await fetchReport(url + separator + 'refresh=1'));
    } catch (error) {
      setRefreshError({ url, message: error instanceof Error ? error.message : 'Could not refresh analytics.' });
    } finally { setRefreshingUrl(current => current === url ? '' : current); }
  }

  return <div className="min-w-0 space-y-5">
    <WorkspacePageHeader title={analyticsSections[section]} actions={
      (section === 'content' || readerOnly) && <nav className="flex flex-wrap gap-1.5" aria-label="Publication Reports">
        <Button asChild size="sm" variant={section === 'content' ? 'secondary' : 'outline'}><Link aria-current={section === 'content' ? 'page' : undefined} href="/dashboard/analytics/content">Pages</Link></Button>
        <Button asChild size="sm" variant={section === 'publications' ? 'secondary' : 'outline'}><Link aria-current={section === 'publications' ? 'page' : undefined} href="/dashboard/analytics/publications">Publications</Link></Button>
        <Button asChild size="sm" variant={section === 'advertisers' ? 'secondary' : 'outline'}><Link aria-current={section === 'advertisers' ? 'page' : undefined} href="/dashboard/analytics/advertisers">Advertisers</Link></Button>
      </nav>
    } />
    {!available ? <SetupMessage /> : <>
      <Card className="min-w-0">
        <CardContent className="space-y-3">
          <div className="flex min-w-0 flex-col gap-3 md:flex-row md:flex-wrap md:items-end md:justify-between">
          {!realtime && <div className="grid min-w-0 gap-3 min-[360px]:grid-cols-2 md:flex md:flex-wrap md:items-end">
            <Label className="grid gap-1.5 md:w-40">Date Range
              <NativeSelect value={preset} onChange={event => {
                const next = event.target.value as Preset;
                if (next === 'custom') filters.setCustom(period);
                filters.setPreset(next);
              }}>{Object.entries(presets).map(([key, text]) => <NativeSelectOption key={key} value={key}>{text}</NativeSelectOption>)}</NativeSelect>
            </Label>
            <Label className="grid gap-1.5 md:w-44">Compare With
              <NativeSelect value={compare} onChange={event => filters.setCompare(event.target.value)}>
                <NativeSelectOption value="previous">Previous Period</NativeSelectOption>
                <NativeSelectOption value="year">Previous Year</NativeSelectOption>
              </NativeSelect>
            </Label>
            {preset === 'custom' && <>
              <Label className="grid min-w-0 gap-1.5 md:w-36">Start Date<Input aria-describedby={!valid ? dateId : undefined} aria-invalid={!valid} type="date" max={options.today} value={custom.start} onChange={event => filters.setCustom({ ...custom, start: event.target.value })} /></Label>
              <Label className="grid min-w-0 gap-1.5 md:w-36">End Date<Input aria-describedby={!valid ? dateId : undefined} aria-invalid={!valid} type="date" max={options.today} value={custom.end} onChange={event => filters.setCustom({ ...custom, end: event.target.value })} /></Label>
            </>}
            {section === 'publications' && <Label className="col-span-full grid min-w-0 gap-1.5 md:w-60">Publication
              <NativeSelect value={book} onChange={event => setBook(event.target.value)}>
                <NativeSelectOption value="">All Publications</NativeSelectOption>
                {publications.map(item => <NativeSelectOption key={item.id} value={item.id}>{item.title}</NativeSelectOption>)}
              </NativeSelect>
            </Label>}
          </div>}
          <div className="flex flex-wrap items-center gap-2 md:ml-auto">
            <Button type="button" variant="outline" onClick={refresh} disabled={busy || !valid}><RefreshCw aria-hidden="true" className="size-4" />Refresh</Button>
            {data && <Button asChild variant="outline"><a href={url + separator + 'format=csv'}><Download aria-hidden="true" className="size-4" />Export CSV</a></Button>}
          </div>
        </div>
          {!valid && <Alert id={dateId} variant="destructive"><AlertDescription>Enter a valid range of up to 366 days ending today or earlier.</AlertDescription></Alert>}
          {data && <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {data.period && <span>{formatWorkspaceDate(data.period.start, regional)} – {formatWorkspaceDate(data.period.end, regional)}</span>}
            {data.comparison && <span>vs. {formatWorkspaceDate(data.comparison.start, regional)} – {formatWorkspaceDate(data.comparison.end, regional)}</span>}
            <time dateTime={data.updatedAt}>Updated {formatWorkspaceDate(data.updatedAt, regional, true)}</time>
          </div>}
        </CardContent>
      </Card>
      {busy && !data && <div role="status"><span className="sr-only">Loading Report</span><Skeleton className="h-32 w-full motion-reduce:animate-none" /></div>}
      {report.error && <Alert variant="destructive"><AlertDescription>{report.error.message}</AlertDescription></Alert>}
      {refreshError?.url === url && <Alert variant="destructive"><AlertDescription>{refreshError.message}</AlertDescription></Alert>}
      {data && <>
        {realtime && <RealtimeHeadline report={data} />}
        {data.kpis && <KpiCards kpis={data.kpis} />}
        {data.trend && <TrafficChart trend={data.trend} />}
        {section === 'acquisition' && lead && <BreakdownChart title="Sessions by Channel" data={lead.rows.slice(0, 8)} labelKey="sessionDefaultChannelGroup" valueKey="sessions" caption="Sessions" />}
        {section === 'technology' && lead && <BreakdownChart title="Active Users by Device" data={lead.rows.slice(0, 8)} labelKey="deviceCategory" valueKey="activeUsers" caption="Active Users" />}
        {realtime && <BreakdownChart title="Active Users by Minute" data={Array.from({ length: 30 }, (_, index) => {
          const minute = 29 - index;
          return { minutesAgo: String(minute), activeUsers: data.tables[1]?.rows.find(row => Number(row.minutesAgo) === minute)?.activeUsers ?? 0 };
        })} labelKey="minutesAgo" valueKey="activeUsers" caption="Active Users" />}
        {data.notes?.map(note => <p key={note} className="text-sm text-slate-600">{note}</p>)}
        <div className="grid gap-4 2xl:grid-cols-2">
          {data.tables.slice(realtime ? 2 : 0).map(table => <AnalyticsTable key={table.title} report={table} publicationTitles={section === 'publications' ? titles : undefined} />)}
        </div>
      </>}
    </>}
  </div>;
}
