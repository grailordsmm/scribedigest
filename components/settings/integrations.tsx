'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { formatWorkspaceDate, type AnalyticsConnection, type AnalyticsSettings, type RegionalSettings, type TagManagerSettings } from '@/lib/settings/model';
import { SettingsFeedback, settingsGrid, TextField, useSettingsRequest } from './fields';

export function TagManagerCard({ settings }: { settings: TagManagerSettings }) {
  const [form, setForm] = useState(settings);
  const [saved, setSaved] = useState(settings);
  const { request, busy, message, failed } = useSettingsRequest();
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await request<{ settings?: TagManagerSettings }>('tag-manager', 'Google Tag Manager settings saved.', form);
    if (result?.settings) {
      setSaved(result.settings);
      setForm(result.settings);
    }
  }
  const status = saved.enabled ? 'Enabled' : saved.containerId ? 'Disabled' : 'Not Configured';
  return <form className="min-w-0" onSubmit={save}>
    <Card>
    <CardHeader className="flex flex-wrap items-center justify-between gap-2">
      <CardTitle><h2>Google Tag Manager</h2></CardTitle>
      <Badge variant={saved.enabled ? 'secondary' : 'outline'}>{status}</Badge>
    </CardHeader>
    <CardContent className="space-y-4">
    <fieldset disabled={busy} className="space-y-4">
      <TextField label="Container ID" value={form.containerId} placeholder="GTM-XXXXXXX" maxLength={24} required={form.enabled}
        onChange={event => setForm({ ...form, containerId: event.target.value })} />
      <Label htmlFor="gtm-enabled" className="flex min-h-9 justify-between gap-3">
        Enable Integration
        <Switch id="gtm-enabled" checked={form.enabled} disabled={busy} onCheckedChange={enabled => setForm({ ...form, enabled })} />
      </Label>
    </fieldset>
    <p className="text-sm text-muted-foreground">Loads on public flipbook pages in production after visitor consent.</p>
    <SettingsFeedback message={message} failed={failed} />
    </CardContent>
    <CardFooter className="flex-wrap justify-between gap-2">
      <Button asChild variant="outline"><a href="https://tagmanager.google.com/" target="_blank" rel="noopener noreferrer">Manage in GTM <ExternalLink aria-hidden="true" /></a></Button>
      <Button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save Changes'}</Button>
    </CardFooter>
    </Card>
  </form>;
}

export function AnalyticsConnectionCard({ settings, initialConnection, authentication, regional }: {
  settings: AnalyticsSettings; initialConnection?: AnalyticsConnection; authentication: string; regional: RegionalSettings;
}) {
  const [form, setForm] = useState(settings);
  const [saved, setSaved] = useState(settings);
  const [connection, setConnection] = useState(initialConnection);
  const [testing, setTesting] = useState(false);
  const router = useRouter();
  const { request, busy, message, failed } = useSettingsRequest();
  const dirty = Object.keys(saved).some(key => saved[key as keyof AnalyticsSettings] !== form[key as keyof AnalyticsSettings]);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await request<{ settings?: AnalyticsSettings; connection?: AnalyticsConnection | null }>('analytics', 'GA4 settings saved.', form);
    if (result?.settings) {
      setSaved(result.settings);
      setForm(result.settings);
      setConnection(result.connection ?? undefined);
      router.refresh();
    }
  }
  async function test() {
    setTesting(true);
    const result = await request<{ connection?: AnalyticsConnection }>('analytics', 'Google Analytics connection verified.');
    if (result?.connection) setConnection(result.connection);
    setTesting(false);
  }
  const status = connection?.status === 'connected' ? 'Connected' : connection?.status === 'failed' ? 'Connection Failed' : 'Not Connected';
  return <form className="min-w-0" onSubmit={save}>
    <Card>
    <CardHeader className="flex flex-wrap items-center justify-between gap-2">
      <CardTitle><h2>Google Analytics 4</h2></CardTitle>
      <Badge variant={connection?.status === 'connected' ? 'secondary' : 'outline'}>{status}</Badge>
    </CardHeader>
    <CardContent className="space-y-4">
    <fieldset disabled={busy} className={settingsGrid}>
      <TextField label="Property ID" inputMode="numeric" maxLength={20} value={form.propertyId}
        onChange={event => setForm({ ...form, propertyId: event.target.value })} />
      <TextField label="Flipbook Stream ID" inputMode="numeric" maxLength={20} value={form.flipbookStreamId}
        onChange={event => setForm({ ...form, flipbookStreamId: event.target.value })} />
    </fieldset>
    <p className="text-sm text-muted-foreground">Enter the stream ID if the GA4 property contains other streams.</p>
    <dl className="space-y-2 border-y py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2"><dt>Authentication</dt><dd className="text-slate-600">{authentication === 'Unverified' && connection?.lastSuccessAt ? 'Application Default Credentials verified' : authentication}</dd></div>
      {connection?.lastSuccessAt && <div className="flex flex-wrap items-center justify-between gap-2">
        <dt>Last Successful Request</dt><dd className="text-muted-foreground">{formatWorkspaceDate(connection.lastSuccessAt, regional, true)}</dd>
      </div>}
    </dl>
    <SettingsFeedback message={message} failed={failed} />
    </CardContent>
    <CardFooter className="flex-wrap justify-between gap-2">
      <Button asChild variant="outline"><a href="https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart" target="_blank" rel="noopener noreferrer">Setup Guide <ExternalLink aria-hidden="true" /></a></Button>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" type="button" onClick={test} disabled={busy || dirty || !saved.propertyId}>{testing ? 'Testing…' : 'Test Connection'}</Button>
        <Button type="submit" disabled={busy}>{busy && !testing ? 'Saving…' : 'Save Changes'}</Button>
      </div>
    </CardFooter>
    </Card>
  </form>;
}
