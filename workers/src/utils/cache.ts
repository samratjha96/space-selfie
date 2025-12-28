/**
 * Simple in-memory cache for the worker
 * Cache persists across requests within the same worker instance
 * but resets when the worker is restarted/redeployed
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

/**
 * Get a value from the cache
 */
export function cacheGet<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) {
    return null;
  }
  
  // Check if expired
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  
  return entry.value as T;
}

/**
 * Set a value in the cache
 * @param key Cache key
 * @param value Value to cache
 * @param ttlSeconds Time to live in seconds
 */
export function cacheSet<T>(key: string, value: T, ttlSeconds: number): void {
  cache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
  
  // Limit cache size to prevent memory issues
  if (cache.size > 100) {
    // Remove oldest entries
    const keysToDelete = Array.from(cache.keys()).slice(0, 10);
    keysToDelete.forEach(k => cache.delete(k));
  }
}

/**
 * Clear all cache entries
 */
export function cacheClear(): void {
  cache.clear();
}
