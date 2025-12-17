"""
Space Selfie - Backend API
Find when the ISS flew over your special locations and moments
"""

import os
from flask import Flask, request, jsonify, send_file, send_from_directory
from flask_cors import CORS
from datetime import datetime, timedelta, timezone
from skyfield.api import load, EarthSatellite, wgs84
from skyfield.timelib import Time
import requests
import math
import io
import base64
from PIL import Image, ImageDraw, ImageFont
import pytz
from dateutil import parser as date_parser

# Get the directory where app.py is located
APP_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__, static_folder=APP_DIR)
CORS(app)


@app.route('/')
def serve_index():
    """Serve the main HTML page"""
    return send_from_directory(APP_DIR, 'index.html')


@app.route('/app.js')
def serve_js():
    """Serve the JavaScript file"""
    return send_from_directory(APP_DIR, 'app.js')

# Cache for TLE data
tle_cache = {
    "data": None,
    "timestamp": None
}

def get_iss_tle():
    """Fetch current ISS TLE data from multiple sources"""
    now = datetime.now(timezone.utc)
    
    # Use cache if less than 1 hour old
    if tle_cache["data"] and tle_cache["timestamp"]:
        if (now - tle_cache["timestamp"]).seconds < 3600:
            return tle_cache["data"]
    
    headers = {
        "User-Agent": "SpaceSelfie/1.0 (https://github.com/space-selfie; contact@spaceselfie.app)"
    }
    
    # Try primary source: Celestrak
    try:
        response = requests.get(
            "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE",
            headers=headers,
            timeout=10
        )
        if response.status_code == 200 and not response.text.startswith("<!DOCTYPE"):
            lines = response.text.strip().split('\n')
            if len(lines) >= 3:
                tle_cache["data"] = {
                    "name": lines[0].strip(),
                    "line1": lines[1].strip(),
                    "line2": lines[2].strip()
                }
                tle_cache["timestamp"] = now
                print(f"TLE loaded from Celestrak: {tle_cache['data']['name']}")
                return tle_cache["data"]
    except Exception as e:
        print(f"Error fetching TLE from Celestrak: {e}")
    
    # Fallback source: tle.ivanstanojevic.me API
    try:
        response = requests.get(
            "https://tle.ivanstanojevic.me/api/tle/25544",
            headers=headers,
            timeout=10
        )
        if response.status_code == 200:
            data = response.json()
            tle_cache["data"] = {
                "name": data.get("name", "ISS (ZARYA)"),
                "line1": data.get("line1", ""),
                "line2": data.get("line2", "")
            }
            tle_cache["timestamp"] = now
            print(f"TLE loaded from fallback API: {tle_cache['data']['name']}")
            return tle_cache["data"]
    except Exception as e:
        print(f"Error fetching TLE from fallback API: {e}")
    
    # Fallback to cached data or None
    return tle_cache["data"]


def get_astronauts():
    """Fetch current astronauts in space"""
    try:
        response = requests.get("http://api.open-notify.org/astros.json", timeout=10)
        data = response.json()
        return [p for p in data.get("people", []) if p.get("craft") == "ISS"]
    except Exception as e:
        print(f"Error fetching astronauts: {e}")
        return []


# Cache for expedition data (changes infrequently)
expedition_cache = {
    "data": None,
    "timestamp": None
}


def get_iss_expeditions():
    """Fetch all ISS expedition data from Space Devs API (with caching)"""
    now = datetime.now(timezone.utc)
    
    # Use cache if less than 24 hours old
    if expedition_cache["data"] and expedition_cache["timestamp"]:
        cache_age = (now - expedition_cache["timestamp"]).total_seconds()
        if cache_age < 86400:  # 24 hours
            return expedition_cache["data"]
    
    try:
        # Fetch all ISS expeditions (space station id=4 is ISS)
        expeditions = []
        url = "https://lldev.thespacedevs.com/2.2.0/expedition/?search=Expedition&limit=100"
        
        while url:
            response = requests.get(url, timeout=15)
            data = response.json()
            
            for exp in data.get("results", []):
                # Only include ISS expeditions
                if exp.get("spacestation", {}).get("id") == 4:
                    expeditions.append({
                        "id": exp["id"],
                        "name": exp["name"],
                        "start": exp.get("start"),
                        "end": exp.get("end"),
                        "url": exp.get("url")
                    })
            
            url = data.get("next")
        
        expedition_cache["data"] = expeditions
        expedition_cache["timestamp"] = now
        return expeditions
        
    except Exception as e:
        print(f"Error fetching expeditions: {e}")
        return expedition_cache.get("data", [])


