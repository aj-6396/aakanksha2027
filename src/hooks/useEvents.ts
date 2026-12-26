import { useEffect, useState, useCallback } from 'react';
import { FESTIVAL_EVENTS, FestivalEvent } from '../data/events';

export interface EventWithCount extends FestivalEvent {
  registeredCount: number;
  registrationOpen?: boolean;
}

export function useEvents() {
  const [events, setEvents] = useState<EventWithCount[]>(() =>
    FESTIVAL_EVENTS.map((ev) => ({
      ...ev,
      registeredCount: 0,
      registrationOpen: ev.registrationOpen ?? false,
    }))
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/events');
      if (!res.ok) throw new Error('Unable to load event catalog');
      const data = (await res.json()) as { events: EventWithCount[] };
      if (Array.isArray(data.events) && data.events.length > 0) {
        setEvents(data.events);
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
  }, [refresh]);

  return { events, loading, error, refresh };
}
