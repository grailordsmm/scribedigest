import { AnalyticsFiltersProvider } from '@/components/analytics/panel';
import { AnalyticsNavigation } from '@/components/dashboard/navigation';
import { analyticsOptions } from '@/lib/analytics/config';

export default async function AnalyticsLayout({ children }: { children: React.ReactNode }) {
  const options = await analyticsOptions();
  return <AnalyticsFiltersProvider options={options}>
    <AnalyticsNavigation />
    {children}
  </AnalyticsFiltersProvider>;
}
