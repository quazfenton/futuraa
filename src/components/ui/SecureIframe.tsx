import { useState, useEffect, useCallback, useRef } from 'react';
import { validateIframeSrc } from '@/lib/validation';

interface SecureIframeProps {
  src: string;
  title: string;
  className?: string;
  sandbox?: string;
  allow?: string;
  onLoad?: () => void;
  onError?: (error: Error) => void;
  referrerPolicy?: ReferrerPolicy;
  timeout?: number;
  allowedDomains?: string[];
}

const SecureIframe = ({
  src,
  title,
  className = '',
  sandbox = 'allow-scripts allow-popups allow-forms allow-top-navigation-by-user-activation allow-same-origin',
  allow = '',
  onLoad,
  onError,
  referrerPolicy = 'no-referrer',
  timeout = 10000,
  allowedDomains = [
    'chat.quazfenton.xyz',
    'github.com',
    'huggingface.co',
    'quazfenton.github.io'
  ]
}: SecureIframeProps) => {
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isValidSrc, setIsValidSrc] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Validate src against allowed domains
  useEffect(() => {
    try {
      const isValid = validateIframeSrc(src, allowedDomains);
      setIsValidSrc(isValid);
      if (!isValid) {
        console.error('Invalid iframe source:', src);
      }
    } catch {
      setIsValidSrc(false);
    }
  }, [src, allowedDomains]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleLoad = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsLoading(false);
    setHasError(false);
    setLoadError(null);
    onLoad?.();
  }, [onLoad]);

  const handleError = useCallback((error?: Error) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsLoading(false);
    setHasError(true);
    const errorMessage = error?.message || 'Content failed to load';
    setLoadError(errorMessage);
    onError?.(error || new Error(errorMessage));
    console.error('Iframe error:', error);
  }, [onError]);

  // Set timeout for loading
  useEffect(() => {
    if (isLoading && !hasError) {
      timeoutRef.current = setTimeout(() => {
        handleError(new Error('Loading timeout'));
      }, timeout);
    }

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [isLoading, hasError, timeout, handleError]);

  if (!isValidSrc) {
    return (
      <div className="flex items-center justify-center h-full bg-surface p-4" role="alert">
        <div className="text-center space-y-2">
          <div className="text-red-500 font-mono text-sm">Invalid source</div>
          <div className="text-xs text-steel">Source URL is not from an allowed domain</div>
          <div className="text-xs text-steel opacity-50">Contact administrator if this persists</div>
        </div>
      </div>
    );
  }

  if (hasError) {
    return (
      <div className="flex items-center justify-center h-full bg-surface p-4" role="alert">
        <div className="text-center space-y-2">
          <div className="text-red-500 font-mono text-sm">Content failed to load</div>
          {loadError && (
            <div className="text-xs text-steel font-mono opacity-75">{loadError}</div>
          )}
          <div className="text-xs text-steel">Please try again later</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface" aria-live="polite">
          <div className="text-steel font-mono text-sm animate-pulse">Loading content...</div>
        </div>
      )}
      <iframe
        src={src}
        title={title}
        className={`w-full h-full ${className}`}
        sandbox={sandbox}
        allow={allow}
        referrerPolicy={referrerPolicy}
        loading="lazy"
        onLoad={handleLoad}
        onError={() => handleError(new Error('Iframe load error'))}
        style={{ display: isLoading ? 'none' : 'block' }}
        aria-label={title}
      />
    </div>
  );
};

export default SecureIframe;