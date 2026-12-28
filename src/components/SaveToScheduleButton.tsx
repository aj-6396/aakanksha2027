import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useMySchedule } from '../lib/mySchedule';

export function SaveToScheduleButton({
  slug,
  compact = false,
  className = '',
}: {
  slug: string;
  compact?: boolean;
  className?: string;
}) {
  const { savedSet, toggleEvent } = useMySchedule();
  const isSaved = savedSet.has(slug.trim().toLowerCase());

  return (
    <button
      type="button"
      onClick={() => void toggleEvent(slug)}
      aria-pressed={isSaved}
      aria-label={isSaved ? 'Remove from My Schedule' : 'Save to My Schedule'}
      title={isSaved ? 'Saved in My Schedule (tap to remove)' : 'Save to My Schedule'}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-semibold transition-colors whitespace-nowrap shrink-0 ${
        compact ? 'px-2.5 py-2 text-[11px]' : 'px-3.5 py-2 text-xs'
      } ${
        isSaved
          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30'
          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10 hover:text-amber-300 hover:border-amber-400/35'
      } ${className}`}
    >
      {isSaved ? (
        <>
          <BookmarkCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span>{compact ? 'Saved' : 'Saved in Schedule'}</span>
        </>
      ) : (
        <>
          <Bookmark className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>{compact ? 'Save' : 'Save to My Schedule'}</span>
        </>
      )}
    </button>
  );
}
