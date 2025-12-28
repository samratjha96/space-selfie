# Space Selfie - Cloudflare Workers Implementation Plan

## Overview

Rewrite the Python Flask backend to TypeScript for Cloudflare Workers deployment.
The frontend (HTML/JS) remains largely unchanged, just needs API_BASE URL update.

**Total Estimated Tasks: 12**
**Estimated Time: 2-3 hours**

---

## Architecture

```
workers/
├── src/
│   ├── index.ts              # Main entry point, Hono app setup
│   ├── routes/
│   │   ├── health.ts         # GET /api/health
│   │   ├── iss.ts            # GET /api/iss/current
│   │   ├── passes.ts         # POST /api/passes/find
│   │   ├── spaceselfie.ts    # POST /api/spaceselfie/generate
│   │   └── proxy.ts          # GET /api/proxy/image
│   ├── services/
│   │   ├── tle.ts            # TLE fetching and caching
│   │   ├── orbital.ts        # SGP4 propagation, position calculation
│   │   ├── passes.ts         # Pass finding logic
│   │   ├── astronauts.ts     # Astronaut/expedition data
│   │   └── earth-image.ts    # NASA EPIC image fetching
│   ├── utils/
│   │   ├── geo.ts            # Haversine distance, coordinate utils
│   │   ├── date.ts           # Date parsing and formatting
│   │   └── cache.ts          # KV cache wrapper
│   └── types.ts              # TypeScript interfaces
├── public/                   # Static frontend files
│   ├── index.html
│   └── app.js
├── wrangler.toml
├── package.json
└── tsconfig.json
```

---

## Task Breakdown

### Phase 1: Project Setup (Tasks 1-2)

#### Task 1: Initialize Workers Project Structure
**File:** `workers/` directory setup
**What:**
- Create directory structure as shown above
- Set up `package.json` with dependencies:
  - `hono` (routing framework)
  - `satellite.js` (SGP4 orbital calculations)
  - `@cloudflare/workers-types`
  - `wrangler`
  - `typescript`
- Configure `tsconfig.json`
- Configure `wrangler.toml` with KV namespace binding

**Acceptance:** Can run `npm install` and `wrangler dev` without errors

---

#### Task 2: Create Type Definitions
**File:** `src/types.ts`
**What:** Define TypeScript interfaces for:
- `TLEData` - TLE record (name, line1, line2)
- `Position` - Satellite position (latitude, longitude, altitude_km)
- `ISSPass` - Pass details (start_time, end_time, closest_time, min_distance, etc.)
- `Astronaut` - Crew member info
- `Expedition` - ISS expedition
- `EarthImage` - NASA EPIC image data
- `SpaceSelfieResult` - Full API response
- `Env` - Cloudflare bindings (KV namespace)

**Acceptance:** All types compile without errors

---

### Phase 2: Utility Functions (Tasks 3-4)

#### Task 3: Implement Geo Utilities
**File:** `src/utils/geo.ts`
**What:**
- `haversineDistance(lat1, lon1, lat2, lon2)` - Distance in km between two points
- `degreesToRadians(degrees)` - Helper function

**Python reference:**
```python
def haversine_distance(lat1, lon1, lat2, lon2):
    R = 6371  # Earth's radius in km
    lat1, lon1, lat2, lon2 = map(math.radians, [lat1, lon1, lat2, lon2])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = math.sin(dlat/2)**2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon/2)**2
    c = 2 * math.asin(math.sqrt(a))
    return R * c
```

**Acceptance:** Unit test passes for known distances (e.g., NYC to LA ≈ 3944 km)

---

#### Task 4: Implement Date Utilities
**File:** `src/utils/date.ts`
**What:**
- `parseDate(dateStr: string)` - Parse ISO or flexible date strings to Date
- `addHours(date: Date, hours: number)` - Add/subtract hours
- `addSeconds(date: Date, seconds: number)` - Add/subtract seconds
- `formatISO(date: Date)` - Format to ISO string

**Acceptance:** Can parse "2024-06-15T14:30:00" and "2024-06-15" correctly

