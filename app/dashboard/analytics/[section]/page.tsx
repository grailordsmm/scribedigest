import { notFound, redirect } from 'next/navigation';
import { ReportPanel } from '@/components/analytics/panel';
import { isSection } from '@/lib/analytics/model';
import { localDataEnabled, localPublications } from '@/lib/analytics/local-data';
import { signedIn } from '@/lib/auth';
import { listBooks } from '@/lib/books';

export default async function AnalyticsPage({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ book?: string }>;
}) {
  const { section } = await params;
  if (!isSection(section) || section === 'overview') notFound();
  if (section !== 'publications') return <ReportPanel section={section} />;
  if (!await signedIn()) redirect('/login');
  const [books, query] = await Promise.all([listBooks(), searchParams]);
  const publications = books.map(({ id, title }) => ({ id, title }));
  if (localDataEnabled()) {
    const existing = new Set(publications.map(book => book.id));
    publications.push(...localPublications.filter(book => !existing.has(book.id)));
  }
  return <ReportPanel key={query.book || ''} section={section} publications={publications} initialBook={publications.some(book => book.id === query.book) ? query.book : undefined} />;
}
