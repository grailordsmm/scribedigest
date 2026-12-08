'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Promotion } from '@/lib/analytics/promotions';
import { Button } from '@/components/ui/button';

const consentKey = 'scribe-reader-analytics';
type Consent = 'allow' | 'decline' | null;
type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
const browser = () => window as AnalyticsWindow;
const campaignFields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term'];

function pageLocation() {
  const current = new URL(window.location.href);
  const location = new URL(current.pathname, current.origin);
  for (const key of campaignFields) {
    const value = current.searchParams.get(key);
    if (value && value.length <= 100) location.searchParams.set(key, value);
  }
  return location.href;
}

function startTag(id: string) {
  if (document.querySelector('script[data-scribe-gtm], script[src^="https://www.googletagmanager.com/gtm.js"]')) return;
  const target = browser();
  target.dataLayer ??= [];
  target.gtag ??= function () { target.dataLayer?.push(arguments); };
  target.gtag('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  });
  target.gtag('consent', 'update', { analytics_storage: 'granted' });
  target.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const script = document.createElement('script');
  script.async = true;
  script.dataset.scribeGtm = id;
  script.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(id);
  document.head.appendChild(script);
}

function promotionFields(promotion: Promotion, bookId: string) {
  const slot = promotion.page ? 'page-' + promotion.page : 'reader';
  return {
    promotion_id: promotion.id, promotion_name: promotion.advertiser, creative_slot: slot,
    items: [{ item_id: bookId, item_brand: promotion.advertiser, promotion_id: promotion.id,
      promotion_name: promotion.advertiser, creative_slot: slot, quantity: 1 }],
  };
}

export function PublicTracking({ id, bookId, title, initialConsent, promotions = [] }: {
  id?: string; bookId?: string; title?: string; initialConsent?: 'allow' | 'decline'; promotions?: Promotion[];
}) {
  const [consent, setConsent] = useState<Consent>(null);
  const [showChoices, setShowChoices] = useState(false);
  const [page, setPage] = useState(1);
  const opened = useRef(false);
  const enabled = useRef(false);
  const seen = useRef(new Set<string>());
  const promotionsRegion = useRef<HTMLElement>(null);
  const displayed = useMemo(() => promotions.filter(promotion => !promotion.page || promotion.page === page), [promotions, page]);
  const active = Boolean(id && consent === 'allow');

  const send = useCallback((name: string, fields: Record<string, unknown> = {}) => {
    if (!id || !enabled.current) return;
    const layer = browser().dataLayer;
    if (fields.ecommerce) layer?.push({ ecommerce: null });
    layer?.push({ ...fields, event: name, flipbook_id: bookId, page_title: title, page_location: pageLocation() });
  }, [bookId, id, title]);

  useEffect(() => {
    if (id) {
      let saved: string | null = initialConsent ?? null;
      try { saved ??= window.localStorage.getItem(consentKey); } catch { /* Embedded readers can block storage. */ }
      if (saved === 'allow' || saved === 'decline') setConsent(saved);
      else setShowChoices(true);
    }
    const root = document.querySelector('.sfb');
    if (!root) return;
    const turn = (event: Event) => {
      const current = (event as CustomEvent<{ page: number }>).detail.page;
      setPage(current);
      send('flipbook_page_turn', { flipbook_page: String(current) });
    };
    const action = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest('[download], [data-share], [data-action="copy-share"], [data-action="share-instagram"]');
      if (!target) return;
      if (target.hasAttribute('download')) send('flipbook_download');
      else send('flipbook_share', { method: target.getAttribute('data-share') ?? target.getAttribute('data-action') });
    };
    root.addEventListener('scribe-page-turn', turn);
    root.addEventListener('click', action);
    return () => { root.removeEventListener('scribe-page-turn', turn); root.removeEventListener('click', action); };
  }, [id, initialConsent, send]);

  useEffect(() => {
    if (!id || !active) return;
    startTag(id);
    enabled.current = true;
    if (bookId && !opened.current) {
      opened.current = true;
      send('flipbook_open');
    }
    return () => {
      enabled.current = false;
    };
  }, [active, bookId, id, send]);

  const impression = useCallback((promotion: Promotion) => {
    if (!bookId || !enabled.current || seen.current.has(promotion.id)) return;
    seen.current.add(promotion.id);
    send('view_promotion', { ecommerce: promotionFields(promotion, bookId) });
  }, [bookId, send]);

  useEffect(() => {
    const links = promotionsRegion.current?.querySelectorAll<HTMLElement>('[data-promotion]');
    if (!active || !links?.length) return;
    const observer = new IntersectionObserver(entries => {
      if (document.visibilityState !== 'visible') return;
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) continue;
        const promotion = displayed.find(item => item.id === (entry.target as HTMLElement).dataset.promotion);
        if (promotion) impression(promotion);
      }
    }, { threshold: 0.5 });
    const observeVisible = () => {
      observer.disconnect();
      if (document.visibilityState === 'visible') links.forEach(link => observer.observe(link));
    };
    observeVisible();
    document.addEventListener('visibilitychange', observeVisible);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', observeVisible);
    };
  }, [active, displayed, impression]);

  function choose(value: 'allow' | 'decline') {
    const reload = value === 'decline' && enabled.current;
    if (reload) enabled.current = false;
    try { window.localStorage.setItem(consentKey, value); } catch { /* Keep the choice for this page. */ }
    document.cookie = 'scribe_reader_analytics=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
    if (reload) {
      browser().gtag?.('consent', 'update', { analytics_storage: 'denied' });
      window.location.reload();
    }
    setConsent(value);
    setShowChoices(false);
  }

  return <>
    {id && initialConsent === 'allow' && <noscript><iframe title="Google Tag Manager" hidden
      src={'https://www.googletagmanager.com/ns.html?id=' + encodeURIComponent(id)} /></noscript>}
    <div className="pointer-events-none fixed right-3 bottom-16 z-30 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 font-sans text-sm">
    {displayed.length > 0 && <aside ref={promotionsRegion} aria-label="Sponsored links" className="pointer-events-auto max-h-[30vh] max-w-64 space-y-1 overflow-auto rounded-lg border border-slate-200 bg-white p-2 text-slate-900 shadow-sm">
      <p className="text-xs text-slate-500">Sponsored</p>
      {displayed.map(promotion => <a key={promotion.id} data-promotion={promotion.id} href={promotion.url} target="_blank" rel="sponsored noopener noreferrer"
        className="block break-words text-blue-800 underline underline-offset-2" onClick={() => {
          impression(promotion);
          if (bookId) send('select_promotion', { ecommerce: promotionFields(promotion, bookId) });
        }}>{promotion.label}</a>)}
    </aside>}
    {id && <div className="pointer-events-auto max-w-xs rounded-lg border border-slate-200 bg-white p-2 text-slate-900 shadow-sm">
      {showChoices ? <div className="space-y-2">
        <p>Allow analytics to measure how this page is used?</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => choose('allow')}>Allow Analytics</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => choose('decline')}>Decline</Button>
        </div>
      </div> : <Button type="button" size="xs" variant="ghost" onClick={() => setShowChoices(true)}>Analytics Preferences</Button>}
    </div>}
  </div></>;
}
