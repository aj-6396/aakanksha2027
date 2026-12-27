const DEFAULT_ASSET_VERSION =
  typeof __AAKANKSHA_ASSET_VERSION__ === 'string' ? __AAKANKSHA_ASSET_VERSION__.trim() : '';

/** Appends a build-scoped ?v= parameter to local /img/ and /icons/ URLs for cache busting. */
export function withAssetVersion(src: string, version = DEFAULT_ASSET_VERSION): string {
  const trimmed = src.trim();
  const ver = version.trim();
  if (!trimmed || !ver) return trimmed;
  if (!trimmed.startsWith('/img/') && !trimmed.startsWith('/icons/')) return trimmed;
  if (/[?&]v=/.test(trimmed)) return trimmed;
  const separator = trimmed.includes('?') ? '&' : '?';
  return `${trimmed}${separator}v=${encodeURIComponent(ver)}`;
}
