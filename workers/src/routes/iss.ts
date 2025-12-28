import { Hono } from 'hono';
import { getTLE } from '../services/tle';
import { createSatelliteRecord, getCurrentPosition } from '../services/orbital';
import { getCurrentAstronauts } from '../services/astronauts';

export const issRoute = new Hono();

issRoute.get('/iss/current', async (c) => {
  const tle = await getTLE();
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
