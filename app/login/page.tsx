import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { configured, signedIn } from '@/lib/auth';
import LoginForm from './form';
import { turnstileConfig } from '@/lib/turnstile';
import { getSettings } from '@/lib/settings/store';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';

export const dynamic = 'force-dynamic';
export default async function LoginPage() {
  if (await signedIn()) redirect('/dashboard');
  const { site } = await getSettings();
  const security = turnstileConfig((await headers()).get('host') ?? '');
  return <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-8">
    <div className="w-full min-w-0 max-w-sm space-y-5">
      <div className="workspace-title text-center font-semibold">{site.applicationName}</div>
      <Card>
        <CardContent className="min-w-0">
          <h1 className="sr-only">Sign In</h1>
          {configured() && security ? <LoginForm sitekey={security.sitekey} />
            : <Alert><AlertDescription>Admin access or sign-in security is not configured. Check the setup instructions and restart the app.</AlertDescription></Alert>}
        </CardContent>
      </Card>
    </div>
  </main>;
}
