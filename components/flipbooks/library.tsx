"use client";

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Code2, ExternalLink, GripVertical, MoreHorizontal, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty';
import { Textarea } from '@/components/ui/textarea';
import { toast, Toaster } from '@/components/ui/toast';
import type { Book } from '@/lib/books';
import { BookCover } from './book-cover';
import { useWorkspacePreferences } from '@/components/settings/preferences';
import { formatWorkspaceDate } from '@/lib/settings/model';
import { WorkspacePageHeader } from '@/components/dashboard/page-header';
import { cn } from '@/lib/utils';

type Mode = 'upload' | 'rename' | 'embed' | 'replace' | 'delete' | null;
const PAGE_SIZE = 10;

function Modal({ title, busy, close, children }: { title: string; busy: boolean; close: () => void; children: React.ReactNode }) {
  const { theme } = useWorkspacePreferences();
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent data-theme={theme} showCloseButton={!busy} aria-describedby={undefined}
      className="workspace-surface admin-font max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 sm:p-6"
      onPointerDownOutside={event => event.preventDefault()}
      onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
      <DialogHeader className="pr-8 text-left"><DialogTitle>{title}</DialogTitle></DialogHeader>
      {children}
    </DialogContent>
  </Dialog>;
}
function formatFileSize(bytes?: number) {
  if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function escaped(value: string) { return value.replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]!)); }

function uploadChunk(id: string, offset: number, chunk: Blob, onProgress: (loaded: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', `/api/uploads/${id}`);
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.setRequestHeader('X-Upload-Offset', String(offset));
    request.upload.onprogress = event => onProgress(Math.min(event.loaded, chunk.size));
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) { resolve(); return; }
      let message = 'Upload failed.';
      try { message = JSON.parse(request.responseText).error || message; } catch { /* Keep the fallback message. */ }
      reject(new Error(message));
    };
    request.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    request.onabort = () => reject(new Error('Upload was interrupted.'));
    request.send(chunk);
  });
}

function UploadProgress({ progress, processing }: { progress: number; processing: boolean }) {
  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-4 text-sm font-medium"><span id="upload-progress-label">{processing ? 'Processing PDF…' : 'Uploading PDF'}</span><span aria-hidden="true">{progress}%</span></div>
    <Progress aria-labelledby="upload-progress-label" value={progress} />
  </div>;
}

