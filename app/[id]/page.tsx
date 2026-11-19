import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { cache } from 'react';
import { getBook, validPublicId } from '@/lib/books';
import Reader from '../flipbook/[id]/reader';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string }> };
const getViewerBook = cache(async (id: string) => {
  if (!validPublicId(id)) notFound();
  const book = await getBook(id);
  if (!book) notFound();
  return book;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = await getViewerBook((await params).id);
  return { title: book.title, robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const book = await getViewerBook((await params).id);
  return <Reader book={book} />;
}
