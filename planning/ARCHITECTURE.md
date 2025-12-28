# Space Selfie - Cloudflare Workers Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                    Cloudflare Workers Edge                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌──────────────┐    ┌──────────────────────────────────────────┐  │
│  │              │    │              Hono Router                  │  │
│  │   Static     │    │                                          │  │
│  │   Assets     │    │  /api/health ──────► healthRoute         │  │
│  │              │    │  /api/iss/current ─► issRoute            │  │
│  │  index.html  │    │  /api/passes/find ─► passesRoute         │  │
│  │  app.js      │    │  /api/spaceselfie/* ► spaceSelfieRoute   │  │
│  │              │    │  /api/proxy/image ─► proxyRoute          │  │
│  └──────────────┘    └──────────────────────────────────────────┘  │
│         │                              │                            │
│         │                              ▼                            │
│         │            ┌──────────────────────────────────────┐      │
│         │            │           Services Layer              │      │
│         │            │                                       │      │
│         │            │  tle.ts ──────► TLE fetching         │      │
│         │            │  orbital.ts ──► SGP4 calculations    │      │
│         │            │  passes.ts ───► Pass finding         │      │
│         │            │  astronauts.ts► Crew data            │      │
│         │            │  earth-image.ts► NASA EPIC           │      │
│         │            │  cosmic-fact.ts► Fun facts           │      │
│         │            └──────────────────────────────────────┘      │
│         │                              │                            │
│         │                              ▼                            │
│         │            ┌──────────────────────────────────────┐      │
│         │            │         Cloudflare KV Cache           │      │
│         │            │                                       │      │
│         │            │  iss-tle ────────► 1 hour TTL        │      │
│         │            │  iss-expeditions ► 24 hour TTL       │      │
│         │            └──────────────────────────────────────┘      │
│         │                                                          │
└─────────┼──────────────────────────────────────────────────────────┘
          │
          ▼
    ┌───────────┐
    │  Browser  │
    │           │
    │  - Form   │
    │  - Map    │
    │  - html2  │
    │    canvas │
    └───────────┘
```

## Data Flow

### 1. Space Selfie Generation

```
User submits form
       │
       ▼
POST /api/spaceselfie/generate
       │
       ├──► getTLE(env) ───────────────────────┐
       │         │                              │
       │         ▼                              ▼
       │    Check KV cache ──miss──► Fetch Celestrak
       │         │                              │
       │        hit                         success
       │         │                              │
       │         ▼                              ▼
       │    Return TLE ◄──────────────── Store in KV
       │         │
       │         ▼
       ├──► createSatelliteRecord(tle)
       │         │
       │         ▼
       ├──► findClosestPass(lat, lon, date)
       │         │
       │         ▼ (loop every 30s for ±12-24 hours)
       │    getPositionAtTime(satrec, time)
       │         │
       │         ▼
       │    Calculate haversine distance
       │         │
       │         ▼
       │    Track closest approach
       │         │
       │         ▼
       ├──► getAstronautsForDate(date, env)
       │         │
       │         ▼
       │    Fetch expeditions (cached 24hr)
       │         │
       │         ▼
       │    Match date to expedition
       │         │
       │         ▼
       ├──► getEarthImageForDate(date)
       │         │
       │         ▼
       │    Query NASA EPIC API
       │         │
       │         ▼
       ├──► generateCosmicFact(pass)
       │         │
       │         ▼
       └──► Return JSON response
                 │
                 ▼
          Frontend renders results
```

### 2. Current ISS Position

```
GET /api/iss/current
       │
       ├──► getTLE(env) ──► (cached)
       │
       ├──► createSatelliteRecord(tle)
       │
       ├──► getCurrentPosition(satrec)
       │         │
       │         ▼
       │    satellite.propagate(satrec, new Date())
       │         │
       │         ▼
       │    satellite.eciToGeodetic(position, gmst)
       │
       ├──► getCurrentAstronauts()
       │         │
       │         ▼
       │    Fetch Open Notify API
       │
       └──► Return { position, astronauts }
```

## External APIs

| API | Purpose | Caching | Rate Limits |
|-----|---------|---------|-------------|
| Celestrak | ISS TLE data | 1 hour | ~100/day recommended |
| tle.ivanstanojevic.me | TLE fallback | 1 hour | Unknown |
| Open Notify | Current astronauts | None (small payload) | ~1/second |
| Space Devs | Historical expeditions | 24 hours | 15/hour (free tier) |
| NASA EPIC | Earth images | None (NASA CDN) | None specified |

## File Structure

```
workers/
├── src/
│   ├── index.ts                 # Entry point, Hono app
│   ├── types.ts                 # TypeScript interfaces
│   │
│   ├── routes/
│   │   ├── health.ts            # GET /api/health
│   │   ├── iss.ts               # GET /api/iss/current
│   │   ├── passes.ts            # POST /api/passes/find
│   │   ├── spaceselfie.ts       # POST /api/spaceselfie/generate
│   │   └── proxy.ts             # GET /api/proxy/image
│   │
│   ├── services/
│   │   ├── tle.ts               # TLE fetching + caching
│   │   ├── orbital.ts           # satellite.js wrapper
│   │   ├── passes.ts            # Pass finding algorithm
│   │   ├── astronauts.ts        # Crew data service
│   │   ├── earth-image.ts       # NASA EPIC service
│   │   └── cosmic-fact.ts       # Fun fact generator
│   │
│   └── utils/
│       ├── geo.ts               # Haversine distance
│       └── date.ts              # Date utilities
│
├── public/
│   ├── index.html               # Frontend HTML
│   └── app.js                   # Frontend JavaScript
│
├── package.json
├── tsconfig.json
└── wrangler.toml
```

## Key Libraries

| Library | Version | Purpose |
|---------|---------|---------|
| `hono` | ^4.6.0 | Lightweight web framework for Workers |
| `satellite.js` | ^5.0.0 | SGP4/SDP4 satellite propagation |

## Performance Considerations

### CPU Time Limits
- Cloudflare Workers: 50ms CPU time (unbound: 30s wall clock)
- Pass finding loops ~2880 times for ±12 hours
- Each iteration: ~0.01ms → Total: ~30ms ✓

### Memory
- TLE parsing: < 1KB
- Expedition data: ~50KB (100 expeditions)
- Response size: < 10KB

### Cold Start
- First request may be slower due to KV cache miss
- Subsequent requests use cached TLE (1 hour)

## Scaling

Cloudflare Workers automatically scales:
- Runs in 300+ edge locations
- No server provisioning needed
- Handles millions of requests

## Monitoring

```bash
# View real-time logs
wrangler tail

# View metrics in dashboard
# https://dash.cloudflare.com → Workers → space-selfie
```
