import { redirect } from 'next/navigation';
import { signedIn } from '@/lib/auth';
import { listBooks } from '@/lib/books';
import { analyticsOptions } from '@/lib/analytics/config';
import { ExecutiveOverview } from '@/components/dashboard/executive';

export const dynamic = 'force-dynamic';
export default async function DashboardPage() {
  if (!await signedIn()) redirect('/login');
  const [books, options] = await Promise.all([listBooks(), analyticsOptions()]);
  const recent = [...books].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
    .map(({ id, title, createdAt }) => ({ id, title, createdAt }));
  return <ExecutiveOverview options={options} count={books.length} recent={recent} />;
}
