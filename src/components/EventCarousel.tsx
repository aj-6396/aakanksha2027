import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'motion/react';
import { Calendar, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { CarouselEventItem, CoverflowTransform, EventCard } from './EventCard';

export type CarouselViewportMode = 'mobile' | 'tablet' | 'desktop';

export function getViewportLayout(width: number): {
  mode: CarouselViewportMode;
  cardWidthPx: number;
  gapPx: number;
} {
  if (width < 640) {
    const cardWidthPx = Math.round(Math.min(Math.max(width * 0.72, 210), 290));
    return { mode: 'mobile', cardWidthPx, gapPx: 18 };
  }
  if (width < 1024) {
    return { mode: 'tablet', cardWidthPx: 260, gapPx: 24 };
  }
  return { mode: 'desktop', cardWidthPx: 280, gapPx: 28 };
}

/**
 * Pure coverflow transform solver mapping card offset from active index into
 * 3D rotateY, horizontal position, scale, and opacity without touching layout flow.
 */
export function computeCoverflowTransform(params: {
  offset: number;
  mode: CarouselViewportMode;
  cardWidthPx: number;
  gapPx: number;
  reducedMotion: boolean;
}): CoverflowTransform {
  const { offset, mode, cardWidthPx, gapPx, reducedMotion } = params;
  const abs = Math.abs(offset);
  const sign = offset < 0 ? -1 : 1;

  if (reducedMotion) {
    const step = cardWidthPx + gapPx;
    const maxVisible = mode === 'mobile' ? 1 : mode === 'tablet' ? 1 : 2;
    return {
      x: offset * step,
      scale: 1,
      rotateY: 0,
      opacity: abs === 0 ? 1 : abs <= maxVisible ? 0.72 : 0,
      zIndex: Math.max(1, 20 - abs),
      visible: abs <= maxVisible,
    };
  }

  if (mode === 'mobile') {
    const step = cardWidthPx + gapPx;
    return {
      x: offset * step,
      scale: abs === 0 ? 1 : 0.9,
      rotateY: 0,
      opacity: abs === 0 ? 1 : abs === 1 ? 0.72 : 0,
      zIndex: Math.max(1, 20 - abs),
      visible: abs <= 1,
    };
  }

  if (mode === 'tablet') {
    const step = cardWidthPx * 0.84 + gapPx;
    return {
      x: offset === 0 ? 0 : sign * step * abs,
      scale: abs === 0 ? 1 : 0.84,
      rotateY: offset === 0 ? 0 : -sign * 62,
      opacity: abs === 0 ? 1 : abs === 1 ? 0.88 : 0,
      zIndex: Math.max(1, 20 - abs),
      visible: abs <= 1,
    };
  }

  // Desktop: center card faces flat; side cards angle inward (62-68deg) partly edge-on
  if (offset === 0) {
    return {
      x: 0,
      scale: 1,
      rotateY: 0,
      opacity: 1,
      zIndex: 30,
      visible: true,
    };
  }

  const firstStep = cardWidthPx * 0.86 + gapPx;
  const outerStep = cardWidthPx * 0.48 + gapPx * 0.6;
  const x = sign * (firstStep + Math.max(0, abs - 1) * outerStep);

  return {
    x,
    scale: abs === 1 ? 0.86 : 0.74,
    rotateY: abs === 1 ? -sign * 62 : -sign * 68,
    opacity: abs === 1 ? 0.9 : abs === 2 ? 0.65 : 0,
    zIndex: Math.max(1, 30 - abs * 8),
    visible: abs <= 2,
  };
}

export interface EventCarouselProps {
  events: CarouselEventItem[];
  loading?: boolean;
  emptyAction?: ReactNode;
  headerControls?: ReactNode;
  renderActiveActions?: (event: CarouselEventItem) => ReactNode;
  resetToken?: string;
}

export function EventCarousel({
  events,
  loading = false,
  emptyAction,
  headerControls,
  renderActiveActions,
  resetToken,
}: EventCarouselProps) {
  const navigate = useNavigate();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const initialActiveIndex = events.length >= 3 ? 1 : 0;
  const [activeIndex, setActiveIndex] = useState(initialActiveIndex);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const didDragRef = useRef(false);
  const wheelLockUntilRef = useRef(0);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    setActiveIndex(events.length >= 3 ? 1 : 0);
  }, [resetToken, events.length]);

  useEffect(() => {
    if (events.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= events.length) {
      setActiveIndex(events.length - 1);
    }
  }, [events.length, activeIndex]);

  const { mode, cardWidthPx, gapPx } = getViewportLayout(viewportWidth);

  const clampIndex = useCallback(
    (next: number) => Math.max(0, Math.min(events.length - 1, next)),
    [events.length]
  );

  const stepBy = useCallback(
    (delta: number) => {
      setActiveIndex((prev) => clampIndex(prev + delta));
    },
    [clampIndex]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBy(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End' && events.length > 0) {
      e.preventDefault();
      setActiveIndex(events.length - 1);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 12) return;
    const now = Date.now();
    if (now < wheelLockUntilRef.current) return;
    wheelLockUntilRef.current = now + 260;
    stepBy(e.deltaX > 0 ? 1 : -1);
  };

  const handlePanEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const swipedFar = Math.abs(info.offset.x) > 36;
    const swipedFast = Math.abs(info.velocity.x) > 260;
    if (swipedFar || swipedFast) {
      didDragRef.current = true;
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 120);
      stepBy(info.offset.x < 0 || info.velocity.x < -260 ? 1 : -1);
    }
  };

  const handleCardSelect = (idx: number, item: CarouselEventItem) => {
    if (didDragRef.current) return;
    if (idx !== activeIndex) {
      setActiveIndex(idx);
      return;
    }
    navigate(item.bookingUrl);
  };

  const activeEvent = events[activeIndex] || null;
  const stageHeightPx = Math.round(cardWidthPx * (7 / 5) + 64);

  return (
    <section
      aria-label="Featured Competitions Coverflow"
      className="w-full bg-gradient-to-b from-[#07070D] via-[#0B0C18] to-[#0A0B14] border-t border-white/10 text-slate-100 py-16 sm:py-24 overflow-x-clip"
      style={{ fontFamily: '"Inter", var(--font-sans)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {headerControls && <div className="mb-10 sm:mb-12">{headerControls}</div>}
      </div>

      {loading && events.length === 0 ? (
        <div
          className="flex items-center justify-center gap-6 px-6 py-8"
          aria-busy="true"
          aria-label="Loading event posters"
        >
          {[-1, 0, 1].map((slot) => (
            <div
              key={slot}
              className={`rounded-[20px] bg-[#15172B] animate-pulse ${
                slot === 0 ? 'w-[280px] aspect-[5/7]' : 'hidden sm:block w-[220px] aspect-[5/7] opacity-60'
              }`}
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="max-w-lg mx-auto px-6 py-16 text-center space-y-4">
          <p className="text-lg font-medium text-white">No events match this category yet</p>
          <p className="text-sm text-slate-400">
            Select another wing or explore the complete festival catalog.
          </p>
          {emptyAction}
        </div>
      ) : (
        <>
          {/* 3D Coverflow Track */}
          <div
            tabIndex={0}
            role="region"
            aria-roledescription="carousel"
            aria-label="Event posters carousel — use arrow keys or swipe to browse"
            onKeyDown={handleKeyDown}
            onWheel={handleWheel}
            className="relative w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
          >
            <motion.div
              onPanEnd={handlePanEnd}
              style={{
                height: `${stageHeightPx}px`,
                perspective: prefersReducedMotion ? 'none' : '1200px',
                touchAction: 'pan-y',
              }}
              className="relative w-full mx-auto cursor-grab active:cursor-grabbing overflow-visible"
            >
              {events.map((ev, idx) => {
                const offset = idx - activeIndex;
                // Only mount nearby window to keep DOM & image decoding ultra light
                if (Math.abs(offset) > 3) return null;
                const transform = computeCoverflowTransform({
                  offset,
                  mode,
                  cardWidthPx,
                  gapPx,
                  reducedMotion: prefersReducedMotion,
                });
                return (
                  <EventCard
                    key={ev.id}
                    event={ev}
                    isActive={idx === activeIndex}
                    transform={transform}
                    reducedMotion={prefersReducedMotion}
                    cardWidthPx={cardWidthPx}
                    onSelect={() => handleCardSelect(idx, ev)}
                  />
                );
              })}
            </motion.div>

            {/* Subtle Desktop/Tablet Arrow Controls */}
            {events.length > 1 && (
              <div className="hidden sm:flex items-center justify-between max-w-5xl mx-auto px-6 pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-40">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => stepBy(-1)}
                  aria-label="Previous event"
                  className="pointer-events-auto w-10 h-10 rounded-full bg-[#121328]/85 hover:bg-[#1C1E3A] text-white border border-white/15 shadow-lg backdrop-blur-md flex items-center justify-center transition-opacity disabled:opacity-25 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={activeIndex === events.length - 1}
                  onClick={() => stepBy(1)}
                  aria-label="Next event"
                  className="pointer-events-auto w-10 h-10 rounded-full bg-[#121328]/85 hover:bg-[#1C1E3A] text-white border border-white/15 shadow-lg backdrop-blur-md flex items-center justify-center transition-opacity disabled:opacity-25 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>

          {/* Active Card Details & Book Now CTA */}
          {activeEvent && (
            <div className="max-w-xl mx-auto px-4 mt-4 sm:mt-6 text-center min-h-[112px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeEvent.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 text-xs sm:text-[13px] text-slate-300">
                    <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
                      <Calendar className="w-3.5 h-3.5 text-amber-400" />
                      {activeEvent.date}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-fuchsia-400" />
                      {activeEvent.venue}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="font-medium text-violet-300">{activeEvent.price}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <Link
                      to={activeEvent.bookingUrl}
                      className="inline-flex items-center justify-center px-6 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 hover:brightness-105 rounded-full shadow-lg shadow-amber-500/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0C18]"
                    >
                      Book Now
                    </Link>
                    {renderActiveActions?.(activeEvent)}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </>
      )}
    </section>
  );
}
