# Space Selfie - Implementation Tasks

## Quick Reference

| Task | Description | Dependencies | Est. Time |
|------|-------------|--------------|-----------|
| 1 | Project setup & dependencies | None | 10 min |
| 2 | Type definitions | Task 1 | 15 min |
| 3 | Geo utilities (haversine) | Task 1 | 10 min |
| 4 | Date utilities | Task 1 | 10 min |
| 5 | TLE service | Tasks 1, 2 | 20 min |
| 6 | Orbital calculations | Tasks 1, 2, 5 | 25 min |
| 7 | Pass finding service | Tasks 3, 4, 6 | 25 min |
| 8 | Astronaut service | Tasks 2, 4 | 20 min |
| 9 | Earth image service | Tasks 2, 4 | 15 min |
| 10 | API routes | Tasks 5-9 | 30 min |
| 11 | Cosmic fact generator | Task 2 | 10 min |
| 12 | Frontend update & deploy | All above | 20 min |

**Total: ~3 hours**

---

## Task 1: Project Setup & Dependencies

### Create directory structure
```
workers/
├── src/
│   ├── index.ts
│   ├── types.ts
│   ├── routes/
│   ├── services/
│   └── utils/
├── public/
├── package.json
├── tsconfig.json
└── wrangler.toml
```

### package.json
```json
{
  "name": "space-selfie-worker",
  "version": "1.0.0",
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy"
  },
  "dependencies": {
    "hono": "^4.6.0",
    "satellite.js": "^5.0.0"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20241127.0",
    "typescript": "^5.7.0",
    "wrangler": "^3.93.0"
  }
}
```

### wrangler.toml
```toml
name = "space-selfie"
main = "src/index.ts"
compatibility_date = "2024-12-01"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = "./public"

[[kv_namespaces]]
binding = "CACHE"
id = "TODO"  # wrangler kv:namespace create "CACHE"
```

### tsconfig.json
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "types": ["@cloudflare/workers-types"],
    "strict": true,
    "noEmit": true
  },
  "include": ["src/**/*"]
}
```

### Verify
```bash
cd workers && npm install && wrangler dev
```

---

## Task 2: Type Definitions

### File: `src/types.ts`

```typescript
// Cloudflare bindings
export interface Env {
  CACHE: KVNamespace;
}

// TLE data from Celestrak
export interface TLEData {
  name: string;
  line1: string;
  line2: string;
}

// Satellite position
export interface Position {
  latitude: number;
  longitude: number;
  altitude_km: number;
}

// ISS pass over a location
export interface ISSPass {
  start_time: Date;
  end_time: Date;
  closest_time: Date;
  min_distance: number;
  duration_seconds: number;
  closest_position: Position;
}

// Serialized pass for API response
export interface ISSPassResponse {
  start_time: string;
  end_time: string;
  closest_time: string;
  min_distance_km: number;
  duration_seconds: number;
  time_from_target_hours?: number;
  iss_position: {
    latitude: number;
    longitude: number;
    altitude_km: number;
  };
}

// Astronaut info
export interface Astronaut {
  name: string;
  role?: string;
  agency?: string;
  agency_full?: string;
  profile_image?: string;
  wiki_url?: string;
}

// ISS Expedition
export interface Expedition {
  id: number;
  name: string;
  start: string | null;
  end: string | null;
  url: string;
}

// Astronaut lookup result
export interface AstronautResult {
  astronauts: Astronaut[];
  expedition: string | null;
  note: string | null;
}

// NASA EPIC Earth image
export interface EarthImage {
  url: string;
  full_url: string;
  date: string;
  caption: string;
  is_fallback: boolean;
  centroid?: { lat: number; lon: number };
}

// Space Selfie API request
export interface SpaceSelfieRequest {
  latitude: number;
  longitude: number;
  date: string;
  event_name?: string;
  location_name?: string;
}