def get_astronauts_for_date(target_date):
    """
    Get the astronauts who were aboard the ISS on a specific date.
    Uses the Space Devs API for historical expedition data.
    """
    # Parse date if string
    if isinstance(target_date, str):
        target_date = date_parser.parse(target_date)
    
    # Make timezone-aware for comparison
    if target_date.tzinfo is None:
        target_date = target_date.replace(tzinfo=timezone.utc)
    
    # ISS was first occupied on November 2, 2000
    iss_start = datetime(2000, 11, 2, tzinfo=timezone.utc)
    
    if target_date < iss_start:
        return {
            "astronauts": [],
            "expedition": None,
            "note": f"The ISS was not yet occupied on {target_date.strftime('%Y-%m-%d')}. First crew arrived November 2, 2000."
        }
    
    # Check if date is in the future
    now = datetime.now(timezone.utc)
    if target_date > now:
        # Use current astronauts for future dates
        current = get_astronauts()
        return {
            "astronauts": current,
            "expedition": "Current",
            "note": "Showing current ISS crew for future date."
        }
    
    # Get all expeditions
    expeditions = get_iss_expeditions()
    
    # Find expedition(s) active on target date
    matching_expeditions = []
    for exp in expeditions:
        try:
            start = date_parser.parse(exp["start"]) if exp.get("start") else None
            end = date_parser.parse(exp["end"]) if exp.get("end") else now
            
            if start and start <= target_date <= end:
                matching_expeditions.append(exp)
        except Exception as e:
            print(f"Error parsing expedition dates: {e}")
            continue
    
    if not matching_expeditions:
        # Fallback to current astronauts if no match found
        return {
            "astronauts": get_astronauts(),
            "expedition": None,
            "note": "Could not find historical expedition data for this date."
        }
    
    # Get detailed crew data for the matching expedition(s)
    all_astronauts = []
    expedition_names = []
    
    for exp in matching_expeditions:
        try:
            response = requests.get(exp["url"], timeout=10)
            data = response.json()
            
            expedition_names.append(data.get("name", exp["name"]))
            
            for crew_member in data.get("crew", []):
                astronaut = crew_member.get("astronaut", {})
                astronaut_name = astronaut.get("name", "")
                
                # Build astronaut data with all available info
                # Use full profile_image instead of thumbnail (thumbnails have URL encoding issues)
                astronaut_data = {
                    "name": astronaut_name,
                    "role": crew_member.get("role", {}).get("role"),
                    "agency": astronaut.get("agency", {}).get("abbrev") or astronaut.get("agency", {}).get("name"),
                    "agency_full": astronaut.get("agency", {}).get("name"),
                    "profile_image": astronaut.get("profile_image"),
                    "wiki_url": None  # Will try to fetch from detailed endpoint
                }
                
                # Try to get Wikipedia URL from the astronaut's detailed endpoint
                astronaut_url = astronaut.get("url")
                if astronaut_url:
                    try:
                        astro_response = requests.get(astronaut_url, timeout=5)
                        astro_detail = astro_response.json()
                        astronaut_data["wiki_url"] = astro_detail.get("wiki")
                        # Use full profile image (thumbnails have encoding issues)
                        if astro_detail.get("profile_image"):
                            astronaut_data["profile_image"] = astro_detail.get("profile_image")
                    except Exception as e:
                        print(f"Could not fetch astronaut details: {e}")
                
                # Fallback: generate Wikipedia search URL if no direct link
                if not astronaut_data["wiki_url"] and astronaut_name:
                    astronaut_data["wiki_url"] = f"https://en.wikipedia.org/wiki/{astronaut_name.replace(' ', '_')}"
                
                all_astronauts.append(astronaut_data)
        except Exception as e:
            print(f"Error fetching expedition details: {e}")
    
    # Remove duplicates (same astronaut can appear in overlapping expeditions)
    seen_names = set()
    unique_astronauts = []
    for a in all_astronauts:
        if a["name"] and a["name"] not in seen_names:
            seen_names.add(a["name"])
            unique_astronauts.append(a)
    
    return {
        "astronauts": unique_astronauts,
        "expedition": ", ".join(expedition_names) if expedition_names else None,
        "note": None
    }


