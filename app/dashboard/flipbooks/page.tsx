import { redirect } from 'next/navigation';
import Library from '@/components/flipbooks/library';
import { signedIn } from '@/lib/auth';
import { listBooks } from '@/lib/books';

export default async function FlipbooksPage({ searchParams }: { searchParams: Promise<{ upload?: string }> }) {
  if (!await signedIn()) redirect('/login');
  const [books, query] = await Promise.all([listBooks(), searchParams]);
  return <Library books={books} initialUpload={query.upload === '1'} />;
}
