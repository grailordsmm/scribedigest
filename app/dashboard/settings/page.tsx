import { GeneralSettingsForm } from '@/components/settings/general';
import { WorkspacePageHeader } from '@/components/dashboard/page-header';
import { getSettings } from '@/lib/settings/store';

export default async function SettingsPage() {
  const { general } = await getSettings();
  return <section className="max-w-3xl space-y-5">
    <WorkspacePageHeader title="General Settings" />
    <GeneralSettingsForm settings={general} />
  </section>;
}