def get_earth_image_for_date(target_date):
    """
    Fetch a real photo of Earth from NASA's EPIC camera for a specific date.
    EPIC = Earth Polychromatic Imaging Camera aboard DSCOVR satellite.
    Data available from 2015-06-13 to present.
    """
    from datetime import date as date_type
    
    # EPIC data starts from June 2015
    epic_start_date = datetime(2015, 6, 13)
    
    # If target_date is a datetime, extract the date part
    if isinstance(target_date, datetime):
        search_date = target_date
    else:
        search_date = date_parser.parse(str(target_date))
    
    # Make search_date timezone-naive for comparison
    if search_date.tzinfo is not None:
        search_date = search_date.replace(tzinfo=None)
    
    # Handle dates before EPIC existed
    if search_date < epic_start_date:
        return {
            "url": "https://epic.gsfc.nasa.gov/archive/natural/2015/06/13/thumbs/epic_1b_20150613110250.jpg",
            "full_url": "https://epic.gsfc.nasa.gov/archive/natural/2015/06/13/png/epic_1b_20150613110250.png",
            "date": "2015-06-13",
            "caption": f"Earth from space (first EPIC image, June 13, 2015). Your date ({search_date.strftime('%Y-%m-%d')}) predates the EPIC camera.",
            "is_fallback": True
        }
    
    # Handle future dates - use today or yesterday
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if search_date > now:
        search_date = now - timedelta(days=1)
    
    # Try to fetch image for the target date (and nearby dates if needed)
    for day_offset in range(0, 7):  # Try up to 7 days back
        try_date = search_date - timedelta(days=day_offset)
        date_str = try_date.strftime("%Y-%m-%d")
        
        try:
            response = requests.get(
                f"https://epic.gsfc.nasa.gov/api/natural/date/{date_str}",
                timeout=15
            )
            
            if response.status_code == 200:
                data = response.json()
                if data and len(data) > 0:
                    # Get the first image of that day
                    item = data[0]
                    image_name = item.get("image", "")
                    image_date = item.get("date", date_str)
                    
                    # Parse date parts for URL
                    year = try_date.strftime("%Y")
                    month = try_date.strftime("%m")
                    day = try_date.strftime("%d")
                    
                    # Thumbnail for faster loading, full for download
                    thumb_url = f"https://epic.gsfc.nasa.gov/archive/natural/{year}/{month}/{day}/thumbs/{image_name}.jpg"
                    full_url = f"https://epic.gsfc.nasa.gov/archive/natural/{year}/{month}/{day}/png/{image_name}.png"
                    
                    # Build caption
                    if day_offset == 0:
                        caption = f"Earth from space on {try_date.strftime('%B %d, %Y')} — the day of your special moment"
                    else:
                        caption = f"Earth from space on {try_date.strftime('%B %d, %Y')} (nearest available to your date)"
                    
                    return {
                        "url": thumb_url,
                        "full_url": full_url,
                        "date": date_str,
                        "caption": caption,
                        "is_fallback": day_offset > 0,
                        "centroid": item.get("centroid_coordinates", {})
                    }
        except Exception as e:
            print(f"Error fetching EPIC data for {date_str}: {e}")
            continue
    
    # Ultimate fallback - a known good Earth image
    return {
        "url": "https://epic.gsfc.nasa.gov/archive/natural/2024/01/01/thumbs/epic_1b_20240101005515.jpg",
        "full_url": "https://epic.gsfc.nasa.gov/archive/natural/2024/01/01/png/epic_1b_20240101005515.png",
        "date": "2024-01-01",
        "caption": "Earth from space (NASA EPIC Camera)",
        "is_fallback": True
    }


def calculate_iss_position(ts, satellite, t):
    """Calculate ISS position at a given time"""
    geocentric = satellite.at(t)
    subpoint = wgs84.subpoint(geocentric)
    return {
        "latitude": subpoint.latitude.degrees,
        "longitude": subpoint.longitude.degrees,
        "altitude_km": subpoint.elevation.km
    }


