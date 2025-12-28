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
