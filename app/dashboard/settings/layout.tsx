import { SettingsNavigation } from '@/components/dashboard/navigation';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <><SettingsNavigation />{children}</>;
}
