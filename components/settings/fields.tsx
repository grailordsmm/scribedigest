'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

export const settingsGrid = 'grid min-w-0 gap-4 sm:grid-cols-2';

export function TextField({ label, ...props }: React.ComponentProps<typeof Input> & { label: string }) {
  return <Label className="grid min-w-0 gap-1.5">{label}<Input {...props} /></Label>;
}

export function SelectField({ label, value, choices, onChange }: {
  label: string; value: string; choices: [string, string][]; onChange: (value: string) => void;
}) {
  return <Label className="grid min-w-0 gap-1.5">{label}
    <NativeSelect value={value} onChange={event => onChange(event.target.value)}>
      {choices.map(([key, text]) => <NativeSelectOption key={key} value={key}>{text}</NativeSelectOption>)}
    </NativeSelect>
  </Label>;
}

export function useSettingsRequest() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  async function request<T>(section: string, success: string, body?: object): Promise<T | undefined> {
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const response = await fetch('/api/settings/' + section, body
        ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : { method: 'POST' });
      const result = await response.json();
      setFailed(!response.ok);
      setMessage(response.ok ? success : (result.error || 'Could not update settings.'));
      return result;
    } catch {
      setFailed(true);
      setMessage('Could not reach the settings API. Try again.');
    } finally { setBusy(false); }
  }
  return { request, busy, message, failed };
}

export function SettingsFeedback({ message, failed }: { message: string; failed: boolean }) {
  if (!message) return null;
  return failed
    ? <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>
    : <p role="status" className="text-sm text-emerald-700">{message}</p>;
}
