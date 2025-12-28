// Cloudflare bindings (no KV - using in-memory cache)
export interface Env {
  ENVIRONMENT?: string;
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