// Space Selfie API response
export interface SpaceSelfieResponse {
  event_name: string;
  location_name: string;
  latitude: number;
  longitude: number;
  target_date: string;
  pass_found: boolean;
  pass_details: ISSPassResponse;
  astronauts: Astronaut[];
  expedition: string | null;
  astronaut_note: string | null;
  earth_image: EarthImage;
  cosmic_fact: string;
}

// Pass finding request
export interface FindPassesRequest {
  latitude: number;
  longitude: number;
  start_date: string;
  end_date: string;
  max_distance_km?: number;
}
```

---

## Task 3: Geo Utilities

### File: `src/utils/geo.ts`

```typescript
const EARTH_RADIUS_KM = 6371;

function degreesToRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Calculate distance between two points on Earth using Haversine formula
 * @returns Distance in kilometers
 */
export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const lat1Rad = degreesToRadians(lat1);
  const lon1Rad = degreesToRadians(lon1);
  const lat2Rad = degreesToRadians(lat2);
  const lon2Rad = degreesToRadians(lon2);

  const dlat = lat2Rad - lat1Rad;
  const dlon = lon2Rad - lon1Rad;

  const a =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(lat1Rad) * Math.cos(lat2Rad) * Math.sin(dlon / 2) ** 2;
  const c = 2 * Math.asin(Math.sqrt(a));

  return EARTH_RADIUS_KM * c;
}
```

### Test case
NYC (40.7128, -74.0060) to LA (34.0522, -118.2437) ≈ 3944 km

---

## Task 4: Date Utilities

### File: `src/utils/date.ts`

```typescript
/**
 * Parse a date string to Date object
 * Handles ISO format and common variations
 */
