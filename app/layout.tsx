import './globals.css';
import { getSettings } from '@/lib/settings/store';

export async function generateMetadata() {
  const { site } = await getSettings();
  return { title: site.applicationName, description: 'Your publication library' };
}
export default function Layout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