---

### Phase 3: Core Services (Tasks 5-8)

#### Task 5: Implement TLE Service
**File:** `src/services/tle.ts`
**What:**
- `getTLE(env: Env)` - Fetch ISS TLE with caching
  - Check KV cache first (1 hour TTL)
  - Try Celestrak primary source
  - Fallback to tle.ivanstanojevic.me
  - Store in KV cache on success

**Python reference:** `get_iss_tle()` function

**API endpoints:**
- Primary: `https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE`
- Fallback: `https://tle.ivanstanojevic.me/api/tle/25544`

**Acceptance:** Returns valid TLE data, caches correctly

---

#### Task 6: Implement Orbital Calculations Service
**File:** `src/services/orbital.ts`
**What:**
- `createSatelliteRecord(tle: TLEData)` - Create satellite.js satrec from TLE
- `getPositionAtTime(satrec, date: Date)` - Get lat/lon/alt at specific time
  - Use `propagate()` from satellite.js
  - Convert ECI to geodetic coordinates
  - Return Position object

**Key satellite.js functions to use:**
```typescript
import { 
  twoline2satrec,    // Parse TLE
  propagate,          // Get position at time
  gstime,             // Greenwich sidereal time
  eciToGeodetic,      // Convert ECI to lat/lon
  degreesLat,         // Convert radians to degrees
  degreesLong 
} from 'satellite.js';
```

**Python reference:** `calculate_iss_position()` function

**Acceptance:** Position matches Python output for same TLE + time (within 0.01°)

---

#### Task 7: Implement Pass Finding Service
**File:** `src/services/passes.ts`
**What:**
- `findPassesOverLocation(lat, lon, startDate, endDate, maxDistanceKm, env)` 
  - Get TLE data
  - Loop through time range in 30-second intervals
  - Track when ISS enters/exits maxDistanceKm radius
  - Record pass details (start, end, closest approach)
  
- `findClosestPass(lat, lon, targetDate, env)`
  - Search ±12 hours from target
  - Expand to ±24 hours if no passes found
  - Return pass closest in time to target

**Python reference:** `find_passes_over_location()` and `find_closest_pass()`

**Acceptance:** Finds same passes as Python implementation for test case

---

#### Task 8: Implement Astronaut Service
**File:** `src/services/astronauts.ts`
**What:**
- `getCurrentAstronauts()` - Fetch from Open Notify API
- `getExpeditions(env: Env)` - Fetch ISS expeditions with caching (24hr)
- `getAstronautsForDate(targetDate, env)` 
  - Check if date is before ISS occupation (Nov 2, 2000)
  - Check if date is in future (use current crew)
  - Find matching expedition(s) for date
  - Fetch crew details from Space Devs API

**API endpoints:**
- Current: `http://api.open-notify.org/astros.json`
- Expeditions: `https://lldev.thespacedevs.com/2.2.0/expedition/?search=Expedition&limit=100`

**Python reference:** `get_astronauts()`, `get_iss_expeditions()`, `get_astronauts_for_date()`

**Acceptance:** Returns correct expedition for historical date

---

### Phase 4: Additional Services (Task 9)

#### Task 9: Implement Earth Image Service
**File:** `src/services/earth-image.ts`
**What:**
- `getEarthImageForDate(targetDate)` 
  - Handle dates before EPIC (June 13, 2015) - return fallback
  - Handle future dates - use yesterday
  - Try target date, then up to 7 days back
  - Return thumbnail URL, full URL, caption

**API endpoint:** `https://epic.gsfc.nasa.gov/api/natural/date/{YYYY-MM-DD}`

**Python reference:** `get_earth_image_for_date()`

**Acceptance:** Returns valid NASA EPIC image URLs

---

### Phase 5: API Routes (Tasks 10-11)

#### Task 10: Implement API Routes
**Files:** `src/routes/*.ts` and `src/index.ts`
**What:**

**`src/index.ts`** - Main Hono app:
```typescript
import { Hono } from 'hono';
import { cors } from 'hono/cors';
// Import routes...

const app = new Hono<{ Bindings: Env }>();
app.use('*', cors());
// Mount routes...
export default app;
```