export function parseDate(dateStr: string): Date {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date: ${dateStr}`);
  }
  return date;
}

/**
 * Add hours to a date
 */
export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

/**
 * Add seconds to a date
 */
export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

/**
 * Format date as ISO string
 */
export function formatISO(date: Date): string {
  return date.toISOString();
}

/**
 * Get difference between two dates in hours
 */
export function diffInHours(date1: Date, date2: Date): number {
  return Math.abs(date1.getTime() - date2.getTime()) / (1000 * 60 * 60);
}

/**
 * Get difference between two dates in seconds
 */
export function diffInSeconds(date1: Date, date2: Date): number {
  return Math.abs(date1.getTime() - date2.getTime()) / 1000;
}
```

---

## Task 5: TLE Service

### File: `src/services/tle.ts`

```typescript
import type { Env, TLEData } from '../types';

const TLE_CACHE_KEY = 'iss-tle';
const TLE_CACHE_TTL = 60 * 60; // 1 hour in seconds

const CELESTRAK_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE';
const FALLBACK_URL = 'https://tle.ivanstanojevic.me/api/tle/25544';

const USER_AGENT = 'SpaceSelfie/1.0 (https://spaceselfie.app)';

/**
 * Fetch ISS TLE data with caching
 */
export async function getTLE(env: Env): Promise<TLEData | null> {
  // Check cache first
  const cached = await env.CACHE.get(TLE_CACHE_KEY, 'json');
  if (cached) {
    return cached as TLEData;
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
          
          // Cache the result
          await env.CACHE.put(TLE_CACHE_KEY, JSON.stringify(tle), {
            expirationTtl: TLE_CACHE_TTL,
          });
          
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
      
      await env.CACHE.put(TLE_CACHE_KEY, JSON.stringify(tle), {
        expirationTtl: TLE_CACHE_TTL,
      });
      
      return tle;
    }
  } catch (e) {
    console.error('Fallback TLE fetch failed:', e);
  }

  return null;
}
```

---

## Task 6: Orbital Calculations

### File: `src/services/orbital.ts`

```typescript
import * as satellite from 'satellite.js';
import type { TLEData, Position } from '../types';

/**
 * Create a satellite record from TLE data
 */
export function createSatelliteRecord(tle: TLEData): satellite.SatRec {
  return satellite.twoline2satrec(tle.line1, tle.line2);
}

/**
 * Get satellite position at a specific time
 */
export function getPositionAtTime(satrec: satellite.SatRec, date: Date): Position | null {
  // Propagate satellite position
  const positionAndVelocity = satellite.propagate(satrec, date);
  
  if (typeof positionAndVelocity.position === 'boolean' || !positionAndVelocity.position) {
    return null; // Propagation failed
  }
  
  const positionEci = positionAndVelocity.position;
  
  // Get Greenwich Mean Sidereal Time
  const gmst = satellite.gstime(date);
  
  // Convert ECI to geodetic coordinates (lat/lon/alt)
  const positionGd = satellite.eciToGeodetic(positionEci, gmst);
  
  return {
    latitude: satellite.degreesLat(positionGd.latitude),
    longitude: satellite.degreesLong(positionGd.longitude),
    altitude_km: positionGd.height, // Already in km
  };
}

/**
 * Get current ISS position
 */
export function getCurrentPosition(satrec: satellite.SatRec): Position | null {
  return getPositionAtTime(satrec, new Date());
}
```

---

## Task 7: Pass Finding Service

### File: `src/services/passes.ts`

```typescript
import type { Env, TLEData, Position, ISSPass } from '../types';
import { getTLE } from './tle';
import { createSatelliteRecord, getPositionAtTime } from './orbital';
import { haversineDistance } from '../utils/geo';
import { addSeconds, addHours } from '../utils/date';

const CHECK_INTERVAL_SECONDS = 30;
const DEFAULT_MAX_DISTANCE_KM = 500;

/**
 * Find all ISS passes over a location within a date range
 */
export async function findPassesOverLocation(
  lat: number,
  lon: number,
  startDate: Date,
  endDate: Date,
  maxDistanceKm: number = DEFAULT_MAX_DISTANCE_KM,
  env: Env
): Promise<ISSPass[]> {
  const tle = await getTLE(env);
  if (!tle) {
    return [];
  }

  const satrec = createSatelliteRecord(tle);
  const passes: ISSPass[] = [];
  let currentPass: Partial<ISSPass> | null = null;

  let currentTime = startDate;

  while (currentTime <= endDate) {
    const position = getPositionAtTime(satrec, currentTime);
    
    if (position) {
      const distance = haversineDistance(lat, lon, position.latitude, position.longitude);

      if (distance <= maxDistanceKm) {
        if (currentPass === null) {
          // Start of a new pass
          currentPass = {
            start_time: new Date(currentTime),
            min_distance: distance,
            closest_time: new Date(currentTime),
            closest_position: position,
          };
        } else {
          // Update if closer
          if (distance < currentPass.min_distance!) {
            currentPass.min_distance = distance;
            currentPass.closest_time = new Date(currentTime);
            currentPass.closest_position = position;
          }
        }
      } else {
        if (currentPass !== null) {
          // End of pass
          const endTime = addSeconds(currentTime, -CHECK_INTERVAL_SECONDS);
          currentPass.end_time = endTime;
          currentPass.duration_seconds =
            (endTime.getTime() - currentPass.start_time!.getTime()) / 1000;
          passes.push(currentPass as ISSPass);
          currentPass = null;
        }
      }
    }

    currentTime = addSeconds(currentTime, CHECK_INTERVAL_SECONDS);
  }

  // Handle pass that extends to end of range
  if (currentPass !== null) {
    currentPass.end_time = endDate;
    currentPass.duration_seconds =
      (endDate.getTime() - currentPass.start_time!.getTime()) / 1000;
    passes.push(currentPass as ISSPass);
  }

  return passes;
}

/**
 * Find the closest ISS pass to a specific date/time
 */
export async function findClosestPass(
  lat: number,
  lon: number,
  targetDate: Date,
  env: Env
): Promise<ISSPass | null> {
  // Search within ±12 hours
  let startDate = addHours(targetDate, -12);
  let endDate = addHours(targetDate, 12);

  let passes = await findPassesOverLocation(lat, lon, startDate, endDate, DEFAULT_MAX_DISTANCE_KM, env);

  if (passes.length === 0) {
    // Expand search to ±24 hours
    startDate = addHours(targetDate, -24);
    endDate = addHours(targetDate, 24);
    passes = await findPassesOverLocation(lat, lon, startDate, endDate, DEFAULT_MAX_DISTANCE_KM, env);
  }

  if (passes.length === 0) {
    return null;
  }

  // Find pass closest in time to target
  return passes.reduce((closest, pass) => {
    const closestDiff = Math.abs(closest.closest_time.getTime() - targetDate.getTime());
    const passDiff = Math.abs(pass.closest_time.getTime() - targetDate.getTime());
    return passDiff < closestDiff ? pass : closest;
  });
}
```

---

## Task 8: Astronaut Service

### File: `src/services/astronauts.ts`

```typescript
import type { Env, Astronaut, Expedition, AstronautResult } from '../types';

const EXPEDITIONS_CACHE_KEY = 'iss-expeditions';
const EXPEDITIONS_CACHE_TTL = 60 * 60 * 24; // 24 hours

const OPEN_NOTIFY_URL = 'http://api.open-notify.org/astros.json';
const SPACE_DEVS_URL = 'https://lldev.thespacedevs.com/2.2.0/expedition/?search=Expedition&limit=100';

// ISS first occupied on November 2, 2000
const ISS_START_DATE = new Date('2000-11-02T00:00:00Z');

/**
 * Fetch current astronauts from Open Notify
 */
export async function getCurrentAstronauts(): Promise<Astronaut[]> {
  try {
    const response = await fetch(OPEN_NOTIFY_URL);
    if (!response.ok) return [];
    
    const data = await response.json() as { people?: Array<{ name: string; craft: string }> };
    return (data.people || [])
      .filter(p => p.craft === 'ISS')
      .map(p => ({ name: p.name }));
  } catch {
    return [];
  }
}

/**
 * Fetch all ISS expeditions with caching
 */
async function getExpeditions(env: Env): Promise<Expedition[]> {
  // Check cache
  const cached = await env.CACHE.get(EXPEDITIONS_CACHE_KEY, 'json');
  if (cached) {
    return cached as Expedition[];
  }

  const expeditions: Expedition[] = [];
  let url: string | null = SPACE_DEVS_URL;

  try {
    while (url) {
      const response = await fetch(url);
      if (!response.ok) break;
      
      const data = await response.json() as {
        results: Array<{
          id: number;
          name: string;
          start?: string;
          end?: string;
          url: string;
          spacestation?: { id: number };
        }>;
        next?: string;
      };

      for (const exp of data.results) {
        // Only include ISS expeditions (spacestation id = 4)
        if (exp.spacestation?.id === 4) {
          expeditions.push({
            id: exp.id,
            name: exp.name,
            start: exp.start || null,
            end: exp.end || null,
            url: exp.url,
          });
        }
      }

      url = data.next || null;
    }

    // Cache results
    if (expeditions.length > 0) {
      await env.CACHE.put(EXPEDITIONS_CACHE_KEY, JSON.stringify(expeditions), {
        expirationTtl: EXPEDITIONS_CACHE_TTL,
      });
    }
  } catch (e) {
    console.error('Error fetching expeditions:', e);
  }

  return expeditions;
}

/**
 * Get astronauts who were aboard ISS on a specific date
 */
export async function getAstronautsForDate(
  targetDate: Date,
  env: Env
): Promise<AstronautResult> {
  // Check if before ISS occupation
  if (targetDate < ISS_START_DATE) {
    return {
      astronauts: [],
      expedition: null,
      note: `The ISS was not yet occupied on ${targetDate.toISOString().split('T')[0]}. First crew arrived November 2, 2000.`,
    };
  }

  // Check if future date
  const now = new Date();
  if (targetDate > now) {
    const current = await getCurrentAstronauts();
    return {
      astronauts: current,
      expedition: 'Current',
      note: 'Showing current ISS crew for future date.',
    };
  }

  // Get expeditions
  const expeditions = await getExpeditions(env);

  // Find matching expedition(s)
  const matching: Expedition[] = [];
  for (const exp of expeditions) {
    if (!exp.start) continue;
    
    const start = new Date(exp.start);
    const end = exp.end ? new Date(exp.end) : now;

    if (start <= targetDate && targetDate <= end) {
      matching.push(exp);
    }
  }

  if (matching.length === 0) {
    const current = await getCurrentAstronauts();
    return {
      astronauts: current,
      expedition: null,
      note: 'Could not find historical expedition data for this date.',
    };
  }

  // Fetch crew details for matching expedition(s)
  const allAstronauts: Astronaut[] = [];
  const expeditionNames: string[] = [];

  for (const exp of matching) {
    try {
      const response = await fetch(exp.url);
      if (!response.ok) continue;
      
      const data = await response.json() as {
        name: string;
        crew: Array<{
          astronaut: {
            name: string;
            url?: string;
            agency?: { abbrev?: string; name?: string };
            profile_image?: string;
          };
          role?: { role?: string };
        }>;
      };

      expeditionNames.push(data.name);

      for (const crewMember of data.crew || []) {
        const astro = crewMember.astronaut;
        const astronautData: Astronaut = {
          name: astro.name || '',
          role: crewMember.role?.role,
          agency: astro.agency?.abbrev || astro.agency?.name,
          agency_full: astro.agency?.name,
          profile_image: astro.profile_image,
          wiki_url: astro.name
            ? `https://en.wikipedia.org/wiki/${astro.name.replace(/ /g, '_')}`
            : undefined,
        };
        allAstronauts.push(astronautData);
      }
    } catch (e) {
      console.error('Error fetching expedition details:', e);
    }
  }

  // Remove duplicates by name
  const seen = new Set<string>();
  const uniqueAstronauts = allAstronauts.filter(a => {
    if (!a.name || seen.has(a.name)) return false;
    seen.add(a.name);
    return true;
  });

  return {
    astronauts: uniqueAstronauts,
    expedition: expeditionNames.length > 0 ? expeditionNames.join(', ') : null,
    note: null,
  };
}
```

---

## Task 9: Earth Image Service

### File: `src/services/earth-image.ts`

```typescript
import type { EarthImage } from '../types';
import { addHours } from '../utils/date';

