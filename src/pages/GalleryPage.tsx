import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { withAssetVersion } from '../lib/assetUrl';

const GALLERY_ITEMS: { file: string; caption: string }[] = [
  { file: '11.jpg', caption: 'Live Stage Band Showcase — AAKANKSHA Main Stage' },
  { file: '28.jpg', caption: 'Dramatic Group Dance Performance in Stage Lights' },
  { file: '19.jpg', caption: 'Synchronized Lotus Choreography Formation' },
  { file: '09.jpg', caption: 'Classical Solo Dance under Misty Spotlight' },
  { file: '23.jpg', caption: 'Classical Vocal & Harmonium Recital at Swatantrata Bhawan' },
  { file: '10.jpg', caption: 'Solo Western Vocalist on the Main LED Stage' },
  { file: '06.jpg', caption: 'Mythological Theatre & Monoacting Character Showcase' },
  { file: '27.jpg', caption: 'Traditional Indian Music Ensemble in Concert' },
  { file: '08.jpg', caption: 'Folk Group Dance with Glowing Mandala Backdrop' },
  { file: '04.jpg', caption: 'Solo Western Dance under Crimson Stage Beams' },
  { file: '17.jpg', caption: 'Vocal Trio Performance on Main Stage' },
  { file: '40.jpg', caption: 'High-Energy Bollywood Duet Dance Performance' },
  { file: '25.jpg', caption: 'Fine Arts Corridor Exhibition & Student Artworks' },
  { file: '26.jpg', caption: 'Solo Performer Commanding the Packed Auditorium' },
  { file: '38.jpg', caption: 'Backlit Classical Dance Pose before Full House' },
  { file: '39.jpg', caption: 'Expressive Semi-Classical Dance Recital' },
  { file: '36.jpg', caption: 'Odissi Classical Dance Grace on Main Stage' },
  { file: '13.jpg', caption: 'Acoustic & Devotional Evening Soundscape' },
  { file: '03.jpg', caption: 'Instrumental Solo — Bansuri Flute Recital' },
  { file: '20.jpg', caption: 'Solo Vocalist Performing on the Main Stage' },
  { file: '01.jpg', caption: 'Cheering Student Audience in the Auditorium' },
  { file: '15.jpg', caption: 'Folk Group Winners Receiving Trophy on Stage' },
  { file: '16.jpg', caption: 'Felicitation of Competition Winners on Stage' },
  { file: '22.jpg', caption: 'AAKANKSHA Student Organizers & Volunteers Squad' },
  { file: '21.jpg', caption: 'Organizing Committee Coordinators Behind the Scenes' },
  { file: '30.jpg', caption: 'Inaugural Deep Prajwalan Ceremony beside Malaviya ji Bust' },
  { file: '31.jpg', caption: 'Grand Inaugural Panel at Swatantrata Bhawan' },
  { file: '29.jpg', caption: 'Tribute to Mahamana Pandit Madan Mohan Malaviya' },
  { file: '32.jpg', caption: 'Chief Guest Welcome & Felicitation Ceremony' },
  { file: '33.jpg', caption: 'Inaugural Address at the Main Podium' },
  { file: '34.jpg', caption: 'Festival Advisor Addressing the Gathering' },
  { file: '35.jpg', caption: 'Chief Guest Keynote Speech on Stage' },
  { file: '37.jpg', caption: 'Faculty & Dignitaries Watching Live Performances' },
  { file: '05.jpg', caption: 'Literary & Written Rounds at New Lecture Theatre Complex' },
  { file: '07.jpg', caption: 'Participants Engaged in Literary Competitions' },
  { file: '02.jpg', caption: 'Focused Rounds at the Lecture Hall Complex' },
  { file: '24.jpg', caption: 'Campus Fest Stalls, Crafts & Fun Fair Highlights' },
  { file: '12.jpg', caption: 'Spotlight Cutting Across Packed Swatantrata Bhawan' },
  { file: '14.jpg', caption: 'Standing Ovation from the BHU Student Crowd' },
  { file: '18.jpg', caption: 'Full House at the Institute of Science Cultural Night' },
];

export function GalleryPage() {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const selectedItem = selectedIndex !== null ? GALLERY_ITEMS[selectedIndex] : null;
  const selectedSrc = selectedItem ? `/img/gallery/2027/${selectedItem.file}` : null;

  const showPrev = () => {
    if (selectedIndex === null) return;
    setSelectedIndex((selectedIndex - 1 + GALLERY_ITEMS.length) % GALLERY_ITEMS.length);
  };

  const showNext = () => {
    if (selectedIndex === null) return;
    setSelectedIndex((selectedIndex + 1) % GALLERY_ITEMS.length);
  };

  useEffect(() => {
    if (selectedIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedIndex(null);
      else if (e.key === 'ArrowLeft') {
        setSelectedIndex((prev) =>
          prev === null ? null : (prev - 1 + GALLERY_ITEMS.length) % GALLERY_ITEMS.length
        );
      } else if (e.key === 'ArrowRight') {
        setSelectedIndex((prev) =>
          prev === null ? null : (prev + 1) % GALLERY_ITEMS.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIndex]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="space-y-3 max-w-2xl mb-7 sm:mb-10">
        <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
          Moments from Campus
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          AAKANKSHA Photo Archive
        </h1>
        <p className="text-sm sm:text-base text-slate-300">
          Stage highlights, cultural nights, and campus memories from Institute of Science, Banaras Hindu University.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {GALLERY_ITEMS.map((item, idx) => {
          const src = `/img/gallery/2027/${item.file}`;
          return (
            <button
              key={item.file}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-white/10 bg-[#0D0E1B] hover:border-amber-400/50 transition-all focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <SafeImage
                src={src}
                alt={item.caption}
                className="w-full h-full object-cover object-[center_20%] group-hover:scale-105 transition-transform duration-300"
                fallbackLabel={item.caption}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3 text-left">
                <span className="text-xs font-medium text-white line-clamp-2">{item.caption}</span>
              </div>
            </button>
          );
        })}
      </div>

      {selectedSrc && selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedItem.caption}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSelectedIndex(null)}
        >
          <button
            type="button"
            onClick={() => setSelectedIndex(null)}
            aria-label="Close photo preview"
            className="absolute top-3 right-3 sm:top-4 sm:right-4 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center z-10"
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
            className="hidden sm:flex absolute left-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-col items-center gap-3 max-w-[94vw] sm:max-w-[85vw]"
          >
            <img
              src={withAssetVersion(selectedSrc)}
              alt={selectedItem.caption}
              referrerPolicy="no-referrer"
              className="max-h-[72dvh] sm:max-h-[80vh] max-w-[94vw] sm:max-w-[85vw] rounded-2xl border border-white/15 object-contain"
            />
            <p className="text-xs sm:text-sm text-slate-200 text-center px-3 py-1 rounded-full bg-black/60 border border-white/10">
              {selectedItem.caption}
            </p>
            <div className="flex sm:hidden items-center gap-4">
              <button
                type="button"
                onClick={showPrev}
                aria-label="Previous photo"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-white/15 text-xs font-semibold text-white"
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </button>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {selectedIndex! + 1} / {GALLERY_ITEMS.length}
              </span>
              <button
                type="button"
                onClick={showNext}
                aria-label="Next photo"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-white/15 text-xs font-semibold text-white"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showNext();
            }}
            aria-label="Next photo"
            className="hidden sm:flex absolute right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