def haversine_distance(lat1, lon1, lat2, lon2):
    """Calculate distance between two points on Earth in km"""
    R = 6371  # Earth's radius in km
    
    lat1, lon1, lat2, lon2 = map(math.radians, [lat1, lon1, lat2, lon2])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    
    a = math.sin(dlat/2)**2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon/2)**2
    c = 2 * math.asin(math.sqrt(a))
    
    return R * c


def find_passes_over_location(lat, lon, start_date, end_date, max_distance_km=500):
    """
    Find all ISS passes over a location within a date range.
    A 'pass' is when the ISS ground track comes within max_distance_km of the location.
    """
    tle = get_iss_tle()
    if not tle:
        return []
    
    ts = load.timescale()
    satellite = EarthSatellite(tle["line1"], tle["line2"], tle["name"], ts)
    
    passes = []
    current_pass = None
    
    # ISS orbits every ~93 minutes, so check every 30 seconds for accuracy
    check_interval = timedelta(seconds=30)
    current_time = start_date
    
    while current_time <= end_date:
        t = ts.utc(current_time.year, current_time.month, current_time.day,
                   current_time.hour, current_time.minute, current_time.second)
        
        try:
            pos = calculate_iss_position(ts, satellite, t)
            distance = haversine_distance(lat, lon, pos["latitude"], pos["longitude"])
            
            if distance <= max_distance_km:
                if current_pass is None:
                    # Start of a new pass
                    current_pass = {
                        "start_time": current_time,
                        "min_distance": distance,
                        "closest_time": current_time,
                        "closest_position": pos
                    }
                else:
                    # Update pass if this is closer
                    if distance < current_pass["min_distance"]:
                        current_pass["min_distance"] = distance
                        current_pass["closest_time"] = current_time
                        current_pass["closest_position"] = pos
            else:
                if current_pass is not None:
                    # End of pass
                    current_pass["end_time"] = current_time - check_interval
                    current_pass["duration_seconds"] = (
                        current_pass["end_time"] - current_pass["start_time"]
                    ).total_seconds()
                    passes.append(current_pass)
                    current_pass = None
        except Exception as e:
            print(f"Error calculating position: {e}")
        
        current_time += check_interval
    
    # Handle pass that extends to end of range
    if current_pass is not None:
        current_pass["end_time"] = end_date
        current_pass["duration_seconds"] = (
            current_pass["end_time"] - current_pass["start_time"]
        ).total_seconds()
        passes.append(current_pass)
    
    return passes


def find_closest_pass(lat, lon, target_date):
    """Find the closest ISS pass to a specific date/time"""
    # Search within 12 hours before and after the target time
    start_date = target_date - timedelta(hours=12)
    end_date = target_date + timedelta(hours=12)
    
    passes = find_passes_over_location(lat, lon, start_date, end_date)
    
    if not passes:
        # Expand search to 24 hours
        start_date = target_date - timedelta(hours=24)
        end_date = target_date + timedelta(hours=24)
        passes = find_passes_over_location(lat, lon, start_date, end_date)
    
    if not passes:
        return None
    
    # Find the pass closest in time to target_date
    closest = min(passes, key=lambda p: abs((p["closest_time"] - target_date).total_seconds()))
    return closest


