"use client";
import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Label } from '@/components/ui/label';

type TurnstileApi = { render: (element: HTMLElement, options: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void };
declare global { interface Window { turnstile?: TurnstileApi } }

export default function LoginForm({ sitekey }: { sitekey: string }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [token, setToken] = useState('');
  const [widgetSize, setWidgetSize] = useState<'compact' | 'flexible'>();
  const widgetContainer = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  useEffect(() => {
    const container = widgetContainer.current;
    if (!container) return;
    const update = () => setWidgetSize(container.clientWidth < 300 ? 'compact' : 'flexible');
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!widgetSize || !scriptReady || !widgetContainer.current || !window.turnstile) return;
    setToken('');
    const widget = window.turnstile.render(widgetContainer.current, {
      sitekey, action: 'login', size: widgetSize,
      callback: (value: string) => setToken(value),
      'expired-callback': () => setToken(''),
      'error-callback': () => { setToken(''); setError('Verification could not load. Please refresh and try again.'); },
    });
    widgetId.current = widget;
    return () => { window.turnstile?.remove(widget); widgetId.current = null; };
  }, [scriptReady, sitekey, widgetSize]);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) { setError('Please complete verification.'); return; }
    setBusy(true); setError('');
    try {
      const form = new FormData(e.currentTarget);
      const body = new URLSearchParams({ username: String(form.get('username') || ''), password: String(form.get('password') || ''), turnstileToken: token });
      const response = await fetch('/api/login', { method: 'POST', body });
      if (response.ok) { window.location.href = '/dashboard'; return; }
      const result = await response.json(); setError(result.error || 'Unable to sign in.');
    } catch { setError('Unable to connect. Please try again.'); }
    setToken('');
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
    setBusy(false);
  }
  return <form onSubmit={submit} className="space-y-4">
    <Label className="grid gap-1.5">Username<Input name="username" autoComplete="username" required /></Label>
    <div className="grid gap-1.5">
      <Label htmlFor="admin-password">Password</Label>
      <div className="relative">
        <Input id="admin-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required className="pr-11" />
        <Button type="button" variant="ghost" size="icon-sm" aria-label={showPassword ? 'Hide Password' : 'Show Password'} aria-pressed={showPassword}
          onClick={() => setShowPassword(!showPassword)} className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground">
          {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
      </div>
    </div>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setScriptReady(true)} onError={() => setError('Verification could not load. Please refresh and try again.')} />
    <div ref={widgetContainer} className="min-w-0 [&>div]:mx-auto" />
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    <Button type="submit" className="w-full" disabled={busy || !token}>{busy ? 'Signing In…' : 'Sign In'}</Button>
  </form>;
}
