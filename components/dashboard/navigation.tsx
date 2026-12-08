'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, BookOpen, LayoutDashboard, Settings } from 'lucide-react';
import { analyticsSections } from '@/lib/analytics/model';
import { cn } from '@/lib/utils';
import { useWorkspacePreferences } from '@/components/settings/preferences';
import { Button } from '@/components/ui/button';

const navigation = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/flipbooks', label: 'Flipbooks', icon: BookOpen },
  { href: '/dashboard/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
];
const analyticsLinks = ['overview', 'acquisition', 'audience', 'content', 'technology', 'realtime'] as const;
const itemClass = 'text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground';

export function DashboardNavigation({ collapsed = false }: { collapsed?: boolean }) {
  const path = usePathname();
  return <nav aria-label="Workspace" className="grid grid-cols-4 gap-1 lg:block lg:space-y-1">
    {navigation.map(({ href, label, icon: Icon }) => {
      const current = path === href || (href !== '/dashboard' && path.startsWith(href + '/'));
      return <div key={href} className="min-w-0 lg:space-y-1">
        <Button asChild variant={current ? 'secondary' : 'ghost'} size="sm"
          className={cn(itemClass, 'h-11 w-full flex-col gap-1 px-1 text-xs sm:flex-row sm:gap-2 sm:text-sm lg:h-9',
            collapsed ? 'lg:justify-center' : 'lg:justify-start lg:px-2.5')}>
          <Link href={href} title={collapsed ? label : undefined} aria-current={path === href && href !== '/dashboard/analytics' ? 'page' : undefined}>
            <Icon aria-hidden="true" /><span className={collapsed ? 'lg:sr-only' : undefined}>{label}</span>
          </Link>
        </Button>
        {!collapsed && current && href.endsWith('/analytics') && <div className="ml-5 hidden border-l border-slate-200 pl-2 lg:block">
          {analyticsLinks.map(section => {
            const url = href + (section === 'overview' ? '' : '/' + section);
            const active = path === url || (section === 'content' && /\/(publications|advertisers)$/.test(path));
            return <Button key={section} asChild variant={active ? 'secondary' : 'ghost'} size="sm"
              className={cn(itemClass, 'w-full justify-start')}>
              <Link href={url} aria-current={path === url ? 'page' : undefined}>{analyticsSections[section]}</Link>
            </Button>;
          })}
        </div>}
        {!collapsed && current && href.endsWith('/settings') && <div className="ml-5 hidden border-l border-slate-200 pl-2 lg:block">
          {settingsLinks.map(([url, title]) => <Button key={url} asChild variant={path === url ? 'secondary' : 'ghost'} size="sm"
            className={cn(itemClass, 'w-full justify-start')}>
            <Link href={url} aria-current={path === url ? 'page' : undefined}>{title}</Link>
          </Button>)}
        </div>}
      </div>;
    })}
  </nav>;
}

export function AnalyticsNavigation() {
  const path = usePathname();
  const { sidebar } = useWorkspacePreferences();
  return <nav aria-label="Analytics Reports" className={cn('mb-4 flex flex-wrap gap-1', sidebar === 'expanded' && 'lg:hidden')}>
    {analyticsLinks.map(section => {
      const href = '/dashboard/analytics' + (section === 'overview' ? '' : '/' + section);
      return <Button key={section} asChild variant={path === href ? 'secondary' : 'ghost'} size="sm" className={itemClass}>
        <Link href={href} aria-current={path === href ? 'page' : undefined}>{analyticsSections[section]}</Link>
      </Button>;
    })}
  </nav>;
}

const settingsLinks = [['/dashboard/settings', 'General'], ['/dashboard/settings/integrations', 'Integrations']] as const;

export function SettingsNavigation() {
  const path = usePathname();
  const { sidebar } = useWorkspacePreferences();
  return <nav aria-label="Settings Sections" className={cn('mb-4 flex flex-wrap gap-1', sidebar === 'expanded' && 'lg:hidden')}>
    {settingsLinks.map(([href, label]) => <Button key={href} asChild variant={path === href ? 'secondary' : 'ghost'} size="sm" className={itemClass}>
      <Link href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>
    </Button>)}
  </nav>;
}