const EPIC_API_BASE = 'https://epic.gsfc.nasa.gov/api/natural/date';
const EPIC_ARCHIVE_BASE = 'https://epic.gsfc.nasa.gov/archive/natural';

// EPIC data starts from June 2015
const EPIC_START_DATE = new Date('2015-06-13');

const FALLBACK_IMAGE: EarthImage = {
  url: 'https://epic.gsfc.nasa.gov/archive/natural/2024/01/01/thumbs/epic_1b_20240101005515.jpg',
  full_url: 'https://epic.gsfc.nasa.gov/archive/natural/2024/01/01/png/epic_1b_20240101005515.png',
  date: '2024-01-01',
  caption: 'Earth from space (NASA EPIC Camera)',
  is_fallback: true,
};

function formatDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

function formatDateParts(date: Date): { year: string; month: string; day: string } {
  const iso = date.toISOString();
  return {
    year: iso.slice(0, 4),
    month: iso.slice(5, 7),
    day: iso.slice(8, 10),
  };
}

/**
 * Fetch Earth image from NASA EPIC for a specific date
 */
export async function getEarthImageForDate(targetDate: Date): Promise<EarthImage> {
  // Handle dates before EPIC existed
  if (targetDate < EPIC_START_DATE) {
    return {
      url: 'https://epic.gsfc.nasa.gov/archive/natural/2015/06/13/thumbs/epic_1b_20150613110250.jpg',
      full_url: 'https://epic.gsfc.nasa.gov/archive/natural/2015/06/13/png/epic_1b_20150613110250.png',
      date: '2015-06-13',
      caption: `Earth from space (first EPIC image, June 13, 2015). Your date (${formatDate(targetDate)}) predates the EPIC camera.`,
      is_fallback: true,
    };
  }

  // Handle future dates - use yesterday
  const now = new Date();
  let searchDate = targetDate;
  if (searchDate > now) {
    searchDate = addHours(now, -24);
  }

  // Try target date and up to 7 days back
  for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
    const tryDate = new Date(searchDate.getTime() - dayOffset * 24 * 60 * 60 * 1000);
    const dateStr = formatDate(tryDate);

    try {
      const response = await fetch(`${EPIC_API_BASE}/${dateStr}`);
      
      if (response.ok) {
        const data = await response.json() as Array<{
          image: string;
          date: string;
          centroid_coordinates?: { lat: number; lon: number };
        }>;
        
        if (data && data.length > 0) {
          const item = data[0];
          const { year, month, day } = formatDateParts(tryDate);
          
          const thumbUrl = `${EPIC_ARCHIVE_BASE}/${year}/${month}/${day}/thumbs/${item.image}.jpg`;
          const fullUrl = `${EPIC_ARCHIVE_BASE}/${year}/${month}/${day}/png/${item.image}.png`;
          
          const caption = dayOffset === 0
            ? `Earth from space on ${tryDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} — the day of your special moment`
            : `Earth from space on ${tryDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} (nearest available to your date)`;

          return {
            url: thumbUrl,
            full_url: fullUrl,
            date: dateStr,
            caption,
            is_fallback: dayOffset > 0,
            centroid: item.centroid_coordinates,
          };
        }
      }
    } catch (e) {
      console.error(`Error fetching EPIC data for ${dateStr}:`, e);
    }
  }

  return FALLBACK_IMAGE;
}
```

---

## Task 10: API Routes

### File: `src/index.ts`

```typescript
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './types';

