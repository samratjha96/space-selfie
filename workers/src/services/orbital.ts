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