export default function Library({ books: initialBooks, initialUpload = false }: { books: Book[]; initialUpload?: boolean }) {
  const regional = useWorkspacePreferences();
  const [books, setBooks] = useState(initialBooks);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [mode, setMode] = useState<Mode>(initialUpload ? 'upload' : null);
  const [selected, setSelected] = useState<Book | null>(null);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [orderSaving, setOrderSaving] = useState(false);
  const [orderMessage, setOrderMessage] = useState('');
  const [orderError, setOrderError] = useState('');
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const draggedId = useRef<string | null>(null);
  const dragPreview = useRef<{ element: HTMLTableElement; x: number; y: number } | null>(null);
  useEffect(() => () => { dragPreview.current?.element.remove(); }, []);
  const filtered = books.filter(book => book.title.toLowerCase().includes(query.trim().toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleBooks = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const readerUrl = selected ? `${origin}/${selected.id}` : '';
  const embedCode = selected ? `<iframe src="${readerUrl}" title="${escaped(selected.title)}" width="100%" height="700" style="border:0;" allow="fullscreen" allowfullscreen loading="lazy"></iframe>` : '';
  async function moveBook(id: string, target: number) {
    if (orderSaving || query.trim()) return;
    const from = books.findIndex(book => book.id === id);
    if (from < 0 || target < 0 || target >= books.length || from === target) return;
    const before = books;
    const ordered = [...books];
    const [item] = ordered.splice(from, 1);
    ordered.splice(target, 0, item);
    setBooks(ordered); setOrderSaving(true); setOrderError(''); setOrderMessage('Saving order…');
    try {
      const response = await fetch('/api/books/order', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ordered.map(book => book.id) }) });
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'Could not save the order.'); }
      setOrderMessage(`${item.title} moved to position ${target + 1} of ${ordered.length}.`);
    } catch (error) {
      setBooks(before);
      const message = error instanceof Error ? error.message : 'Could not save the order.';
      setOrderError(message); setOrderMessage(message);
    } finally { setOrderSaving(false); }
  }
  function startDragging(event: React.DragEvent<HTMLButtonElement>, id: string) {
    draggedId.current = id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
    const row = event.currentTarget.closest('tr');
    if (row) {
      // Keep a real, opaque row above the list while the native drag is active.
      const bounds = row.getBoundingClientRect();
      const preview = document.createElement('table');
      preview.className = 'workspace-surface text-left text-sm';
      preview.dataset.theme = regional.theme;
      const copy = row.cloneNode(true) as HTMLTableRowElement;
      Array.from(copy.cells).forEach((cell, index) => {
        cell.style.width = `${row.cells[index].getBoundingClientRect().width}px`;
      });
      const originalCanvas = row.querySelector('canvas');
      const copiedCanvas = copy.querySelector('canvas');
      if (originalCanvas && copiedCanvas) copiedCanvas.getContext('2d')?.drawImage(originalCanvas, 0, 0);
      preview.append(document.createElement('tbody'));
      preview.tBodies[0].append(copy);
      preview.setAttribute('aria-hidden', 'true');
      preview.inert = true;
      Object.assign(preview.style, { position: 'fixed', top: `${bounds.top}px`, left: `${bounds.left}px`, width: `${bounds.width}px`, tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: '0', background: 'var(--workspace-paper)', boxShadow: '0 16px 36px rgba(15,23,42,.24), 0 3px 8px rgba(15,23,42,.12)', border: '1px solid var(--workspace-border)', borderRadius: '10px', transform: 'scale(1.01)', zIndex: '9999', pointerEvents: 'none' });
      document.body.append(preview);
      dragPreview.current = { element: preview, x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      // The browser's translucent drag image would otherwise duplicate the row.
      const transparent = document.createElement('canvas');
      transparent.width = transparent.height = 1;
      event.dataTransfer.setDragImage(transparent, 0, 0);
    }
    setDragging(id);
  }
  function moveDragPreview(event: React.DragEvent) {
    if (!dragPreview.current || (!event.clientX && !event.clientY)) return;
    dragPreview.current.element.style.left = `${event.clientX - dragPreview.current.x}px`;
    dragPreview.current.element.style.top = `${event.clientY - dragPreview.current.y}px`;
  }
  function endDragging() { dragPreview.current?.element.remove(); dragPreview.current = null; draggedId.current = null; setDragging(null); setDropTarget(null); }
  function openUpload() { setTitle(''); setFile(null); setError(''); setFeedback(''); setMode('upload'); }
  function openBook(nextMode: 'rename' | 'embed' | 'replace' | 'delete', book: Book) { setSelected(book); setTitle(book.title); setFile(null); setError(''); setFeedback(''); setMode(nextMode); }
  function close() { if (!busy) { setMode(null); setError(''); setFeedback(''); } }
  async function copy(text: string, message: string) {
    try { await navigator.clipboard.writeText(text); setFeedback(message); }
    catch { setFeedback('Could not copy automatically. Select the code and copy it manually.'); }
  }
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!file) return;
    if (file.size > 300 * 1024 * 1024) { setError('PDF must be 300 MB or smaller.'); return; }
    setBusy(true); setError(''); setUploadProgress(0); setProcessing(false);
    let uploadId: string | undefined;
    try {
      const start = await fetch('/api/uploads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mode === 'replace' && selected ? { replaceId: selected.id, size: file.size, filename: file.name } : { title, size: file.size, filename: file.name }) });
      const started = await start.json();
      if (!start.ok) throw new Error(started.error || 'Upload failed.');
      if (typeof started.id !== 'string') throw new Error('Upload could not be started.');
      const activeUploadId: string = started.id;
      uploadId = activeUploadId;
      const chunkSize = 8 * 1024 * 1024;
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        const chunk = file.slice(offset, offset + chunkSize);
        await uploadChunk(activeUploadId, offset, chunk, loaded => setUploadProgress(Math.min(99, Math.floor((offset + loaded) / file.size * 100))));
        setUploadProgress(Math.min(99, Math.floor((offset + chunk.size) / file.size * 100)));
      }
      setUploadProgress(100); setProcessing(true);
      const response = await fetch(`/api/uploads/${uploadId}`, { method: 'POST' });
      const result = await response.json();
      if (!response.ok) { setError(result.error || 'Upload failed.'); return; }
      uploadId = undefined;
      setBooks(current => mode === 'replace' ? current.map(book => book.id === result.book.id ? result.book : book) : [result.book, ...current]); if (mode !== 'replace') setPage(1); setMode(null); setFile(null); toast.add({ title: mode === 'replace' ? 'PDF replaced successfully.' : 'Flipbook added successfully.' });
    } catch (error) { setError(error instanceof Error ? error.message : 'Upload failed. Check your connection and try again.'); }
    finally { if (uploadId) await fetch(`/api/uploads/${uploadId}`, { method: 'DELETE' }).catch(() => {}); setBusy(false); setProcessing(false); }
  }
  async function remove() {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/books/${selected.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) { setError(result.error || 'Could not delete the flipbook.'); return; }
      setBooks(current => current.filter(book => book.id !== selected.id)); setMode(null); toast.add({ title: 'Flipbook deleted.' });
    } catch { setError('Could not delete the flipbook. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  async function rename(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/books/${selected.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || 'Could not save the title.'); return; }
      setBooks(current => current.map(book => book.id === selected.id ? { ...book, ...result.book } : book)); setMode(null); toast.add({ title: 'Title updated successfully.' });
    } catch { setError('Could not save the title. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  const replacing = mode === 'replace';
  return <div className="min-w-0 space-y-5">
    <Toaster />
    <WorkspacePageHeader title="Flipbooks" actions={
      <Button type="button" onClick={openUpload} disabled={orderSaving}><Plus aria-hidden="true" />Upload Flipbook</Button>
    } />
    {books.length > 0 && <Input
      aria-label="Search Flipbooks" placeholder="Search Flipbooks" className="sm:max-w-xs" value={query}
      onChange={event => { setQuery(event.target.value); setPage(1); }}
    />}
    <p role="status" className="sr-only">{orderMessage}</p>
    {orderError && <Alert variant="destructive"><AlertDescription>{orderError}</AlertDescription></Alert>}
    {filtered.length ? <Card className="min-w-0 py-0 sm:py-0"
      onDragOver={event => {
        if (!draggedId.current || orderSaving || query.trim()) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        moveDragPreview(event);
      }}
      onDrop={event => { if (draggedId.current) { event.preventDefault(); endDragging(); } }}
    >
      <Table className="text-left">
        <TableHeader className="sr-only sm:not-sr-only">
          <TableRow>
            <TableHead scope="col" className="pl-4">Title</TableHead>
            <TableHead scope="col" className="hidden sm:table-cell">File Size</TableHead>
            <TableHead scope="col" className="hidden sm:table-cell">Pages</TableHead>
            <TableHead scope="col" className="hidden sm:table-cell">Added</TableHead>
            <TableHead scope="col" className="pr-4 text-right"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visibleBooks.map((book, index) => {
            const position = (currentPage - 1) * PAGE_SIZE + index;
            const moving = dragging === book.id;
            const dropped = dropTarget === book.id && dragging;
            const reorderDisabled = orderSaving || !!query.trim();
            const date = formatWorkspaceDate(book.createdAt, regional);
            return <TableRow key={book.id}
              className={cn('transition-opacity', moving && 'bg-muted opacity-50', dropped && 'bg-muted')}
              style={dropped ? { boxShadow: books.findIndex(item => item.id === dragging) < position ? 'inset 0 -3px #64748b' : 'inset 0 3px #64748b' } : undefined}
              onDragOver={event => {
                if (!draggedId.current || reorderDisabled) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                moveDragPreview(event);
                setDropTarget(draggedId.current === book.id ? null : book.id);
              }}
              onDrop={event => {
                event.preventDefault();
                event.stopPropagation();
                const id = draggedId.current;
                endDragging();
                if (id) void moveBook(id, position);
              }}>
              <TableCell className="w-full min-w-0 whitespace-normal px-3 py-3 sm:pl-4">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                  {books.length > 1 && <Button type="button" variant="ghost" size="icon-sm"
                    draggable={!reorderDisabled} disabled={reorderDisabled}
                    onDragStart={event => startDragging(event, book.id)} onDragEnd={endDragging}
                    aria-label={'Drag to Reorder ' + book.title} title="Drag to Reorder"
                    className="hidden cursor-grab text-muted-foreground sm:inline-flex"><GripVertical aria-hidden="true" /></Button>}
                  <BookCover id={book.id} version={book.pdfVersion || book.r2File || book.pdfFile} />
                  <div className="min-w-0 space-y-1">
                    <a href={'/' + book.id} target="_blank" rel="noopener noreferrer" className="block break-words font-medium hover:underline">{book.title}</a>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground sm:hidden">
                      {book.pages > 0 && <span>{book.pages} {book.pages === 1 ? 'page' : 'pages'}</span>}
                      {book.fileSize && <span>{formatFileSize(book.fileSize)}</span>}
                      <time dateTime={book.createdAt}>{date}</time>
                    </div>
                  </div>
                </div>
              </TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">{formatFileSize(book.fileSize)}</TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">{book.pages}</TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell"><time dateTime={book.createdAt}>{date}</time></TableCell>
              <TableCell className="py-3 pr-3 text-right sm:pr-4">
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" disabled={orderSaving} aria-label={'Actions for ' + book.title}>
                    <MoreHorizontal aria-hidden="true" />
                  </Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" data-theme={regional.theme} className="workspace-surface min-w-40">
                    <DropdownMenuItem asChild><a href={'/' + book.id} target="_blank" rel="noreferrer"><ExternalLink />View Flipbook</a></DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => openBook('rename', book)}><Pencil />Edit Title</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => openBook('embed', book)}><Code2 />Embed Flipbook</DropdownMenuItem>
                    <DropdownMenuItem asChild><Link href={'/dashboard/analytics/publications?book=' + book.id}>View Analytics</Link></DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => openBook('replace', book)}><RefreshCw />Replace PDF</DropdownMenuItem>
                    {books.length > 1 && !query.trim() && <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem disabled={position === 0} onSelect={() => void moveBook(book.id, position - 1)}><ArrowUp />Move Up</DropdownMenuItem>
                      <DropdownMenuItem disabled={position === books.length - 1} onSelect={() => void moveBook(book.id, position + 1)}><ArrowDown />Move Down</DropdownMenuItem>
                    </>}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => openBook('delete', book)}><Trash2 />Delete Flipbook</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>;
          })}
        </TableBody>
      </Table>
    </Card> : <Empty className="border bg-card"><EmptyHeader><EmptyDescription>{books.length ? 'No matching flipbooks.' : 'No flipbooks yet.'}</EmptyDescription></EmptyHeader></Empty>}
    {filtered.length > PAGE_SIZE && <nav aria-label="Flipbook Pages" className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <span role="status">{(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="outline" size="sm" disabled={currentPage === 1 || orderSaving} onClick={() => setPage(currentPage - 1)}>Previous</Button>
        <div className="w-28">
          <NativeSelect size="sm" aria-label="Flipbook Page" disabled={orderSaving} value={currentPage} onChange={event => setPage(Number(event.target.value))}>
            {Array.from({ length: pageCount }, (_, index) => index + 1).map(number =>
              <NativeSelectOption key={number} value={number}>{number} of {pageCount}</NativeSelectOption>
            )}
          </NativeSelect>
        </div>
        <Button variant="outline" size="sm" disabled={currentPage === pageCount || orderSaving} onClick={() => setPage(currentPage + 1)}>Next</Button>
      </div>
    </nav>}
    {(mode === 'upload' || (replacing && selected)) && <Modal title={replacing ? 'Replace PDF' : 'Upload Flipbook'} close={close} busy={busy}>
      <form onSubmit={upload} className="space-y-4">
        {!replacing && <Label className="grid gap-1.5">Publication Title
          <Input value={title} onChange={event => setTitle(event.target.value)} maxLength={160} required disabled={busy} />
        </Label>}
        <Label className="grid gap-1.5">PDF File
          <Input type="file" accept="application/pdf,.pdf" required disabled={busy} onChange={event => {
            const chosen = event.target.files?.[0] || null;
            setFile(chosen);
            if (!replacing && chosen && !title) setTitle(chosen.name.replace(/\.pdf$/i, ''));
          }} />
        </Label>
        {busy && <UploadProgress progress={uploadProgress} processing={processing} />}
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? (processing ? 'Processing…' : 'Uploading…') : replacing ? 'Replace PDF' : 'Upload Flipbook'}</Button>
        </DialogFooter>
      </form>
    </Modal>}
    {mode === 'delete' && selected && <Modal title="Delete Flipbook" close={close} busy={busy}>
      <p className="text-sm text-muted-foreground">Delete <strong>{selected.title}</strong> and its PDF? This cannot be undone.</p>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete Flipbook'}</Button>
      </DialogFooter>
    </Modal>}
    {mode === 'rename' && <Modal title="Edit Title" close={close} busy={busy}>
      <form onSubmit={rename} className="space-y-4">
        <Label className="grid gap-1.5">Publication Title
          <Input value={title} onChange={event => setTitle(event.target.value)} required maxLength={160} disabled={busy} />
        </Label>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Changes'}</Button>
        </DialogFooter>
      </form>
    </Modal>}
    {mode === 'embed' && selected && <Modal title="Embed Flipbook" close={close} busy={false}>
      <Label className="grid gap-1.5">Embed Code
        <Textarea readOnly value={embedCode} onFocus={event => event.currentTarget.select()} rows={5} className="resize-y font-mono text-xs" />
      </Label>
      <p className="text-sm text-muted-foreground">Anyone with the link can view the flipbook and its PDF.</p>
      {feedback && <p role="status" className="text-sm text-muted-foreground">{feedback}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => copy(readerUrl, 'Link copied.')}>Copy Link</Button>
        <Button type="button" onClick={() => copy(embedCode, 'Embed code copied.')}>Copy Embed Code</Button>
      </DialogFooter>
    </Modal>}
  </div>;
}
