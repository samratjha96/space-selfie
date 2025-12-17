# 🛸 Space Selfie

**Discover when the International Space Station flew over your most special moments**

Find out if the ISS passed over your wedding, birthday, first date, or any memorable location and time. Download shareable flight logs showing your cosmic connection to space exploration.

## Features

- 🌍 **Smart Location Search**: Type any address with autocomplete (powered by OpenStreetMap)
- 📅 **Historical Passes**: Find ISS passes for any date (within TLE accuracy)
- 👨‍🚀 **Historical Crew Data**: See who was aboard the ISS during the pass (via Space Devs API)
- 🌎 **Earth Photos**: View NASA EPIC satellite imagery from that date
- 🗺️ **Trajectory Visualization**: See the ISS ground track relative to your location
- ⚡ **Real-time ISS Tracker**: Watch the ISS position update live
- 📥 **Shareable Reports**: Download flight log images to share

## How It Works

1. Enter your memorable event (wedding, birthday, etc.)
2. Type the location — coordinates are auto-detected
3. Select the date and time
4. Click "Execute Search Protocol"
5. Download your flight log and share your cosmic moment!

## Architecture

The app is a single Flask backend that serves both the API and static frontend files:

- **Backend** (`app.py`): Flask API handling orbital calculations, external API calls, and serving static files
- **Frontend** (`index.html`, `app.js`): Vanilla HTML/CSS/JS with a brutalist "flight log" aesthetic

### External APIs Used

| API | Purpose |
|-----|---------|
| [Celestrak](https://celestrak.org/) | ISS Two-Line Element (TLE) orbital data |
| [Space Devs](https://thespacedevs.com/) | Historical expedition and astronaut data |
| [NASA EPIC](https://epic.gsfc.nasa.gov/) | Earth photos from DSCOVR satellite |
| [Nominatim](https://nominatim.openstreetmap.org/) | Address geocoding (frontend) |

### Orbital Calculations

Uses **Skyfield** + **SGP4** (industry-standard satellite tracking) to propagate ISS position from TLE data.

## Quick Start

### Docker (Recommended) 🐳

```bash
# Using Docker Compose
docker compose up -d

# Or build and run manually
docker build -t space-selfie .
docker run -d --name space-selfie -p 3000:5050 space-selfie
```

Visit **http://localhost:3000**

### Local Development

Prerequisites:
- Python 3.12+ 
- [uv](https://github.com/astral-sh/uv) (fast Python package manager)

```bash
# Install dependencies and run
./run.sh

# Or manually:
uv sync
uv run python app.py
```

Visit **http://localhost:5050**

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/health` | GET | Health check |
| `/api/iss/current` | GET | Current ISS position and crew |
| `/api/spaceselfie/generate` | POST | Find ISS pass for a location/date |
| `/api/spaceselfie/report-image` | POST | Generate shareable report image |
| `/api/passes/find` | POST | Find all passes in a date range |
| `/api/proxy/image` | GET | Proxy NASA EPIC images (CORS) |

### Example: Generate Space Selfie

```bash
curl -X POST http://localhost:5050/api/spaceselfie/generate \
  -H "Content-Type: application/json" \
  -d '{
    "latitude": 48.8584,
    "longitude": 2.2945,
    "date": "2024-06-15T14:30:00",
    "event_name": "Visit to Paris",
    "location_name": "Eiffel Tower, Paris"
  }'
```

## Accuracy & Limitations

**How accurate is this?**

The ISS tracking uses TLE data and SGP4 propagation — the same methods used by NASA and space agencies worldwide.

- ✅ Most accurate for recent dates (within days/weeks)
- ⚠️ Historical accuracy decreases over time (orbital maneuvers change the trajectory)
- ⚠️ Pass accuracy is typically within a few km for recent dates

**Orbital constraints:**

- The ISS orbits at 51.6° inclination
- Only locations between 51.6°N and 51.6°S latitude can have overhead passes
- The app finds the *nearest* pass to your specified time (may be hours away)

## Credits

- **ISS TLE Data**: [Celestrak](https://celestrak.org/)
- **Astronaut/Expedition Data**: [The Space Devs](https://thespacedevs.com/)
- **Earth Photos**: [NASA EPIC](https://epic.gsfc.nasa.gov/)
- **Orbital Calculations**: [Skyfield](https://rhodesmill.org/skyfield/) by Brandon Rhodes
- **Geocoding**: [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/)

## License

MIT License - feel free to use, modify, and share!

---

*Made with 🚀 for curious earthlings who wonder about their cosmic connections*