import { healthRoute } from './routes/health';
import { issRoute } from './routes/iss';
import { passesRoute } from './routes/passes';
import { spaceSelfieRoute } from './routes/spaceselfie';
import { proxyRoute } from './routes/proxy';

const app = new Hono<{ Bindings: Env }>();

// Enable CORS
app.use('*', cors());

// Mount API routes
app.route('/api', healthRoute);
app.route('/api', issRoute);
app.route('/api', passesRoute);
app.route('/api', spaceSelfieRoute);
app.route('/api', proxyRoute);

export default app;
```

### File: `src/routes/health.ts`

```typescript
import { Hono } from 'hono';

export const healthRoute = new Hono();

healthRoute.get('/health', (c) => {
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});
```

### File: `src/routes/iss.ts`

```typescript
import { Hono } from 'hono';
import type { Env } from '../types';
import { getTLE } from '../services/tle';
import { createSatelliteRecord, getCurrentPosition } from '../services/orbital';
import { getCurrentAstronauts } from '../services/astronauts';

export const issRoute = new Hono<{ Bindings: Env }>();

issRoute.get('/iss/current', async (c) => {
  const tle = await getTLE(c.env);
  if (!tle) {
    return c.json({ error: 'Could not fetch ISS data' }, 500);
  }

  const satrec = createSatelliteRecord(tle);
  const position = getCurrentPosition(satrec);
  
  if (!position) {
    return c.json({ error: 'Could not calculate ISS position' }, 500);
  }

  const astronauts = await getCurrentAstronauts();

  return c.json({
    timestamp: new Date().toISOString(),
    position,
    astronauts,
    astronaut_count: astronauts.length,
  });
});
```

### File: `src/routes/passes.ts`

```typescript
import { Hono } from 'hono';
import type { Env, FindPassesRequest } from '../types';
import { findPassesOverLocation } from '../services/passes';
import { parseDate } from '../utils/date';

