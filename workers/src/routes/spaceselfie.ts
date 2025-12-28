import { Hono } from 'hono';
import type { SpaceSelfieRequest } from '../types';
import { findClosestPass } from '../services/passes';
import { getAstronautsForDate } from '../services/astronauts';
import { getEarthImageForDate } from '../services/earth-image';
import { generateCosmicFact } from '../services/cosmic-fact';
import { parseDate, diffInHours } from '../utils/date';

export const spaceSelfieRoute = new Hono();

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
    const closestPass = await findClosestPass(latitude, longitude, targetDate);

    if (!closestPass) {
      return c.json({
        error: 'No ISS passes found near this location and time. Try a different date or expand your search.',
        suggestion: 'The ISS orbits at 51.6° inclination, so locations between 51.6°N and 51.6°S have the best coverage.',
      }, 404);
    }

    // Get astronauts for the date
    const astronautData = await getAstronautsForDate(targetDate);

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
