import { Hono } from 'hono';
import type { FindPassesRequest } from '../types';
import { findPassesOverLocation } from '../services/passes';
import { parseDate } from '../utils/date';

export const passesRoute = new Hono();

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
      max_distance_km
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
