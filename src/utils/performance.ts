/**
 * Performance Monitoring and Optimization Utilities for Futuraa
 * 
 * Features:
 * - Performance metrics collection
 * - Lazy loading helpers
 * - Debounce/throttle utilities
 * - Memory monitoring
 * - Render optimization
 */

import { monitoringService } from './monitoring';

/**
 * Debounce function for rate-limiting user input
 */
export const debounce = <T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number
): ((...args: Parameters<T>) => void) => {
  let timeout: ReturnType<typeof setTimeout> | null = null;

  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

/**
 * Throttle function for limiting execution frequency
 */
export const throttle = <T extends (...args: unknown[]) => unknown>(
  func: T,
  limit: number
): ((...args: Parameters<T>) => void) => {
  let inThrottle: boolean;

  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
};

/**
 * Performance metrics collector
 */
export interface PerformanceMetrics {
  fcp: number; // First Contentful Paint
  lcp: number; // Largest Contentful Paint
  fid: number; // First Input Delay
  cls: number; // Cumulative Layout Shift
  tti: number; // Time to Interactive
  memory?: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
  };
}

/**
 * Collect performance metrics
 */
export const collectPerformanceMetrics = async (): Promise<PerformanceMetrics> => {
  const metrics: PerformanceMetrics = {
    fcp: 0,
    lcp: 0,
    fid: 0,
    cls: 0,
    tti: 0,
  };

  // Get navigation timing
  if (typeof performance !== 'undefined') {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (navigation) {
      metrics.tti = navigation.domInteractive - navigation.startTime;
    }

    // Get paint timing
    const paintEntries = performance.getEntriesByType('paint');
    paintEntries.forEach((entry) => {
      if (entry.name === 'first-contentful-paint') {
        metrics.fcp = entry.startTime;
      }
    });

    // Get memory info (Chrome only)
    const performanceWithMemory = performance as Performance & {
      memory?: {
        usedJSHeapSize: number;
        totalJSHeapSize: number;
      };
    };
    if (performanceWithMemory.memory) {
      metrics.memory = {
        usedJSHeapSize: performanceWithMemory.memory.usedJSHeapSize,
        totalJSHeapSize: performanceWithMemory.memory.totalJSHeapSize,
      };
    }
  }

  // Collect LCP
  await new Promise<void>((resolve) => {
    if ('PerformanceObserver' in window) {
      const lcpObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const lastEntry = entries[entries.length - 1];
        metrics.lcp = lastEntry.startTime;
        resolve();
      });

      lcpObserver.observe({ entryTypes: ['largest-contentful-paint'] });

      // Stop observing after 3 seconds
      setTimeout(() => {
        lcpObserver.disconnect();
        resolve();
      }, 3000);
    } else {
      resolve();
    }
  });

  // Collect CLS
  if ('PerformanceObserver' in window) {
    const clsObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) {
          metrics.cls += (entry as PerformanceEntry & { value: number }).value;
        }
      }
    });

    clsObserver.observe({ entryTypes: ['layout-shift'] });

    // Stop observing after 3 seconds
    setTimeout(() => clsObserver.disconnect(), 3000);
  }

  return metrics;
};

/**
 * Report performance metrics to monitoring service
 */
export const reportPerformance = async (label?: string) => {
  try {
    const metrics = await collectPerformanceMetrics();
    monitoringService.trackPerformance('app-performance', {
      ...metrics,
      label,
    });
  } catch (error) {
    console.error('Failed to collect performance metrics:', error);
  }
};

/**
 * Lazy load component with error handling
 */
export const lazyLoad = <T extends React.ComponentType<unknown>>(
  importFunc: () => Promise<{ default: T }>,
  options: { timeout?: number; retries?: number } = {}
) => {
  const { timeout = 10000, retries = 3 } = options;

  return React.lazy(() => {
    let lastError: Error | null = null;

    const loadWithRetry = async (attempt = 1): Promise<{ default: T }> => {
      try {
        const startTime = Date.now();
        const module = await Promise.race([
          importFunc(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Loading timeout')), timeout - (Date.now() - startTime))
          ),
        ]);
        return module;
      } catch (error) {
        lastError = error as Error;
        if (attempt < retries) {
          // Exponential backoff
          await new Promise((resolve) => setTimeout(resolve, Math.pow(2, attempt) * 1000));
          return loadWithRetry(attempt + 1);
        }
        throw lastError;
      }
    };

    return loadWithRetry();
  });
};

/**
 * Check if component should re-render based on shallow comparison
 */
export const shouldComponentUpdate = <P extends Record<string, unknown>>(
  prevProps: P,
  nextProps: P,
  keysToCompare?: (keyof P)[]
): boolean => {
  const keys = keysToCompare || (Object.keys(prevProps) as (keyof P)[]);

  for (const key of keys) {
    if (prevProps[key] !== nextProps[key]) {
      return true;
    }
  }

  return false;
};

/**
 * Memoize function with cache size limit
 */
export const memoize = <T extends (...args: unknown[]) => unknown>(
  fn: T,
  cacheSize = 100
): T => {
  const cache = new Map<string, ReturnType<T>>();

  return ((...args: Parameters<T>) => {
    const key = JSON.stringify(args);
    if (cache.has(key)) {
      return cache.get(key) as ReturnType<T>;
    }

    const result = fn(...args);
    cache.set(key, result);

    // Limit cache size
    if (cache.size > cacheSize) {
      const firstKey = cache.keys().next().value;
      if (firstKey) cache.delete(firstKey);
    }

    return result;
  }) as T;
};

/**
 * Monitor memory usage and warn if approaching limit
 */
export const monitorMemoryUsage = (thresholdPercent = 0.8) => {
  if (typeof performance === 'undefined' || !(performance as Performance & { memory?: unknown }).memory) {
    return () => {}; // Cleanup function (no-op)
  }

  const performanceWithMemory = performance as Performance & {
    memory: {
      usedJSHeapSize: number;
      totalJSHeapSize: number;
    };
  };

  const interval = setInterval(() => {
    const { usedJSHeapSize, totalJSHeapSize } = performanceWithMemory.memory;
    const usagePercent = usedJSHeapSize / totalJSHeapSize;

    if (usagePercent > thresholdPercent) {
      console.warn(`High memory usage detected: ${(usagePercent * 100).toFixed(1)}%`);
      monitoringService.trackEvent('high-memory-usage', {
        usagePercent,
        usedJSHeapSize,
        totalJSHeapSize,
      });
    }
  }, 30000); // Check every 30 seconds

  return () => clearInterval(interval);
};

/**
 * Optimize image loading with lazy loading and progressive enhancement
 */
export const optimizeImageLoading = (img: HTMLImageElement, src: string): void => {
  // Use native lazy loading if available
  if ('loading' in HTMLImageElement.prototype) {
    img.loading = 'lazy';
  }

  // Use decode for smooth loading
  img.decode = img.decode || (() => Promise.resolve());

  img.src = src;

  img.decode().catch(() => {
    // Fallback if decode fails
    console.warn('Image decode failed, using fallback');
  });
};

/**
 * Batch multiple state updates
 */
export const batchUpdates = (callback: () => void): void => {
  if (React && React.unstable_batchedUpdates) {
    React.unstable_batchedUpdates(callback);
  } else {
    callback();
  }
};

// React import for batch updates
import React from 'react';
