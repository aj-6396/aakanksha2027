import { describe, expect, it } from 'vitest';
import { withAssetVersion } from '../src/lib/assetUrl';

describe('withAssetVersion cache-busting helper', () => {
  it('appends ?v= to local /img/ and /icons/ paths', () => {
    expect(withAssetVersion('/img/logo.png', 'abc123')).toBe('/img/logo.png?v=abc123');
    expect(withAssetVersion('/icons/icon-192.png', 'abc123')).toBe('/icons/icon-192.png?v=abc123');
    expect(withAssetVersion('/img/team/2027/rohit-rawat.jpg?crop=1', 'abc123')).toBe(
      '/img/team/2027/rohit-rawat.jpg?crop=1&v=abc123'
    );
  });

  it('does not duplicate ?v= or alter external, data, empty-version, or empty URLs', () => {
    expect(withAssetVersion('/img/logo.png?v=abc', 'xyz789')).toBe('/img/logo.png?v=abc');
    expect(withAssetVersion('/img/logo.png', '')).toBe('/img/logo.png');
    expect(withAssetVersion('https://example.com/img/photo.jpg', 'abc123')).toBe(
      'https://example.com/img/photo.jpg'
    );
    expect(withAssetVersion('data:image/png;base64,AAA', 'abc123')).toBe('data:image/png;base64,AAA');
    expect(withAssetVersion('', 'abc123')).toBe('');
  });
});