**Routes to implement:**

1. `GET /api/health` → `{ status: 'ok', timestamp: ISO }`

2. `GET /api/iss/current` → Current ISS position + astronauts
   - Get TLE, calculate current position
   - Fetch current astronauts
   - Return position + crew

3. `POST /api/passes/find` → Find passes in date range
   - Parse request body (lat, lon, start_date, end_date, max_distance_km)
   - Validate (max 7 days range)
   - Return list of passes

4. `POST /api/spaceselfie/generate` → Main endpoint
   - Parse request (lat, lon, date, event_name, location_name)
   - Find closest pass
   - Get astronauts for date
   - Get Earth image for date
   - Generate cosmic fact
   - Return full result

5. `GET /api/proxy/image` → Proxy NASA images for CORS
   - Validate domain (only epic.gsfc.nasa.gov)
   - Fetch and return image with CORS headers

**Acceptance:** All endpoints return correct responses matching Python API

---

#### Task 11: Implement Cosmic Fact Generator
**File:** `src/services/cosmic-fact.ts` (or inline in spaceselfie route)
**What:**
- `generateCosmicFact(passData)` - Generate fun fact based on pass
  - Distance-based facts (< 50km, < 200km)
  - Speed fact (27,600 km/h)
  - Duration fact (> 5 minutes)
  - Altitude fact

**Python reference:** `generate_cosmic_fact()`

**Acceptance:** Returns appropriate fact string

---

### Phase 6: Frontend & Deployment (Task 12)

#### Task 12: Update Frontend and Deploy
**Files:** `workers/public/index.html`, `workers/public/app.js`
**What:**
1. Copy `index.html` to `workers/public/`
2. Copy `app.js` to `workers/public/` with modifications:
   - Change `API_BASE` to use relative path `/api` (Workers serves both)
   - Remove server-side image generation call (keep html2canvas)

3. Update `wrangler.toml`:
   - Create KV namespace: `wrangler kv:namespace create "CACHE"`
   - Add namespace ID to config

4. Test locally: `npm run dev`

5. Deploy: `npm run deploy`

**Acceptance:** 
- App works at `https://space-selfie.<your-subdomain>.workers.dev`
- All features functional
- Response times < 2 seconds

---

## Removed Features

### Server-side Image Generation (`/api/spaceselfie/report-image`)
**Reason:** Not supported in Workers, and frontend already uses `html2canvas` for this.
**Impact:** None - feature is redundant.

---

## Testing Checklist

After implementation, verify:

- [ ] Health endpoint returns 200
- [ ] Current ISS position updates
- [ ] Pass finding works for Eiffel Tower + today's date
- [ ] Historical date (e.g., 2020-01-01) returns correct expedition
- [ ] Earth image loads from NASA EPIC
- [ ] Image proxy works for CORS
- [ ] Download button works (html2canvas)
- [ ] Twitter share works
- [ ] Response times acceptable (< 3s for spaceselfie/generate)

---

## Deployment Commands

```bash
cd workers

# Install dependencies
npm install

# Create KV namespace (run once)
wrangler kv:namespace create "CACHE"
# Copy the ID to wrangler.toml

# Local development
npm run dev

# Deploy to Cloudflare
npm run deploy

# View logs
npm run tail
```

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| satellite.js accuracy differs from Skyfield | Test with known TLE + time, compare results |
| KV cold start latency | Use cache-aside pattern, TLE rarely changes |
| External API rate limits | Aggressive caching (1hr TLE, 24hr expeditions) |
| NASA EPIC downtime | Fallback images already implemented |
| Workers CPU limits (50ms) | Pass finding is O(n) but n is small (30s intervals × 24hrs = 2880 iterations) |

---

## Success Criteria

1. **Functional parity** with Python backend (except image generation)
2. **Single deployment** - frontend + API on same Workers instance
3. **No external backend** - fully serverless
4. **Response times** - P95 < 3 seconds
5. **Cost** - Within Workers free tier (100k requests/day)
