'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { WorkspacePageHeader } from './page-header';
import { RealtimeHeadline, SetupMessage } from '@/components/analytics/panel';
import { AnalyticsTable, KpiCards, TrafficChart } from '@/components/analytics/visuals';
import { useReport } from '@/components/analytics/query';
import { datesForPreset } from '@/lib/analytics/dates';
import type { AnalyticsOptions } from '@/lib/analytics/model';
import { useWorkspacePreferences } from '@/components/settings/preferences';
import { formatWorkspaceDate } from '@/lib/settings/model';

export function ExecutiveOverview({ options, count, recent }: {
  options: AnalyticsOptions; count: number; recent: { id: string; title: string; createdAt: string }[];
}) {
  const period = datesForPreset('30', options.today);
  const regional = useWorkspacePreferences();
  const params = new URLSearchParams(period);
  const available = options.configured || options.localData;
  const analytics = useReport('/api/analytics/summary?' + params, available);
  const realtime = useReport('/api/analytics/realtime', available, true);
  return <div className="min-w-0 space-y-5">
    <WorkspacePageHeader title="Overview" actions={
      <div className="grid gap-2 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap">
        <Button asChild className="min-[360px]:col-span-2"><Link href="/dashboard/flipbooks?upload=1">Upload Flipbook</Link></Button>
        <Button asChild variant="outline"><Link href="/dashboard/analytics">View Analytics</Link></Button>
        <Button asChild variant="outline"><Link href="/dashboard/flipbooks">Manage Publications</Link></Button>
      </div>
    } />
    {!available && <SetupMessage />}
    {available && analytics.isPending && <div role="status"><span className="sr-only">Loading Analytics</span><Skeleton className="h-28 w-full motion-reduce:animate-none" /></div>}
    {analytics.error && <Alert variant="destructive"><AlertDescription>{analytics.error.message}</AlertDescription></Alert>}
    {analytics.data?.kpis && <KpiCards kpis={analytics.data.kpis} />}
    {analytics.data?.trend && <TrafficChart trend={analytics.data.trend} />}
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <Card className="min-w-0">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle><h2>Publications</h2></CardTitle>
          {count > 0 && <span className="text-sm tabular-nums text-muted-foreground">{count} {count === 1 ? 'flipbook' : 'flipbooks'}</span>}
        </CardHeader>
        <CardContent>
        {recent.length ? <ul className="mt-2 divide-y divide-slate-100">
          {recent.map(book => <li key={book.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
            <a className="min-w-0 break-words text-blue-800 underline underline-offset-2" href={'/' + book.id} target="_blank" rel="noopener noreferrer">{book.title}</a>
            <time className="shrink-0 text-slate-500" dateTime={book.createdAt}>{formatWorkspaceDate(book.createdAt, regional)}</time>
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">No flipbooks yet.</p>}
        </CardContent>
      </Card>
      {realtime.data && <RealtimeHeadline report={realtime.data} />}
      {realtime.error && <Alert variant="destructive"><AlertDescription>{realtime.error.message}</AlertDescription></Alert>}
      {analytics.data?.tables[0] && <div className="min-w-0 lg:col-span-2"><AnalyticsTable report={analytics.data.tables[0]} compact /></div>}
    </div>
  </div>;
}
