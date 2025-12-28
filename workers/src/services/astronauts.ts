import type { Astronaut, Expedition, AstronautResult } from '../types';
import { cacheGet, cacheSet } from '../utils/cache';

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
 * Fetch all ISS expeditions with in-memory caching
 */
async function getExpeditions(): Promise<Expedition[]> {
  // Check cache
  const cached = cacheGet<Expedition[]>(EXPEDITIONS_CACHE_KEY);
  if (cached) {
    return cached;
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

    // Cache results in memory
    if (expeditions.length > 0) {
      cacheSet(EXPEDITIONS_CACHE_KEY, expeditions, EXPEDITIONS_CACHE_TTL);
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
  targetDate: Date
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
  const expeditions = await getExpeditions();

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
