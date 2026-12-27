import { useEffect, useState, type ReactNode } from 'react';
import { ImageOff } from 'lucide-react';
import { withAssetVersion } from '../lib/assetUrl';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  icon?: ReactNode;
  loading?: 'eager' | 'lazy';
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  icon,
  loading,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = withAssetVersion(src);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (failed || !resolvedSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#121324] text-slate-400 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        {icon || <ImageOff className="w-6 h-6 mb-1.5 opacity-60 text-violet-400" />}
        {fallbackLabel && (
          <span className="text-xs font-medium text-slate-300 line-clamp-2">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
