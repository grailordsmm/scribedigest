'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table';
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatMetric, type Kpi, type ReportTable, type Row } from '@/lib/analytics/model';
import { useWorkspacePreferences } from '@/components/settings/preferences';
import { formatWorkspaceDate } from '@/lib/settings/model';

const ink = 'var(--report-line, #24558d)';
const secondary = 'var(--report-comparison, #6b7280)';

export function KpiCards({ kpis }: { kpis: Kpi[] }) {
  const { language } = useWorkspacePreferences();
  return <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
    {kpis.map(kpi => {
      const delta = kpi.previous ? (kpi.value - kpi.previous) / kpi.previous : null;
      const change = delta === null ? (kpi.value ? '—' : '0%') : (delta > 0 ? '+' : '') + formatMetric(delta, 'percent', language);
      const changeLabel = delta === null && kpi.value ? 'No Prior Baseline' : change + ' Compared With the Previous Range';
      return <Card key={kpi.key} className="min-w-0 gap-2 px-3 py-3 sm:px-4">
        <h2 className="text-xs font-medium leading-tight text-muted-foreground sm:text-sm">{kpi.label}</h2>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <div className="min-w-0 text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">{formatMetric(kpi.value, kpi.format, language)}</div>
          <span className="text-xs font-medium tabular-nums text-muted-foreground" title={changeLabel}>
            <span aria-hidden="true">{change}</span><span className="sr-only">{changeLabel}</span>
          </span>
        </div>
        <div aria-hidden="true">
          <ChartContainer className="aspect-auto h-7 w-full sm:h-9" config={{ value: { label: kpi.label, color: ink } }}>
            <LineChart data={kpi.points}>
              <Line type="linear" dataKey="value" stroke="var(--color-value)" strokeWidth={1.5} dot={kpi.points.length === 1} isAnimationActive={false} />
            </LineChart>
          </ChartContainer>
        </div>
      </Card>;
    })}
  </div>;
}

const trafficMetrics = {
  activeUsers: { label: 'Active Users', previous: 'previousActiveUsers' },
  sessions: { label: 'Sessions', previous: 'previousSessions' },
  screenPageViews: { label: 'Views', previous: 'previousViews' },
} as const;