export const passesRoute = new Hono<{ Bindings: Env }>();

passesRoute.post('/passes/find', async (c) => {
  const body = await c.req.json<FindPassesRequest>();
  
  const { latitude, longitude, start_date, end_date, max_distance_km = 500 } = body;

  if (!latitude || !longitude || !start_date || !end_date) {
    return c.json({ error: 'Missing required fields' }, 400);
  }

  try {
    const startDate = parseDate(start_date);
    const endDate = parseDate(end_date);

    // Limit to 7 days
    const daysDiff = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
    if (daysDiff > 7) {
      return c.json({ error: 'Date range cannot exceed 7 days' }, 400);
    }

    const passes = await findPassesOverLocation(
      latitude,
      longitude,
      startDate,
      endDate,
      max_distance_km,
      c.env
    );

    return c.json({
      location: { latitude, longitude },
      search_range: { start: start_date, end: end_date },
      max_distance_km,
      passes_found: passes.length,
      passes: passes.map(p => ({
        start_time: p.start_time.toISOString(),
        end_time: p.end_time.toISOString(),
        closest_time: p.closest_time.toISOString(),
        min_distance_km: Math.round(p.min_distance * 100) / 100,
        duration_seconds: Math.round(p.duration_seconds * 10) / 10,
        closest_position: {
          latitude: Math.round(p.closest_position.latitude * 10000) / 10000,
          longitude: Math.round(p.closest_position.longitude * 10000) / 10000,
          altitude_km: Math.round(p.closest_position.altitude_km * 100) / 100,
        },
      })),
    });
  } catch (e) {
    return c.json({ error: String(e) }, 500);
  }
});
```

### File: `src/routes/spaceselfie.ts`

```typescript
import { Hono } from 'hono';
import type { Env, SpaceSelfieRequest } from '../types';
import { findClosestPass } from '../services/passes';
import { getAstronautsForDate } from '../services/astronauts';
import { getEarthImageForDate } from '../services/earth-image';
import { generateCosmicFact } from '../services/cosmic-fact';
import { parseDate, diffInHours } from '../utils/date';

