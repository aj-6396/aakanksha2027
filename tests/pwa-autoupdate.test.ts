import { afterEach, describe, expect, it, vi } from 'vitest';
import { initSilentPwaUpdater, isEditingFormControl } from '../src/lib/pwaAutoUpdate';

describe('pwaAutoUpdate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('identifies active form inputs cleanly so background reload defers until blur', () => {
    expect(isEditingFormControl(null)).toBe(false);
    expect(isEditingFormControl({ tagName: 'DIV' })).toBe(false);
    expect(isEditingFormControl({ tagName: 'input' })).toBe(true);
    expect(isEditingFormControl({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isEditingFormControl({ tagName: 'select' })).toBe(true);
  });

  it('checks for SW updates on online reconnect and reloads quietly on controllerchange', async () => {
    const windowListeners = new Map<string, Set<EventListener>>();
    const docListeners = new Map<string, Set<EventListener>>();
    const swListeners = new Map<string, Set<EventListener>>();
    const reloadSpy = vi.fn();
    const updateSpy = vi.fn().mockResolvedValue(undefined);
    let online = false;

    const addTo = (map: Map<string, Set<EventListener>>, type: string, fn: EventListener) => {
      const set = map.get(type) ?? new Set();
      set.add(fn);
      map.set(type, set);
    };
    const removeFrom = (map: Map<string, Set<EventListener>>, type: string, fn: EventListener) => {
      map.get(type)?.delete(fn);
    };

    vi.stubGlobal('window', {
      addEventListener: (type: string, fn: EventListener) => addTo(windowListeners, type, fn),
      removeEventListener: (type: string, fn: EventListener) => removeFrom(windowListeners, type, fn),
      setInterval: vi.fn().mockReturnValue(1),
      clearInterval: vi.fn(),
      location: { reload: reloadSpy },
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      activeElement: { tagName: 'BODY' },
      addEventListener: (type: string, fn: EventListener) => addTo(docListeners, type, fn),
      removeEventListener: (type: string, fn: EventListener) => removeFrom(docListeners, type, fn),
    });
    vi.stubGlobal('navigator', {
      get onLine() {
        return online;
      },
      serviceWorker: {
        controller: {},
        addEventListener: (type: string, fn: EventListener) => addTo(swListeners, type, fn),
        removeEventListener: (type: string, fn: EventListener) => removeFrom(swListeners, type, fn),
      },
    });

    const cleanup = initSilentPwaUpdater((opts) => {
      expect(opts?.immediate).toBe(true);
      opts?.onRegisteredSW?.('/sw.js', { update: updateSpy } as unknown as ServiceWorkerRegistration);
      return async () => {};
    });

    // Offline at startup -> no update call yet
    expect(updateSpy).not.toHaveBeenCalled();

    // Comes online -> checks immediately
    online = true;
    for (const fn of windowListeners.get('online') ?? []) {
      fn(new Event('online'));
    }
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // New service worker takes control -> reloads seamlessly without prompting
    for (const fn of swListeners.get('controllerchange') ?? []) {
      fn(new Event('controllerchange'));
    }
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    cleanup();
  });
});
