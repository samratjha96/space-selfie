import type { TLEData } from '../types';
import { cacheGet, cacheSet } from '../utils/cache';

const TLE_CACHE_KEY = 'iss-tle';
const TLE_CACHE_TTL = 60 * 60; // 1 hour in seconds

const CELESTRAK_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE';
const FALLBACK_URL = 'https://tle.ivanstanojevic.me/api/tle/25544';

const USER_AGENT = 'SpaceSelfie/1.0 (https://spaceselfie.app)';

/**
 * Fetch ISS TLE data with in-memory caching
 */
export async function getTLE(): Promise<TLEData | null> {
  // Check cache first
  const cached = cacheGet<TLEData>(TLE_CACHE_KEY);
  if (cached) {
    return cached;
  }

  // Try Celestrak
  try {
    const response = await fetch(CELESTRAK_URL, {
      headers: { 'User-Agent': USER_AGENT },
    });
    
    if (response.ok) {
      const text = await response.text();
      if (!text.startsWith('<!DOCTYPE')) {
        const lines = text.trim().split('\n');
        if (lines.length >= 3) {
          const tle: TLEData = {
            name: lines[0].trim(),
            line1: lines[1].trim(),
            line2: lines[2].trim(),
          };
          
          // Cache the result in memory
          cacheSet(TLE_CACHE_KEY, tle, TLE_CACHE_TTL);
          
          return tle;
        }
      }
    }
  } catch (e) {
    console.error('Celestrak fetch failed:', e);
  }

  // Try fallback
  try {
    const response = await fetch(FALLBACK_URL, {
      headers: { 'User-Agent': USER_AGENT },
    });
    
    if (response.ok) {
      const data = await response.json() as { name?: string; line1?: string; line2?: string };
      const tle: TLEData = {
        name: data.name || 'ISS (ZARYA)',
        line1: data.line1 || '',
        line2: data.line2 || '',
      };
      
      cacheSet(TLE_CACHE_KEY, tle, TLE_CACHE_TTL);
      
      return tle;
    }
  } catch (e) {
    console.error('Fallback TLE fetch failed:', e);
  }

  return null;
}
