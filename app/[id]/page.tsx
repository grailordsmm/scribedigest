import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { cache } from 'react';
import { getBook, validPublicId } from '@/lib/books';
import { promotionsFor } from '@/lib/analytics/promotions';
import { PublicTracking } from '@/components/analytics/public-tracking';
import { getSettings } from '@/lib/settings/store';
import { publicTag } from '@/lib/settings/public-tag';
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
  const [book, settings] = await Promise.all([getViewerBook((await params).id), getSettings()]);
  const tracking = await publicTag(settings);
  const promotions = promotionsFor(book.id, book.pages);
  return <>
    <Reader book={book} />
    {(tracking.id || promotions.length > 0) && <PublicTracking key={book.id} {...tracking} title={book.title} bookId={book.id} promotions={promotions} />}
  </>;
}
