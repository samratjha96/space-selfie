# 🛸 Space Selfie

**Discover when the International Space Station flew over your most special moments**

Find out if the ISS passed over your wedding, birthday, first date, or any memorable location and time. Generate shareable certificates showing your cosmic connection to space exploration.

![Space Selfie Screenshot](screenshot.png)

## Features

- 🌍 **Location Search**: Enter any coordinates or use your current location
- 📅 **Historical Passes**: Find ISS passes for any date (within TLE accuracy)
- 👨‍🚀 **Astronaut Info**: See who was aboard the ISS during the pass
- 📜 **Shareable Certificates**: Generate beautiful certificate images
- 🗺️ **Visual Map**: See the ISS ground track relative to your location
- ⚡ **Real-time ISS Tracker**: Watch the ISS position update live

## How It Works

1. Enter your memorable event (wedding, birthday, etc.)
2. Input the location coordinates
3. Select the date and time
4. Click "Find My Space Selfie"
5. Download and share your cosmic certificate!

## Tech Stack

- **Backend**: Python + Flask
- **Orbital Calculations**: Skyfield + SGP4 (industry-standard satellite tracking)
- **TLE Data**: Celestrak (real-time ISS orbital elements)
- **Astronaut Data**: Open Notify API
- **Frontend**: Vanilla HTML/CSS/JavaScript (no frameworks!)
- **Certificate Generation**: Pillow (Python Imaging Library)

## Quick Start

### Option 1: Docker (Recommended) 🐳

The easiest way to run Space Selfie:

```bash
cd space-selfie

# Build and run with Docker
./docker-run.sh

# Or manually:
docker build -t space-selfie .
docker run -d --name space-selfie -p 3000:80 space-selfie
```

Then visit **http://localhost:3000**

To stop:
```bash
docker stop space-selfie
docker rm space-selfie
```

### Option 2: Local Development

Prerequisites:
- Python 3.10+ 
- [uv](https://github.com/astral-sh/uv) (fast Python package manager)

```bash
cd space-selfie

# Install dependencies and run backend
./run.sh

# Or manually:
uv run python app.py
```

The backend runs on `http://localhost:5050`

Then serve the frontend:
```bash
# In another terminal:
python -m http.server 8080
```

Visit **http://localhost:8080**

## API Endpoints

### `GET /api/health`
Health check endpoint

### `GET /api/iss/current`
Get current ISS position and astronaut count

### `POST /api/spaceselfie/generate`
Find ISS passes for a location and date

```json
{
  "latitude": 40.7128,
  "longitude": -74.0060,
  "date": "2024-06-15T14:30:00",
  "event_name": "My Wedding Day",
  "location_name": "Central Park, NYC"
}
```

### `POST /api/spaceselfie/certificate`
Generate a shareable certificate image (returns base64 PNG)

### `POST /api/passes/find`
Find all ISS passes over a location in a date range

## How Accurate Is This?

The ISS tracking uses **Two-Line Element (TLE)** data and the **SGP4 propagation model** - the same methods used by NASA and space agencies worldwide. 

**Accuracy notes:**
- Current TLE data is most accurate for recent dates
- For dates more than a few months in the past, the orbital elements may have changed
- The ISS occasionally performs orbital maneuvers that aren't predictable
- Pass accuracy is typically within a few km for recent dates

## Limitations

- The ISS orbits at 51.6° inclination, so it only passes over locations between 51.6°N and 51.6°S latitude
- Historical accuracy decreases the further back in time you go
- The app finds the *nearest* pass to your specified time, which might be hours before or after

## Project Structure

```
space-selfie/
├── app.py              # Flask backend with all API endpoints
├── app.js              # Frontend JavaScript  
├── index.html          # Main HTML page
├── Dockerfile          # Docker container definition
├── docker-compose.yml  # Docker Compose config
├── docker-run.sh       # Convenience script to run with Docker
├── nginx.conf          # Nginx configuration for Docker
├── supervisord.conf    # Process manager config for Docker
├── run.sh              # Local development run script
├── test_api.py         # API test script
├── pyproject.toml      # Python project config (uv)
└── README.md           # You are here!
```

## Credits

- **ISS TLE Data**: [Celestrak](https://celestrak.org/)
- **Astronaut Data**: [Open Notify](http://open-notify.org/)
- **Orbital Calculations**: [Skyfield](https://rhodesmill.org/skyfield/) by Brandon Rhodes
- **Inspiration**: The 1400+ APIs in the [public-apis](https://github.com/public-apis/public-apis) repository

## License

MIT License - feel free to use, modify, and share!

---

*Made with 🚀 for curious earthlings who wonder about their cosmic connections*
