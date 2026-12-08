'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { dateFormats, languages, type GeneralSettings } from '@/lib/settings/model';
import { SelectField, SettingsFeedback, settingsGrid, TextField, useSettingsRequest } from './fields';

export function GeneralSettingsForm({ settings }: { settings: GeneralSettings }) {
  const [form, setForm] = useState(settings);
  const { request, busy, message, failed } = useSettingsRequest();
  const router = useRouter();
  const field = <K extends keyof GeneralSettings>(key: K, value: GeneralSettings[K]) => setForm(current => ({ ...current, [key]: value }));

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await request<{ settings?: GeneralSettings }>('general', 'General settings saved.', form);
    if (result?.settings) {
      setForm(result.settings);
      router.refresh();
    }
  }

  return <form className="space-y-4" onSubmit={save}>
    <Card>
      <CardHeader><CardTitle><h2 id="regional-heading">Regional Preferences</h2></CardTitle></CardHeader>
      <CardContent><fieldset aria-labelledby="regional-heading" disabled={busy} className={settingsGrid}>
        <TextField label="Time Zone" value={form.timezone} onChange={event => field('timezone', event.target.value)} required maxLength={100} list="workspace-timezones" />
        <datalist id="workspace-timezones">
          {['Asia/Manila', 'Asia/Taipei', 'Asia/Singapore', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'UTC'].map(zone => <option key={zone} value={zone} />)}
        </datalist>
        <SelectField label="Date Format" value={form.dateFormat} choices={dateFormats.map(format => [format, format])} onChange={value => field('dateFormat', value as GeneralSettings['dateFormat'])} />
        <SelectField label="Language" value={form.language} choices={Object.entries(languages)} onChange={value => field('language', value as GeneralSettings['language'])} />
      </fieldset></CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle><h2 id="appearance-heading">Appearance</h2></CardTitle></CardHeader>
      <CardContent><fieldset aria-labelledby="appearance-heading" disabled={busy} className={settingsGrid}>
        <SelectField label="Theme" value={form.theme} choices={ [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']] } onChange={value => field('theme', value as GeneralSettings['theme'])} />
        <SelectField label="Sidebar" value={form.sidebar} choices={ [['expanded', 'Expanded'], ['collapsed', 'Collapsed']] } onChange={value => field('sidebar', value as GeneralSettings['sidebar'])} />
      </fieldset></CardContent>
    </Card>
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Changes'}</Button>
      <SettingsFeedback message={message} failed={failed} />
    </div>
  </form>;
}