export const spaceSelfieRoute = new Hono<{ Bindings: Env }>();

spaceSelfieRoute.post('/spaceselfie/generate', async (c) => {
  const body = await c.req.json<SpaceSelfieRequest>();
  
  const {
    latitude,
    longitude,
    date,
    event_name = 'Special Moment',
    location_name = '',
  } = body;

  if (!latitude || !longitude || !date) {
    return c.json({ error: 'Missing required fields: latitude, longitude, date' }, 400);
  }

  try {
    const targetDate = parseDate(date);

    // Find closest pass
    const closestPass = await findClosestPass(latitude, longitude, targetDate, c.env);

    if (!closestPass) {
      return c.json({
        error: 'No ISS passes found near this location and time. Try a different date or expand your search.',
        suggestion: 'The ISS orbits at 51.6° inclination, so locations between 51.6°N and 51.6°S have the best coverage.',
      }, 404);
    }

    // Get astronauts for the date
    const astronautData = await getAstronautsForDate(targetDate, c.env);

    // Get Earth image
    const earthImage = await getEarthImageForDate(targetDate);

    // Calculate time difference
    const timeFromTargetHours = diffInHours(closestPass.closest_time, targetDate);

    return c.json({
      event_name,
      location_name,
      latitude,
      longitude,
      target_date: targetDate.toISOString(),
      pass_found: true,
      pass_details: {
        start_time: closestPass.start_time.toISOString(),
        end_time: closestPass.end_time.toISOString(),
        closest_time: closestPass.closest_time.toISOString(),
        min_distance_km: Math.round(closestPass.min_distance * 100) / 100,
        duration_seconds: Math.round(closestPass.duration_seconds * 10) / 10,
        time_from_target_hours: Math.round(timeFromTargetHours * 100) / 100,
        iss_position: {
          latitude: Math.round(closestPass.closest_position.latitude * 10000) / 10000,
          longitude: Math.round(closestPass.closest_position.longitude * 10000) / 10000,
          altitude_km: Math.round(closestPass.closest_position.altitude_km * 100) / 100,
        },
      },
      astronauts: astronautData.astronauts,
      expedition: astronautData.expedition,
      astronaut_note: astronautData.note,
      earth_image: earthImage,
      cosmic_fact: generateCosmicFact(closestPass),
    });
  } catch (e) {
    console.error('Error generating space selfie:', e);
    return c.json({ error: String(e) }, 500);
  }
});
```

### File: `src/routes/proxy.ts`

```typescript
import { Hono } from 'hono';

