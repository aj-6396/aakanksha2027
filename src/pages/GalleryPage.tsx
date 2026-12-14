import { useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { SafeImage } from '../components/SafeImage';

const GALLERY_NUMBERS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27,
  28, 29, 30, 31, 32,
];

export function GalleryPage() {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const selectedSrc =
    selectedIndex !== null ? `/img/gallery/${GALLERY_NUMBERS[selectedIndex]}.webp` : null;

  const showPrev = () => {
    if (selectedIndex === null) return;
    setSelectedIndex((selectedIndex - 1 + GALLERY_NUMBERS.length) % GALLERY_NUMBERS.length);
  };

  const showNext = () => {
    if (selectedIndex === null) return;
    setSelectedIndex((selectedIndex + 1) % GALLERY_NUMBERS.length);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="space-y-3 max-w-2xl mb-10">
        <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
          Moments from Campus
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          AAKANKSHA Photo Archive
        </h1>
        <p className="text-sm sm:text-base text-slate-300">
          Stage highlights, cultural nights, and campus memories from past editions at Banaras Hindu University.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {GALLERY_NUMBERS.map((num, idx) => {
          const src = `/img/gallery/${num}.webp`;
          return (
            <button
              key={num}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-white/10 bg-[#0D0E1B] hover:border-amber-400/50 transition-all focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <SafeImage
                src={src}
                alt={`AAKANKSHA Festival Highlight ${num}`}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                fallbackLabel={`Festival Photo ${num}`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          );
        })}
      </div>

      {selectedSrc && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setSelectedIndex(null)}
        >
          <button
            type="button"
            onClick={() => setSelectedIndex(null)}
            aria-label="Close photo preview"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showPrev();
            }}
            aria-label="Previous photo"
            className="absolute left-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <img
            src={selectedSrc}
            alt="AAKANKSHA Gallery Enlarged View"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[88vw] rounded-2xl border border-white/15 object-contain"
          />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showNext();
            }}
            aria-label="Next photo"
            className="absolute right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
