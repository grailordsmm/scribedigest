'use client';

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { Report } from '@/lib/analytics/model';

export function AnalyticsQueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000, retry: false, refetchOnWindowFocus: false } },
  }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export async function fetchReport(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal, cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Unable to load analytics.');
  return result as Report;
}

export function useReport(url: string, enabled: boolean, realtime = false) {
  return useQuery({
    queryKey: ['analytics', url], queryFn: ({ signal }) => fetchReport(url, signal),
    enabled, refetchInterval: realtime ? 60_000 : false,
  });
}
