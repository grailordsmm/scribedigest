import { AnalyticsConnectionCard, TagManagerCard } from '@/components/settings/integrations';
import { WorkspacePageHeader } from '@/components/dashboard/page-header';
import { analyticsCredentials } from '@/lib/analytics/config';
import { getSettings } from '@/lib/settings/store';

export default async function IntegrationsPage() {
  const settings = await getSettings();
  const { connection } = settings;
  const authentication = analyticsCredentials() ? 'Service account configured'
    : process.env.GOOGLE_APPLICATION_CREDENTIALS ? 'Application Default Credentials configured'
    : connection?.lastSuccessAt ? 'Application Default Credentials verified' : 'Unverified';
  return <div className="space-y-5">
    <WorkspacePageHeader title="Integrations" />
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
      <TagManagerCard settings={settings.tagManager} />
      <AnalyticsConnectionCard settings={settings.analytics} initialConnection={connection} authentication={authentication}
        regional={settings.general} />
    </div>
  </div>;
}
