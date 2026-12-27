import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { HERO_GALLERY_SLIDES } from '../data/gallery';

const AUTO_SCROLL_MS = 3500;

export function HeroAutoGallery({ eventCount }: { eventCount: number }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const slideCount = HERO_GALLERY_SLIDES.length;

  useEffect(() => {
    if (paused || slideCount <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    }, AUTO_SCROLL_MS);
    return () => window.clearInterval(timer);
  }, [paused, slideCount]);

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + slideCount) % slideCount);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % slideCount);
  };

  const currentSlide = HERO_GALLERY_SLIDES[activeIndex];

  return (
    <div
      className="relative h-80 sm:h-[420px] lg:h-[440px] rounded-2xl overflow-hidden bg-[#0D0E1B] group"
      role="region"
      aria-roledescription="carousel"
      aria-label="AAKANKSHA Highlight Gallery"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => {
        setPaused(true);
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const startX = touchStartXRef.current;
        const endX = e.changedTouches[0]?.clientX ?? null;
        touchStartXRef.current = null;
        setPaused(false);
        if (startX === null || endX === null) return;
        const delta = endX - startX;
        if (Math.abs(delta) > 40) {
          if (delta < 0) goNext();
          else goPrev();
        }
      }}
    >
      {/* Horizontal Auto-Scrolling Slide Track */}
      <div
        className="flex h-full w-full transition-transform duration-700 ease-out will-change-transform"
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        {HERO_GALLERY_SLIDES.map((slide, idx) => (
          <div key={slide.src} className="w-full h-full shrink-0 relative">
            <SafeImage
              src={slide.src}
              alt={slide.alt}
              loading={idx <= 1 || idx === slideCount - 1 ? 'eager' : 'lazy'}
              className={`w-full h-full object-cover ${slide.objectPosition || 'object-center'}`}
              fallbackLabel="AAKANKSHA 2027 Stage Showcase"
            />
          </div>
        ))}
      </div>

      {/* Gradient Scrim */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07070D] via-[#07070D]/30 to-black/20" />

      {/* Top Slide Progress Indicators & Counter */}
      <div className="absolute top-3.5 inset-x-4 flex items-center justify-between gap-3 z-10">
        <div className="flex items-center gap-1.5 flex-1 max-w-xs" aria-label="Choose gallery slide">
          {HERO_GALLERY_SLIDES.map((slide, idx) => (
            <button
              key={slide.src}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Show slide ${idx + 1}: ${slide.title}`}
              aria-current={idx === activeIndex ? 'true' : undefined}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === activeIndex
                  ? 'flex-[2] bg-amber-300 shadow-sm shadow-amber-400/50'
                  : 'flex-1 bg-white/30 hover:bg-white/55'
              }`}
            />
          ))}
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-[11px] font-mono text-slate-200 tabular-nums shrink-0">
          {activeIndex + 1} / {slideCount}
        </span>
      </div>

      {/* Left / Right Navigation Arrows */}
      <button
        type="button"
        onClick={goPrev}
        aria-label="Previous highlight photo"
        className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/45 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={goNext}
        aria-label="Next highlight photo"
        className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/45 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {/* Bottom Overlay */}
      <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 z-10">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-semibold text-amber-300 uppercase tracking-wider truncate">
            {currentSlide.tag} · {eventCount} Competitions
          </p>
          <p className="font-display text-lg sm:text-2xl font-bold text-white mt-0.5 line-clamp-1">
            {currentSlide.title}
          </p>
        </div>
        <Link
          to="/gallery"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-violet-600/90 hover:bg-violet-500 backdrop-blur-md border border-violet-300/30 rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          View Full Gallery
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
