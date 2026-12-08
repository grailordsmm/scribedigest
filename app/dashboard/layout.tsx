import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BookOpen, LogOut } from 'lucide-react';
import { DashboardNavigation } from '@/components/dashboard/navigation';
import { AnalyticsQueryProvider } from '@/components/analytics/query';
import { signedIn } from '@/lib/auth';
import { getSettings } from '@/lib/settings/store';
import { WorkspacePreferencesProvider } from '@/components/settings/preferences';
import { Button } from '@/components/ui/button';

function SignOut({ className }: { className: string }) {
  return <form method="post" action="/api/logout" className={className}>
    <Button type="submit" variant="ghost" size="sm" aria-label="Sign Out">
      <LogOut aria-hidden="true" /><span className="hidden min-[360px]:inline">Sign Out</span>
    </Button>
  </form>;
}

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!await signedIn()) redirect('/login');
  const { general, site } = await getSettings();
  const collapsed = general.sidebar === 'collapsed';
  const columns = collapsed ? 'lg:grid-cols-[72px_minmax(0,1fr)]' : 'lg:grid-cols-[218px_minmax(0,1fr)]';
  return <WorkspacePreferencesProvider settings={general}>
    <div className="workspace-surface admin-font min-h-screen bg-slate-50 text-slate-950" data-theme={general.theme}>
      <div className={'mx-auto grid min-h-screen max-w-[1680px] ' + columns}>
        <aside className={'min-w-0 border-b bg-card px-3 py-2.5 sm:px-4 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-r lg:border-b-0 lg:py-4' + (collapsed ? ' lg:px-3' : '')}>
          <div className="mb-2 flex min-w-0 items-center justify-between gap-2 lg:mb-7 lg:block">
            <Link href="/dashboard" title={site.applicationName} aria-label={site.applicationName} className="workspace-title block min-w-0 truncate px-2 py-1 font-semibold [--workspace-title-size:1.5rem]">
              <span className={collapsed ? 'lg:hidden' : undefined}>{site.applicationName}</span>
              {collapsed && <BookOpen aria-hidden="true" className="mx-auto hidden size-6 lg:block" />}
            </Link>
            <SignOut className="shrink-0 lg:hidden" />
          </div>
          <DashboardNavigation collapsed={collapsed} />
        </aside>
        <div className="min-w-0">
          <header className="hidden min-h-14 items-center justify-end border-b bg-card px-8 lg:flex">
            <SignOut className="shrink-0" />
          </header>
          <main className="mx-auto w-full max-w-[1400px] min-w-0 px-4 py-5 sm:px-6 sm:py-7 xl:px-8">
            <AnalyticsQueryProvider>{children}</AnalyticsQueryProvider>
          </main>
        </div>
      </div>
    </div>
  </WorkspacePreferencesProvider>;
}
