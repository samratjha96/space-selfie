import type { ISSPass } from '../types';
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
  maxDistanceKm: number = DEFAULT_MAX_DISTANCE_KM
): Promise<ISSPass[]> {
  const tle = await getTLE();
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
  targetDate: Date
): Promise<ISSPass | null> {
  // Search within ±12 hours
  let startDate = addHours(targetDate, -12);
  let endDate = addHours(targetDate, 12);

  let passes = await findPassesOverLocation(lat, lon, startDate, endDate, DEFAULT_MAX_DISTANCE_KM);

  if (passes.length === 0) {
    // Expand search to ±24 hours
    startDate = addHours(targetDate, -24);
    endDate = addHours(targetDate, 24);
    passes = await findPassesOverLocation(lat, lon, startDate, endDate, DEFAULT_MAX_DISTANCE_KM);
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
