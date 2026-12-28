import type { RegisterSWOptions } from 'vite-plugin-pwa/types';

export type RegisterSwFn = (options?: RegisterSWOptions) => (reloadPage?: boolean) => Promise<void>;

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const VISIBILITY_THROTTLE_MS = 30 * 1000;
const ONLINE_THROTTLE_MS = 2 * 1000;

export function isEditingFormControl(el: { tagName?: string } | null | undefined): boolean {
  if (!el?.tagName) return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function initSilentPwaUpdater(registerSw: RegisterSwFn): () => void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  let registration: ServiceWorkerRegistration | undefined;
  let lastCheckAt = 0;
  let reloading = false;
  let pendingReload = false;
  const hadController = Boolean(navigator.serviceWorker.controller);

  const checkForUpdate = (force = false) => {
    if (!navigator.onLine || !registration) return;
    const now = Date.now();
    const minGap = force ? ONLINE_THROTTLE_MS : VISIBILITY_THROTTLE_MS;
    if (now - lastCheckAt < minGap) return;
    lastCheckAt = now;
    registration.update().catch(() => undefined);
  };

  const triggerReloadIfSafe = () => {
    if (!hadController || reloading) return;
    if (isEditingFormControl(document.activeElement)) {
      pendingReload = true;
      return;
    }
    reloading = true;
    window.location.reload();
  };

  const onControllerChange = () => {
    triggerReloadIfSafe();
  };

  const onOnline = () => {
    checkForUpdate(true);
  };

  const onFocus = () => {
    checkForUpdate(false);
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      checkForUpdate(false);
    }
  };

  const onFocusOut = () => {
    if (pendingReload && !isEditingFormControl(document.activeElement)) {
      pendingReload = false;
      triggerReloadIfSafe();
    }
  };

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
  window.addEventListener('online', onOnline);
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.addEventListener('focusout', onFocusOut);
  const intervalId = window.setInterval(() => checkForUpdate(false), CHECK_INTERVAL_MS);

  registerSw({
    immediate: true,
    onRegisteredSW(_swUrl, reg) {
      if (!reg) return;
      registration = reg;
      checkForUpdate(true);
    },
  });

  return () => {
    window.clearInterval(intervalId);
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.removeEventListener('focusout', onFocusOut);
  };
}
