import { describe, expect, it } from 'vitest';
import { FESTIVAL_EVENTS, TENTATIVE_SCHEDULE_TIMELINE } from '../src/data/events';

describe('AAKANKSHA 2027 tentative schedule', () => {
  it('assigns every one of the 49 events a tentative date matching the schedule poster', () => {
    expect(FESTIVAL_EVENTS).toHaveLength(49);
    const bySlug = new Map(FESTIVAL_EVENTS.map((ev) => [ev.slug, ev]));

    for (const ev of FESTIVAL_EVENTS) {
      expect(ev.scheduleDate).not.toBe('To Be Announced');
      expect(ev.scheduleDate).toContain('Tentative');
    }

    expect(bySlug.get('quiz')?.scheduleDate).toContain('28 Jan');
    expect(bySlug.get('quiz')?.scheduleDate).toContain('9 Feb');
    expect(bySlug.get('poster-making')?.scheduleDate).toBe('28 Jan 2027 (Tentative)');
    expect(bySlug.get('collage')?.scheduleDate).toBe('28 Jan 2027 (Tentative)');

    expect(bySlug.get('poetry-hindi')?.scheduleDate).toBe('30 Jan 2027 (Tentative)');
    expect(bySlug.get('essay-writing-english')?.scheduleDate).toBe('30 Jan 2027 (Tentative)');
    expect(bySlug.get('short-story-hindi')?.scheduleDate).toBe('30 Jan 2027 (Tentative)');

    expect(bySlug.get('debate-hindi')?.scheduleDate).toBe('1 Feb 2027 (Tentative)');
    expect(bySlug.get('elocution-english')?.scheduleDate).toBe('1 Feb 2027 (Tentative)');
    expect(bySlug.get('on-the-spot-painting')?.scheduleDate).toBe('1 Feb 2027 (Tentative)');
    expect(bySlug.get('sketching')?.scheduleDate).toBe('1 Feb 2027 (Tentative)');

    expect(bySlug.get('turncoat-hindi')?.scheduleDate).toBe('3 Feb 2027 (Tentative)');
    expect(bySlug.get('treasure-hunt')?.scheduleDate).toContain('3 Feb');
    expect(bySlug.get('treasure-hunt')?.scheduleDate).toContain('9 Feb');

    expect(bySlug.get('mehndi')?.scheduleDate).toBe('5 Feb 2027 (Tentative)');
    expect(bySlug.get('rangoli')?.scheduleDate).toBe('5 Feb 2027 (Tentative)');
    expect(bySlug.get('cartooning')?.scheduleDate).toBe('5 Feb 2027 (Tentative)');
    expect(bySlug.get('on-the-spot-photography')?.scheduleDate).toBe('5 Feb 2027 (Tentative)');

    expect(bySlug.get('solo-vocal-classical')?.scheduleDate).toBe('15 Feb 2027 (Tentative)');
    expect(bySlug.get('group-vocal-indian')?.scheduleDate).toBe('15 Feb 2027 (Tentative)');

    expect(bySlug.get('solo-dance-classical')?.scheduleDate).toBe('16 Feb 2027 (Tentative)');
    expect(bySlug.get('creative-dance')?.scheduleDate).toBe('16 Feb 2027 (Tentative)');

    expect(bySlug.get('group-dance-folk')?.scheduleDate).toBe('17 Feb 2027 (Tentative)');
    expect(bySlug.get('choreography')?.scheduleDate).toBe('17 Feb 2027 (Tentative)');

    expect(bySlug.get('drama')?.scheduleDate).toBe('18 Feb 2027 (Tentative)');
    expect(bySlug.get('skit')?.scheduleDate).toBe('18 Feb 2027 (Tentative)');

    expect(bySlug.get('face-of-the-fest')?.scheduleDate).toBe('21 Feb 2027 (Tentative Finale)');
  });

  it('lists all 11 tentative schedule poster days from 28 Jan to 21 Feb Finale', () => {
    expect(TENTATIVE_SCHEDULE_TIMELINE).toHaveLength(11);
    expect(TENTATIVE_SCHEDULE_TIMELINE.map((d) => `${d.day} ${d.month}`)).toEqual([
      '28 JAN',
      '30 JAN',
      '1 FEB',
      '3 FEB',
      '5 FEB',
      '9 FEB',
      '15 FEB',
      '16 FEB',
      '17 FEB',
      '18 FEB',
      '21 FEB',
    ]);
    expect(TENTATIVE_SCHEDULE_TIMELINE[10].isFinale).toBe(true);
  });
});