def generate_report_image(data):
    """Generate a shareable report image with pass details, crew, and stats"""
    import random
    
    # Create image - Twitter/social media friendly size
    width, height = 1200, 1200
    img = Image.new('RGB', (width, height), color='#0a0a1a')
    draw = ImageDraw.Draw(img)
    
    # Try to load fonts, fall back to default
    try:
        # Try common font paths
        font_paths = [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/System/Library/Fonts/Helvetica.ttc",
            "/System/Library/Fonts/SFNSText.ttf",
        ]
        title_font = None
        for path in font_paths:
            try:
                title_font = ImageFont.truetype(path, 52)
                subtitle_font = ImageFont.truetype(path, 36)
                body_font = ImageFont.truetype(path, 28)
                small_font = ImageFont.truetype(path, 22)
                tiny_font = ImageFont.truetype(path, 18)
                break
            except:
                continue
        if not title_font:
            raise Exception("No fonts found")
    except:
        title_font = ImageFont.load_default()
        subtitle_font = title_font
        body_font = title_font
        small_font = title_font
        tiny_font = title_font
    
    # Draw starry background
    random.seed(42)
    for _ in range(300):
        x = random.randint(0, width)
        y = random.randint(0, height)
        size = random.randint(1, 3)
        brightness = random.randint(80, 200)
        draw.ellipse([x, y, x+size, y+size], fill=(brightness, brightness, brightness))
    
    # Header section
    y_pos = 50
    
    # Logo/Title
    draw.text((width//2, y_pos), "🛸 SPACE SELFIE", font=title_font, fill='#ffffff', anchor='mt')
    y_pos += 70
    
    # Event name
    event_name = data.get('event_name', 'Your Special Moment')
    draw.text((width//2, y_pos), f'"{event_name}"', font=subtitle_font, fill='#8b5cf6', anchor='mt')
    y_pos += 50
    
    # Location
    location = data.get('location_name', f"{data.get('latitude', 0):.4f}°, {data.get('longitude', 0):.4f}°")
    draw.text((width//2, y_pos), f"📍 {location}", font=body_font, fill='#a0a0c0', anchor='mt')
    y_pos += 60
    
    # Divider line
    draw.line([(100, y_pos), (width - 100, y_pos)], fill='#2a2a4a', width=2)
    y_pos += 30
    
    # Pass details section
    pass_details = data.get('pass_details', {})
    
    # Closest time
    closest_time = pass_details.get('closest_time', '')
    if isinstance(closest_time, str):
        try:
            closest_time = date_parser.parse(closest_time)
        except:
            pass
    if isinstance(closest_time, datetime):
        time_str = closest_time.strftime('%B %d, %Y at %H:%M UTC')
    else:
        time_str = str(closest_time)
    
    draw.text((width//2, y_pos), "The ISS flew over this location", font=body_font, fill='#ffffff', anchor='mt')
    y_pos += 40
    draw.text((width//2, y_pos), time_str, font=subtitle_font, fill='#4a90d9', anchor='mt')
    y_pos += 60
    
    # Stats boxes
    stats_y = y_pos
    box_width = 250
    box_height = 100
    box_spacing = 30
    total_width = 3 * box_width + 2 * box_spacing
    start_x = (width - total_width) // 2
    
    stats = [
        ("Distance", f"{pass_details.get('min_distance_km', 0):.0f} km", "#10b981"),
        ("Duration", f"{pass_details.get('duration_seconds', 0) / 60:.1f} min", "#4a90d9"),
        ("Altitude", f"{pass_details.get('iss_position', {}).get('altitude_km', 420):.0f} km", "#8b5cf6"),
    ]
    
    for i, (label, value, color) in enumerate(stats):
        box_x = start_x + i * (box_width + box_spacing)
        # Draw box background
        draw.rounded_rectangle(
            [box_x, stats_y, box_x + box_width, stats_y + box_height],
            radius=15,
            fill='#1a1a3a',
            outline='#2a2a4a'
        )
        # Draw label
        draw.text((box_x + box_width//2, stats_y + 25), label, font=small_font, fill='#a0a0c0', anchor='mt')
        # Draw value
        draw.text((box_x + box_width//2, stats_y + 60), value, font=subtitle_font, fill=color, anchor='mt')
    
    y_pos = stats_y + box_height + 40
    
    # Divider
    draw.line([(100, y_pos), (width - 100, y_pos)], fill='#2a2a4a', width=2)
    y_pos += 30
    
    # Crew section
    astronauts = data.get('astronauts', [])
    expedition = data.get('expedition', 'ISS Crew')
    
    draw.text((width//2, y_pos), f"👨‍🚀 {expedition}", font=body_font, fill='#ffffff', anchor='mt')
    y_pos += 45
    
    if astronauts:
        # Show astronauts in rows
        crew_per_row = 3
        for row_start in range(0, min(len(astronauts), 6), crew_per_row):
            row_astronauts = astronauts[row_start:row_start + crew_per_row]
            row_text = " • ".join([a.get('name', '').split()[-1] for a in row_astronauts])  # Last names
            draw.text((width//2, y_pos), row_text, font=small_font, fill='#a0a0c0', anchor='mt')
            y_pos += 35
        
        if len(astronauts) > 6:
            draw.text((width//2, y_pos), f"+{len(astronauts) - 6} more crew members", font=tiny_font, fill='#606080', anchor='mt')
            y_pos += 30
    
    y_pos += 20
    
    # Cosmic fact
    cosmic_fact = data.get('cosmic_fact', '')
    if cosmic_fact:
        # Wrap text if needed
        max_chars = 60
        if len(cosmic_fact) > max_chars:
            # Simple word wrap
            words = cosmic_fact.split()
            lines = []
            current_line = ""
            for word in words:
                if len(current_line) + len(word) + 1 <= max_chars:
                    current_line += (" " if current_line else "") + word
                else:
                    lines.append(current_line)
                    current_line = word
            if current_line:
                lines.append(current_line)
            
            for line in lines[:2]:  # Max 2 lines
                draw.text((width//2, y_pos), line, font=small_font, fill='#fbbf24', anchor='mt')
                y_pos += 30
        else:
            draw.text((width//2, y_pos), f"✨ {cosmic_fact}", font=small_font, fill='#fbbf24', anchor='mt')
            y_pos += 40
    
    y_pos += 20
    
    # Draw simple trajectory visualization
    map_y = y_pos
    map_height = 200
    map_width = width - 200
    map_x = 100
    
    # Map background
    draw.rounded_rectangle(
        [map_x, map_y, map_x + map_width, map_y + map_height],
        radius=15,
        fill='#0d1421',
        outline='#2a2a4a'
    )
    
    # Draw ISS orbit band
    band_top = map_y + 30
    band_bottom = map_y + map_height - 30
    draw.rectangle([map_x + 10, band_top, map_x + map_width - 10, band_bottom], fill='#1a2a4a')
    
    # Draw location point
    loc_lat = data.get('latitude', 40)
    loc_lon = data.get('longitude', -74)
    iss_lat = pass_details.get('iss_position', {}).get('latitude', loc_lat + 2)
    iss_lon = pass_details.get('iss_position', {}).get('longitude', loc_lon + 3)
    
    # Convert to map coordinates
    def to_map_coords(lat, lon):
        x = map_x + 50 + (lon + 180) / 360 * (map_width - 100)
        y = map_y + 20 + (90 - lat) / 180 * (map_height - 40)
        return int(x), int(y)
    
    loc_x, loc_y = to_map_coords(loc_lat, loc_lon)
    iss_x, iss_y = to_map_coords(iss_lat, iss_lon)
    
    # Draw connection line
    draw.line([(loc_x, loc_y), (iss_x, iss_y)], fill='#fbbf24', width=2)
    
    # Draw location marker
    draw.ellipse([loc_x - 12, loc_y - 12, loc_x + 12, loc_y + 12], fill='#10b981')
    draw.ellipse([loc_x - 6, loc_y - 6, loc_x + 6, loc_y + 6], fill='#ffffff')
    
    # Draw ISS marker
    draw.ellipse([iss_x - 12, iss_y - 12, iss_x + 12, iss_y + 12], fill='#fbbf24')
    draw.ellipse([iss_x - 6, iss_y - 6, iss_x + 6, iss_y + 6], fill='#ffffff')
    
    # Legend
    legend_y = map_y + map_height + 15
    draw.ellipse([map_x + 200, legend_y, map_x + 212, legend_y + 12], fill='#10b981')
    draw.text((map_x + 220, legend_y), "Your Location", font=tiny_font, fill='#a0a0c0', anchor='lt')
    draw.ellipse([map_x + 400, legend_y, map_x + 412, legend_y + 12], fill='#fbbf24')
    draw.text((map_x + 420, legend_y), "ISS Position", font=tiny_font, fill='#a0a0c0', anchor='lt')
    
    y_pos = legend_y + 50
    
    # Footer
    draw.text((width//2, height - 40), "spaceselfie.app • When Was the ISS Overhead?", font=tiny_font, fill='#606080', anchor='mt')
    
    return img


@app.route('/api/health', methods=['GET'])
def health():
    """Health check endpoint"""
    return jsonify({"status": "ok", "timestamp": datetime.utcnow().isoformat()})


@app.route('/api/iss/current', methods=['GET'])
def get_current_iss():
    """Get current ISS position"""
    tle = get_iss_tle()
    if not tle:
        return jsonify({"error": "Could not fetch ISS data"}), 500
    
    ts = load.timescale()
    satellite = EarthSatellite(tle["line1"], tle["line2"], tle["name"], ts)
    
    now = datetime.now(timezone.utc)
    t = ts.utc(now.year, now.month, now.day, now.hour, now.minute, now.second)
    
    pos = calculate_iss_position(ts, satellite, t)
    astronauts = get_astronauts()
    
    return jsonify({
        "timestamp": now.isoformat(),
        "position": pos,
        "astronauts": astronauts,
        "astronaut_count": len(astronauts)
    })


@app.route('/api/passes/find', methods=['POST'])
def find_passes():
    """
    Find ISS passes over a location for a date range.
    
    Request body:
    {
        "latitude": 40.7128,
        "longitude": -74.0060,
        "start_date": "2024-01-01",
        "end_date": "2024-01-02",
        "max_distance_km": 500
    }
    """
    data = request.json
    
    lat = data.get('latitude')
    lon = data.get('longitude')
    start_str = data.get('start_date')
    end_str = data.get('end_date')
    max_distance = data.get('max_distance_km', 500)
    
    if not all([lat, lon, start_str, end_str]):
        return jsonify({"error": "Missing required fields"}), 400
    
    try:
        start_date = date_parser.parse(start_str)
        end_date = date_parser.parse(end_str)
        
        # Limit search range to 7 days for performance
        if (end_date - start_date).days > 7:
            return jsonify({"error": "Date range cannot exceed 7 days"}), 400
        
        passes = find_passes_over_location(lat, lon, start_date, end_date, max_distance)
        
        # Convert datetime objects to strings
        result_passes = []
        for p in passes:
            result_passes.append({
                "start_time": p["start_time"].isoformat(),
                "end_time": p["end_time"].isoformat(),
                "closest_time": p["closest_time"].isoformat(),
                "min_distance_km": round(p["min_distance"], 2),
                "duration_seconds": round(p["duration_seconds"], 1),
                "closest_position": {
                    "latitude": round(p["closest_position"]["latitude"], 4),
                    "longitude": round(p["closest_position"]["longitude"], 4),
                    "altitude_km": round(p["closest_position"]["altitude_km"], 2)
                }
            })
        
        return jsonify({
            "location": {"latitude": lat, "longitude": lon},
            "search_range": {"start": start_str, "end": end_str},
            "max_distance_km": max_distance,
            "passes_found": len(result_passes),
            "passes": result_passes
        })
        
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/spaceselfie/generate', methods=['POST'])
def generate_space_selfie():
    """
    Generate a Space Selfie for a specific moment and location.
    
    Request body:
    {
        "latitude": 40.7128,
        "longitude": -74.0060,
        "date": "2024-06-15T14:30:00",
        "event_name": "My Wedding Day",
        "location_name": "Central Park, NYC"
    }
    """
    data = request.json
    
    lat = data.get('latitude')
    lon = data.get('longitude')
    date_str = data.get('date')
    event_name = data.get('event_name', 'Special Moment')
    location_name = data.get('location_name', '')
    
    if not all([lat, lon, date_str]):
        return jsonify({"error": "Missing required fields: latitude, longitude, date"}), 400
    
    try:
        target_date = date_parser.parse(date_str)
        
        # Find closest pass
        closest_pass = find_closest_pass(lat, lon, target_date)
        
        if not closest_pass:
            return jsonify({
                "error": "No ISS passes found near this location and time. Try a different date or expand your search.",
                "suggestion": "The ISS orbits at 51.6° inclination, so locations between 51.6°N and 51.6°S have the best coverage."
            }), 404
        
        # Get historical astronaut data and Earth image for that date
        astronaut_data = get_astronauts_for_date(target_date)
        astronauts = astronaut_data.get("astronauts", [])
        expedition_name = astronaut_data.get("expedition")
        astronaut_note = astronaut_data.get("note")
        earth_image = get_earth_image_for_date(target_date)
        
        # Calculate time difference from target
        time_diff = closest_pass["closest_time"] - target_date
        time_diff_hours = abs(time_diff.total_seconds()) / 3600
        
        # Prepare response
        result = {
            "event_name": event_name,
            "location_name": location_name,
            "latitude": lat,
            "longitude": lon,
            "target_date": target_date.isoformat(),
            "pass_found": True,
            "pass_details": {
                "start_time": closest_pass["start_time"].isoformat(),
                "end_time": closest_pass["end_time"].isoformat(),
                "closest_time": closest_pass["closest_time"].isoformat(),
                "min_distance_km": round(closest_pass["min_distance"], 2),
                "duration_seconds": round(closest_pass["duration_seconds"], 1),
                "time_from_target_hours": round(time_diff_hours, 2),
                "iss_position": {
                    "latitude": round(closest_pass["closest_position"]["latitude"], 4),
                    "longitude": round(closest_pass["closest_position"]["longitude"], 4),
                    "altitude_km": round(closest_pass["closest_position"]["altitude_km"], 2)
                }
            },
            "astronauts": astronauts,
            "expedition": expedition_name,
            "astronaut_note": astronaut_note,
            "earth_image": earth_image,
            "cosmic_fact": generate_cosmic_fact(closest_pass, target_date)
        }
        
        return jsonify(result)
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route('/api/spaceselfie/report-image', methods=['POST'])
def generate_report_image_endpoint():
    """Generate a shareable report image with all the pass details"""
    data = request.json
    
    try:
        img = generate_report_image(data)
        
        # Convert to base64
        buffer = io.BytesIO()
        img.save(buffer, format='PNG', optimize=True)
        buffer.seek(0)
        img_base64 = base64.b64encode(buffer.getvalue()).decode()
        
        return jsonify({
            "image_base64": img_base64,
            "image_data_url": f"data:image/png;base64,{img_base64}"
        })
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route('/api/proxy/image', methods=['GET'])
def proxy_image():
    """Proxy external images to avoid CORS issues for html2canvas"""
    url = request.args.get('url')
    if not url:
        return jsonify({"error": "Missing url parameter"}), 400
    
    # Only allow NASA EPIC images for security
    allowed_domains = ['epic.gsfc.nasa.gov']
    from urllib.parse import urlparse
    parsed = urlparse(url)
    if parsed.netloc not in allowed_domains:
        return jsonify({"error": "Domain not allowed"}), 403
    
    try:
        response = requests.get(url, timeout=15, headers={
            'User-Agent': 'SpaceSelfie/1.0 (https://spaceselfie.app)'
        })
        if response.status_code == 200:
            # Return image with proper headers
            from flask import Response
            return Response(
                response.content,
                mimetype=response.headers.get('Content-Type', 'image/jpeg'),
                headers={
                    'Cache-Control': 'public, max-age=86400',
                    'Access-Control-Allow-Origin': '*'
                }
            )
        else:
            return jsonify({"error": f"Failed to fetch image: {response.status_code}"}), response.status_code
    except Exception as e:
        print(f"Error proxying image: {e}")
        return jsonify({"error": str(e)}), 500


def generate_cosmic_fact(pass_data, target_date):
    """Generate an interesting fact about the pass"""
    distance = pass_data["min_distance"]
    duration = pass_data["duration_seconds"]
    
    facts = []
    
    # Distance facts
    if distance < 50:
        facts.append(f"The ISS passed almost directly overhead - within {distance:.1f} km!")
    elif distance < 200:
        facts.append(f"The ISS was close enough that astronauts could theoretically see your location!")
    
    # Speed fact
    iss_speed_kmh = 27600
    facts.append(f"The ISS was traveling at {iss_speed_kmh:,} km/h - fast enough to circle Earth in 90 minutes.")
    
    # Duration fact
    if duration > 300:
        facts.append(f"This was a long pass - the ISS was in your sky for {duration/60:.1f} minutes.")
    
    # Altitude fact
    altitude = pass_data["closest_position"]["altitude_km"]
    facts.append(f"At {altitude:.0f} km altitude, the astronauts were higher than 99.99% of Earth's atmosphere.")
    
    return facts[0] if facts else "The ISS orbits Earth 16 times per day!"


if __name__ == '__main__':
    import os
    
    print("🛸 Space Selfie API starting...")
    print("📡 Fetching initial ISS TLE data...")
    tle = get_iss_tle()
    if tle:
        print(f"✅ ISS TLE loaded: {tle['name']}")
    else:
        print("⚠️ Could not load ISS TLE - will retry on first request")
    
    # Use debug mode only when not in Docker
    debug_mode = os.environ.get('FLASK_DEBUG', 'true').lower() == 'true'
    app.run(host='0.0.0.0', port=5050, debug=debug_mode)
