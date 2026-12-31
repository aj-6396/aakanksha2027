import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { withAssetVersion } from '../lib/assetUrl';

export interface CarouselEventItem {
  id: string;
  title: string;
  posterImage: string;
  date: string;
  venue: string;
  price: string;
  category: string;
  bookingUrl: string;
}

export interface CoverflowTransform {
  x: number;
  scale: number;
  rotateY: number;
  opacity: number;
  zIndex: number;
  visible: boolean;
}

export interface EventCardProps {
  event: CarouselEventItem;
  isActive: boolean;
  transform: CoverflowTransform;
  reducedMotion: boolean;
  cardWidthPx: number;
  onSelect: () => void;
}

export function EventCard({
  event,
  isActive,
  transform,
  reducedMotion,
  cardWidthPx,
  onSelect,
}: EventCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedPoster = withAssetVersion(event.posterImage);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedPoster]);

  return (
    <motion.div
      initial={false}
      animate={{
        x: transform.x,
        scale: transform.scale,
        rotateY: transform.rotateY,
        opacity: transform.visible ? transform.opacity : 0,
      }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
              type: 'spring',
              stiffness: 240,
              damping: 28,
              mass: 0.9,
            }
      }
      style={{
        width: `${cardWidthPx}px`,
        zIndex: transform.zIndex,
        transformStyle: 'preserve-3d',
        pointerEvents: transform.visible ? 'auto' : 'none',
      }}
      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none"
      onDragStart={(e) => e.preventDefault()}
    >
      <motion.button
        type="button"
        onClick={onSelect}
        aria-label={
          isActive ? `Open details for ${event.title}` : `Focus ${event.title}`
        }
        aria-current={isActive ? 'true' : undefined}
        whileHover={isActive && !reducedMotion ? { y: -8 } : undefined}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className="group block w-full text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-4 focus-visible:ring-offset-[#0B0C18] rounded-[20px] cursor-pointer"
      >
        {/* Pure 5:7 Portrait Poster — no overlays */}
        <div
          className={`relative aspect-[5/7] w-full rounded-[20px] overflow-hidden bg-[#121324] ${
            isActive
              ? 'shadow-[0_24px_56px_-12px_rgba(0,0,0,0.8)] group-hover:shadow-[0_32px_68px_-10px_rgba(139,92,246,0.34)]'
              : 'shadow-[0_18px_40px_-14px_rgba(0,0,0,0.65)]'
          }`}
        >
          {!imgFailed && resolvedPoster ? (
            <img
              src={resolvedPoster}
              alt={`${event.title} event poster`}
              loading="lazy"
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#191B33] to-[#0D0E1B] px-5 text-center">
              <span className="text-[11px] uppercase tracking-widest text-amber-300 font-medium mb-2">
                {event.category}
              </span>
              <span className="text-sm font-semibold text-white leading-snug line-clamp-3">
                {event.title}
              </span>
            </div>
          )}
        </div>

        {/* Muted sans-serif title below poster */}
        <p
          className={`mt-3.5 px-2 text-[13px] sm:text-[14px] leading-snug truncate transition-opacity duration-200 ${
            isActive ? 'text-white font-medium' : 'text-slate-400 font-normal'
          }`}
          style={{ fontFamily: '"Inter", var(--font-sans)' }}
        >
          {event.title}
        </p>
      </motion.button>
    </motion.div>
  );
}
