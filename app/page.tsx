import { Button } from '@/components/ui/button';
import { PublicTracking } from '@/components/analytics/public-tracking';
import { getSettings } from '@/lib/settings/store';
import { publicTag } from '@/lib/settings/public-tag';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const settings = await getSettings();
  const tracking = await publicTag(settings);
  return <main className="admin-font mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center gap-5 px-6 py-16">
    <h1 className="workspace-title text-5xl font-semibold tracking-tight">{settings.site.applicationName}</h1>
    <p className="text-slate-600">Digital editions and flipbook publications.</p>
    <div className="flex flex-wrap gap-2">
      <Button asChild><a href={settings.site.mainWebsiteUrl}>Visit {settings.site.applicationName}</a></Button>
      <Button asChild variant="outline"><a href="/dashboard">Admin Workspace</a></Button>
    </div>
    {tracking.id && <PublicTracking {...tracking} />}
  </main>;
}