export const proxyRoute = new Hono();

const ALLOWED_DOMAINS = ['epic.gsfc.nasa.gov'];

proxyRoute.get('/proxy/image', async (c) => {
  const url = c.req.query('url');
  
  if (!url) {
    return c.json({ error: 'Missing url parameter' }, 400);
  }

  try {
    const parsed = new URL(url);
    if (!ALLOWED_DOMAINS.includes(parsed.hostname)) {
      return c.json({ error: 'Domain not allowed' }, 403);
    }

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'SpaceSelfie/1.0 (https://spaceselfie.app)',
      },
    });

    if (!response.ok) {
      return c.json({ error: `Failed to fetch image: ${response.status}` }, response.status);
    }

    const contentType = response.headers.get('Content-Type') || 'image/jpeg';
    const imageData = await response.arrayBuffer();

    return new Response(imageData, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (e) {
    console.error('Error proxying image:', e);
    return c.json({ error: String(e) }, 500);
  }
});
```

---

## Task 11: Cosmic Fact Generator

### File: `src/services/cosmic-fact.ts`

```typescript
import type { ISSPass } from '../types';

const ISS_SPEED_KMH = 27600;

/**
 * Generate an interesting fact about an ISS pass
 */
export function generateCosmicFact(pass: ISSPass): string {
  const distance = pass.min_distance;
  const duration = pass.duration_seconds;
  const altitude = pass.closest_position.altitude_km;

  // Distance facts
  if (distance < 50) {
    return `The ISS passed almost directly overhead - within ${distance.toFixed(1)} km!`;
  }
  if (distance < 200) {
    return `The ISS was close enough that astronauts could theoretically see your location!`;
  }

  // Duration fact
  if (duration > 300) {
    return `This was a long pass - the ISS was in your sky for ${(duration / 60).toFixed(1)} minutes.`;
  }

  // Speed fact
  return `The ISS was traveling at ${ISS_SPEED_KMH.toLocaleString()} km/h - fast enough to circle Earth in 90 minutes.`;
}
```

---

## Task 12: Frontend Update & Deploy

### Copy frontend files to `workers/public/`

1. Copy `index.html` → `workers/public/index.html`
2. Copy `app.js` → `workers/public/app.js` with this change:

```javascript
// Change this line at the top of app.js:
// FROM:
const API_BASE = window.location.port === '5050' ? 'http://localhost:5050/api' : '/api';

// TO (simpler - Workers serves everything):
const API_BASE = '/api';
```

### Create KV namespace

```bash
cd workers
wrangler kv:namespace create "CACHE"
```

Copy the output ID into `wrangler.toml`:
```toml
[[kv_namespaces]]
binding = "CACHE"
id = "your-namespace-id-here"
```

### Test locally

```bash
npm run dev
# Open http://localhost:8787
```

### Deploy

```bash
npm run deploy
```

### Verify deployment

- [ ] Visit `https://space-selfie.<subdomain>.workers.dev`
- [ ] Check ISS tracker updates
- [ ] Submit form for Eiffel Tower + today
- [ ] Verify astronaut list loads
- [ ] Verify Earth image loads
- [ ] Test download button
- [ ] Test Twitter share

---

## Done! 🚀
