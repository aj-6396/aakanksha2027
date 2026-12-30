import { useEffect, useState, useCallback } from 'react';
import { FESTIVAL_EVENTS, FestivalEvent, sortEventsByDate } from '../data/events';
import { fetchLiveEvents, subscribeLiveTables } from '../lib/supabasePublic';

export interface EventWithCount extends FestivalEvent {
  registeredCount: number;
  registrationOpen?: boolean;
}

export function useEvents() {
  const [events, setEvents] = useState<EventWithCount[]>(() =>
    sortEventsByDate(
      FESTIVAL_EVENTS.map((ev) => ({
        ...ev,
        registeredCount: 0,
        registrationOpen: ev.registrationOpen ?? false,
      }))
    )
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const liveEvents = await fetchLiveEvents();
      if (liveEvents && liveEvents.length > 0) {
        setEvents(sortEventsByDate(liveEvents));
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    return subscribeLiveTables(['events'], refresh);
  }, [refresh]);

  return { events, loading, error, refresh };
}
