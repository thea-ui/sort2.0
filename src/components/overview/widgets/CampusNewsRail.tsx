import React, { useEffect, useRef, useState } from 'react';
import { Newspaper, Pause, Play } from 'lucide-react';
import { apiService } from '../../../services/api';
import { formatShortDate } from '../../../utils/dateFormat';
import { WidgetHeader, WidgetShell } from '../ui/WidgetShell';

interface CampusNewsItem {
  id: string;
  title: string;
  body: string;
  tag: string;
  isPublished: boolean;
  createdAt: string;
}

interface CampusNewsRailProps {
  className?: string;
}

const AUTO_ADVANCE_MS = 5000;

/**
 * Student-facing news carousel. Fixed-width flex cards avoid the old
 * grid min-content collision, and the rail auto-advances only while it is
 * actually scrollable. Hover, focus, touch, reduced-motion, and the explicit
 * pause control all stop the timer.
 */
export const CampusNewsRail: React.FC<CampusNewsRailProps> = ({ className = '' }) => {
  const [news, setNews] = useState<CampusNewsItem[]>([]);
  const [autoPlay, setAutoPlay] = useState(
    () =>
      typeof window === 'undefined' ||
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const [interacting, setInteracting] = useState(false);
  const [canScroll, setCanScroll] = useState(false);
  const railRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiService
      .getCampusNews()
      .then((data) => {
        if (cancelled || !Array.isArray(data)) return;
        setNews(data.filter((item: CampusNewsItem) => item.isPublished));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    const update = () => setCanScroll(rail.scrollWidth > rail.clientWidth + 4);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [news.length]);

  useEffect(() => {
    if (!autoPlay || interacting || !canScroll || news.length < 2) return;

    const timer = window.setInterval(() => {
      const rail = railRef.current;
      if (!rail) return;
      if (rail.scrollWidth <= rail.clientWidth + 4) return;

      const cards = rail.querySelectorAll<HTMLElement>('article');
      if (cards.length < 2) return;

      const step = cards[1].offsetLeft - cards[0].offsetLeft;
      if (step <= 0) return;

      const atEnd =
        rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - Math.max(8, step / 2);
      rail.scrollTo({
        left: atEnd ? 0 : rail.scrollLeft + step,
        behavior: atEnd ? 'auto' : 'smooth',
      });
    }, AUTO_ADVANCE_MS);

    return () => window.clearInterval(timer);
  }, [autoPlay, interacting, canScroll, news.length]);

  if (news.length === 0) return null;

  return (
    <WidgetShell className={className} ariaLabel="Campus news">
      <WidgetHeader
        title="Campus news"
        icon={Newspaper}
        action={
          news.length > 1 && canScroll ? (
            <button
              type="button"
              onClick={() => setAutoPlay((value) => !value)}
              aria-label={autoPlay ? 'Pause campus news carousel' : 'Play campus news carousel'}
              className="-my-2 -mr-2 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-strong)]/55 transition-colors hover:bg-[var(--primary)]/[0.04] hover:text-[var(--text-strong)]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40"
            >
              {autoPlay ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
            </button>
          ) : undefined
        }
      />

      <div className="px-4">
        <div
          ref={railRef}
          role="group"
          aria-roledescription="carousel"
          aria-label="Campus announcements"
          tabIndex={0}
          onPointerEnter={() => setInteracting(true)}
          onPointerLeave={() => setInteracting(false)}
          onFocusCapture={() => setInteracting(true)}
          onBlurCapture={() => setInteracting(false)}
          onTouchStart={() => setInteracting(true)}
          onTouchEnd={() => setInteracting(false)}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-4 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]/40"
        >
          {news.map((item) => (
            <article
              key={item.id}
              className="w-[78vw] max-w-[300px] min-w-0 flex-none snap-start break-words rounded-xl border border-[var(--primary)]/10 bg-[var(--background)]/40 p-3.5"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex max-w-[70%] items-center truncate rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[var(--accent-darker)]">
                  {item.tag || 'News'}
                </span>
                <time
                  dateTime={item.createdAt}
                  className="ml-auto shrink-0 font-mono text-[9px] font-medium tabular-nums text-[var(--text-strong)]/45"
                >
                  {formatShortDate(item.createdAt)}
                </time>
              </div>

              <h4 className="mt-2 line-clamp-2 text-[12px] font-bold leading-snug text-[var(--text-strong)]">
                {item.title}
              </h4>
              <p className="mt-1 line-clamp-2 text-[10.5px] font-medium leading-relaxed text-[var(--text-strong)]/55">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </div>
    </WidgetShell>
  );
};