export function TrafficChart({ trend }: { trend: Row[] }) {
  const [metric, setMetric] = useState<keyof typeof trafficMetrics>('activeUsers');
  const regional = useWorkspacePreferences();
  const axisNumber = new Intl.NumberFormat(regional.language, { notation: 'compact' });
  const axisDate = new Intl.DateTimeFormat(regional.language, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const { label, previous } = trafficMetrics[metric];
  const config: ChartConfig = { [metric]: { label: 'Current ' + label, color: ink }, [previous]: { label: 'Comparison ' + label, color: secondary } };
  return <Card className="min-w-0">
    <CardHeader className="flex flex-wrap items-center justify-between gap-3">
      <CardTitle><h2>Traffic Trend</h2></CardTitle>
      <div className="w-36">
        <NativeSelect size="sm" aria-label="Traffic Metric" value={metric} onChange={event => setMetric(event.target.value as typeof metric)}>
          {Object.entries(trafficMetrics).map(([key, value]) => <NativeSelectOption value={key} key={key}>{value.label}</NativeSelectOption>)}
        </NativeSelect>
      </div>
    </CardHeader>
    <CardContent className="min-w-0">
    <ChartContainer config={config} className="aspect-auto h-52 w-full sm:h-64">
      <LineChart accessibilityLayer data={trend} margin={{ left: 4, right: 12, top: 4 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} tickFormatter={value => axisDate.format(new Date(String(value) + 'T12:00:00Z'))} />
        <YAxis width={40} tickLine={false} axisLine={false} tickFormatter={value => axisNumber.format(value)} allowDecimals={false} />
        <ChartTooltip content={<ChartTooltipContent labelFormatter={value => formatWorkspaceDate(String(value), regional)} />} />
        <Line name={metric} dataKey={metric} stroke={ink} strokeWidth={2} dot={trend.length === 1} isAnimationActive={false} />
        <Line name={previous} dataKey={previous} stroke={secondary} strokeWidth={1.5} strokeDasharray="4 4" dot={trend.length === 1} isAnimationActive={false} />
      </LineChart>
    </ChartContainer>
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t-2 border-[var(--report-line)]" />Current Period</span>
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t-2 border-dashed border-[var(--report-comparison)]" />Comparison Period</span>
    </div>
    </CardContent>
  </Card>;
}

export function BreakdownChart({ title, data, labelKey, valueKey, caption }: {
  title: string; data: Row[]; labelKey: string; valueKey: string; caption?: string;
}) {
  const { language } = useWorkspacePreferences();
  const axisNumber = new Intl.NumberFormat(language, { notation: 'compact' });
  if (!data.length) return null;
  return <Card className="min-w-0">
    <CardHeader><CardTitle><h2>{title}</h2></CardTitle></CardHeader>
    <CardContent className="min-w-0">
    <ChartContainer config={{ [valueKey]: { label: caption ?? 'Count', color: ink } }} className="aspect-auto h-48 w-full sm:h-56">
      <BarChart accessibilityLayer data={data} margin={{ left: 4, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={labelKey} axisLine={false} tickLine={false} minTickGap={12} tickFormatter={value => String(value).length > 16 ? String(value).slice(0, 15) + '…' : String(value)} />
        <YAxis width={36} axisLine={false} tickLine={false} tickFormatter={value => axisNumber.format(value)} allowDecimals={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey={valueKey} fill={'var(--color-' + valueKey + ')'} radius={[3, 3, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ChartContainer>
    </CardContent>
  </Card>;
}

export function AnalyticsTable({ report, publicationTitles, compact = false }: { report: ReportTable; publicationTitles?: Record<string, string>; compact?: boolean }) {
  const { language } = useWorkspacePreferences();
  const [filter, setFilter] = useState('');
  const columns = useMemo(() => report.columns.map(column => ({
    id: column.key,
    header: column.label,
    accessorFn: (row: Row) => {
      const value = row[column.key];
      return column.key === 'pagePath' && publicationTitles ? publicationTitles[String(value).slice(1)] ?? value : value;
    },
    cell: ({ row, getValue }: { row: { original: Row }; getValue: () => unknown }) => {
      const value = getValue();
      if (column.key === 'pagePath' && publicationTitles?.[String(row.original.pagePath).slice(1)]) {
        return <Link href={'/dashboard/analytics/publications?book=' + String(row.original.pagePath).slice(1)} className="font-medium text-blue-800 underline underline-offset-2">{String(value)}</Link>;
      }
      return typeof value === 'number' ? formatMetric(value, column.format, language) : (value == null || value === '' ? '—' : String(value));
    },
  })), [report.columns, publicationTitles, language]);
  const table = useReactTable({
    data: report.rows, columns, state: { globalFilter: filter }, onGlobalFilterChange: setFilter,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });
  return <Card className="min-w-0">
    <CardHeader className="flex flex-wrap items-center justify-between gap-2">
      <CardTitle><h2>{report.title}</h2></CardTitle>
      {!compact && report.rows.length > 5 && <Input className="w-full sm:w-44" aria-label={'Filter ' + report.title} placeholder="Filter Rows" value={filter} onChange={event => setFilter(event.target.value)} />}
    </CardHeader>
    <CardContent className="min-w-0">
    <Table className="text-sm">
      <TableHeader>{table.getHeaderGroups().map(group => <TableRow key={group.id}>{group.headers.map(header => {
        const order = header.column.getIsSorted();
        const Icon = order === 'asc' ? ArrowUp : order === 'desc' ? ArrowDown : ChevronsUpDown;
        return <TableHead key={header.id} aria-sort={order === 'asc' ? 'ascending' : order === 'desc' ? 'descending' : undefined}>
          <Button type="button" variant="ghost" size="xs" className="-ml-1.5 gap-1 text-left text-xs" onClick={header.column.getToggleSortingHandler()}>
            {flexRender(header.column.columnDef.header, header.getContext())}<Icon className="size-3 text-slate-400" aria-hidden="true" />
          </Button>
        </TableHead>;
      })}</TableRow>)}</TableHeader>
      <TableBody>{table.getRowModel().rows.map(row => <TableRow key={row.id}>{row.getVisibleCells().map(cell => <TableCell key={cell.id} className="max-w-md whitespace-normal break-words tabular-nums">
        {flexRender(cell.column.columnDef.cell, cell.getContext())}
      </TableCell>)}</TableRow>)}</TableBody>
    </Table>
    {!table.getRowModel().rows.length && <p className="mt-3 text-sm text-slate-500">{filter ? 'No matching rows.' : 'No data for this selection.'}</p>}
    {table.getPageCount() > 1 && <div className="mt-3 flex items-center justify-end gap-2 text-xs text-slate-600">
      <span>Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}</span>
      <Button variant="outline" size="sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>Previous</Button>
      <Button variant="outline" size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>Next</Button>
    </div>}
    </CardContent>
  </Card>;
}
