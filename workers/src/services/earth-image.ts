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
