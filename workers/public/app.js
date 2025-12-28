/**
 * Space Selfie - Frontend Application
 * Find when the ISS flew over your special moments
 * 
 * This version is configured for Cloudflare Workers deployment
 * where the frontend and API are served from the same origin.
 */

// API Base URL - Relative path since Workers serves everything
const API_BASE = '/api';

// State
let currentResult = null;

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    initStars();
    initISSTracker();
    initForm();
    initPresetButtons();
    initLocationDetection();
    initLocationAutocomplete();
    setDefaultDate();
    setDefaultPlaceholders();
});

/**
 * Create animated star background
 */
function initStars() {
    const starsContainer = document.getElementById('stars');
    const numStars = 150;
    
    for (let i = 0; i < numStars; i++) {
        const star = document.createElement('div');
        star.className = 'star';
        star.style.left = Math.random() * 100 + '%';
        star.style.top = Math.random() * 100 + '%';
        star.style.animationDelay = Math.random() * 3 + 's';
        star.style.width = (Math.random() * 2 + 1) + 'px';
        star.style.height = star.style.width;
        starsContainer.appendChild(star);
    }
}

/**
 * Track ISS position in real-time
 */
function initISSTracker() {
    updateISSPosition();
    setInterval(updateISSPosition, 10000); // Check every 10s to be polite to geocoding API
}

async function updateISSPosition() {
    try {
        const response = await fetch(`${API_BASE}/iss/current`);
        if (response.ok) {
            const data = await response.json();
            const lat = data.position.latitude;
            const lon = data.position.longitude;
            
            // Get human readable location
            const locationEl = document.getElementById('issLocation');
            
            // First show coords while fetching address
            // locationEl.textContent = `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
            
            try {
                // Determine if over ocean (simple approximation or check reverse geocode result)
                const address = await reverseGeocode(lat, lon);
                
                // Nominatim returns the coords if no address found (often means ocean)
                // Or if it returns a very generic "Reference" type name
                const isCoordinates = /^-?\d+\.\d+, -?\d+\.\d+$/.test(address);
                
                if (isCoordinates) {
                   // Calculate which ocean/region loosely based on coords if we want to be fancy
                   // For now, "Over the Ocean" is good, or "International Waters"
                   locationEl.textContent = "THE OCEAN";
                } else {
                   // Shorten the address for the UI
                   // Often comes as "City, State, Country" or "Something, Country"
                   // We want the most specific part and the country
                   const parts = address.split(', ');
                   let shortAddress = address;
                   
                   if (parts.length > 2) {
                       // Take first and last part (e.g. "Paris" and "France")
                       shortAddress = `${parts[0]}, ${parts[parts.length - 1]}`;
                   }
                   
                   locationEl.textContent = shortAddress.toUpperCase();
                }
            } catch (geoError) {
                locationEl.textContent = `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
            }
        }
    } catch (error) {
        console.log('Could not fetch ISS position:', error);
    }
}

/**
 * Form handling
 */
function initForm() {
    const form = document.getElementById('spaceSelfieForm');
    form.addEventListener('submit', handleSubmit);
}

async function handleSubmit(e) {
    e.preventDefault();
    
    const eventName = document.getElementById('eventName').value;
    const locationName = document.getElementById('locationName').value;
    let latitude = parseFloat(document.getElementById('latitude').value);
    let longitude = parseFloat(document.getElementById('longitude').value);
    const eventDate = document.getElementById('eventDate').value;
    const statusEl = document.getElementById('locationStatus');
    
    // Validate basic fields
    if (!eventName || !locationName || !eventDate) {
        alert('Please fill in all fields');
        return;
    }
    
    // If coordinates are not set, geocode the address
    if (isNaN(latitude) || isNaN(longitude)) {
        statusEl.textContent = 'Looking up location coordinates...';
        statusEl.className = 'location-status loading';
        setButtonLoading(true);
        
        try {
            // Use the same geocodeAddress function for consistency
            const normalizedQuery = normalizeQuery(locationName);
            const results = await geocodeAddress(normalizedQuery);
            
            if (results.length === 0) {
                statusEl.textContent = 'Could not find coordinates for this address. Please try a more specific address (e.g., "350 Fifth Avenue, New York, NY").';
                statusEl.className = 'location-status error';
                setButtonLoading(false);
                return;
            }
            
            // Use the first (most relevant) result
            const result = results[0];
            latitude = result.lat;
            longitude = result.lon;
            
            // Update the hidden fields
            document.getElementById('latitude').value = latitude.toFixed(6);
            document.getElementById('longitude').value = longitude.toFixed(6);
            
            statusEl.textContent = '✓ Location found';
            statusEl.className = 'location-status success';
        } catch (error) {
            if (error.name === 'AbortError') {
                return; // Request was cancelled
            }
            statusEl.textContent = 'Error looking up location. Please try again.';
            statusEl.className = 'location-status error';
            setButtonLoading(false);
            return;
        }
    }
    
    // Validate coordinates
    if (latitude < -90 || latitude > 90) {
        alert('Latitude must be between -90 and 90');
        setButtonLoading(false);
        return;
    }
    
    if (longitude < -180 || longitude > 180) {
        alert('Longitude must be between -180 and 180');
        setButtonLoading(false);
        return;
    }
    
    // Show loading
    showLoading(true);
    setButtonLoading(true);
    
    try {
        // Find space selfie
        const response = await fetch(`${API_BASE}/spaceselfie/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                latitude,
                longitude,
                date: eventDate,
                event_name: eventName,
                location_name: locationName
            })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            currentResult = data;
            displayResults(data);
            setupShareButtons(data);
        } else {
            displayError(data.error || 'Something went wrong');
        }
    } catch (error) {
        console.error('Error:', error);
        displayError('Could not connect to the server. Please check your internet connection.');
    } finally {
        showLoading(false);
        setButtonLoading(false);
    }
}

/**
 * Display results
 */
function displayResults(data) {
    const results = document.getElementById('results');
    const card = document.getElementById('resultCard');
    
    // Update header
    document.getElementById('resultIcon').textContent = '🛸';
    document.getElementById('resultTitle').textContent = 'ISS Was Overhead!';
    document.getElementById('resultSubtitle').textContent = 
        `The ISS flew over "${data.event_name}" at ${data.location_name}`;
    
    // Update pass details
    const passTime = new Date(data.pass_details.closest_time);
    document.getElementById('passTime').textContent = formatDateTime(passTime);
    document.getElementById('passDistance').textContent = 
        `${data.pass_details.min_distance_km.toFixed(1)} km`;
    document.getElementById('passDuration').textContent = 
        `${(data.pass_details.duration_seconds / 60).toFixed(1)} minutes`;
    document.getElementById('passAltitude').textContent = 
        `${data.pass_details.iss_position.altitude_km.toFixed(0)} km`;
    
    // Time offset
    const hours = data.pass_details.time_from_target_hours;
    let offsetText;
    if (hours < 1) {
        offsetText = `${Math.round(hours * 60)} minutes`;
    } else {
        offsetText = `${hours.toFixed(1)} hours`;
    }
    document.getElementById('timeOffset').textContent = offsetText;
    
    // Astronauts - now with historical data and profile cards!
    const astronautList = document.getElementById('astronautList');
    const astronautTitle = document.querySelector('.astronauts-title');
    astronautList.innerHTML = '';
    
    // Update title with more engaging hook
    if (data.expedition) {
        astronautTitle.innerHTML = `👨‍🚀 ${data.expedition} Crew that were watching Earth on your special day`;
    } else {
        astronautTitle.innerHTML = `👨‍🚀 Astronauts that were watching Earth on your special day`;
    }
    
    if (data.astronauts && data.astronauts.length > 0) {
        data.astronauts.forEach(astronaut => {
            // Create card as a clickable link
            const wikiUrl = astronaut.wiki_url || `https://en.wikipedia.org/wiki/${encodeURIComponent(astronaut.name.replace(/ /g, '_'))}`;
            const card = document.createElement('a');
            card.className = 'astronaut-card';
            card.href = wikiUrl;
            card.target = '_blank';
            card.rel = 'noopener';
            card.title = `Learn more about ${astronaut.name} on Wikipedia`;
            
            // Role-based styling
            const isCommander = astronaut.role && astronaut.role.toLowerCase().includes('commander');
            const roleEmoji = isCommander ? '⭐' : '👨‍🚀';
            const placeholderClass = isCommander ? 'astronaut-photo-placeholder commander' : 'astronaut-photo-placeholder';
            
            // Use placeholder (Space Devs images have auth issues)
            const photoHtml = `<div class="${placeholderClass}">${roleEmoji}</div>`;
            
            // Name (no longer a link, card is the link)
            const nameHtml = `<div class="astronaut-name">${astronaut.name}</div>`;
            
            // Role
            const roleHtml = astronaut.role ? `<div class="astronaut-role">${astronaut.role}</div>` : '';
            
            // Agency
            const agencyHtml = astronaut.agency ? `<span class="astronaut-agency">${astronaut.agency}</span>` : '';
            
            card.innerHTML = `
                ${photoHtml}
                <div class="astronaut-info">
                    ${nameHtml}
                    ${roleHtml}
                    ${agencyHtml}
                </div>
            `;
            
            astronautList.appendChild(card);
        });
    }
    
    // Show note if astronaut data is not historical
    if (data.astronaut_note) {
        const noteDiv = document.createElement('div');
        noteDiv.className = 'astronaut-note';
        noteDiv.textContent = data.astronaut_note;
        astronautList.appendChild(noteDiv);
    }
    
    // Cosmic fact
    document.getElementById('cosmicFact').textContent = data.cosmic_fact;
    
    // Earth Image from NASA EPIC - use proxy to avoid CORS issues
    if (data.earth_image && data.earth_image.url) {
        const earthImageSection = document.getElementById('earthImageSection');
        const earthImage = document.getElementById('earthImage');
        const earthCaption = document.getElementById('earthImageCaption');
        
        // Use our backend proxy to serve the image (avoids CORS for html2canvas)
        const proxyUrl = `${API_BASE}/proxy/image?url=${encodeURIComponent(data.earth_image.url)}`;
        earthImage.src = proxyUrl;
        earthImage.crossOrigin = 'anonymous'; // Enable CORS for canvas
        earthImage.alt = 'Earth from space on ' + data.earth_image.date;
        earthCaption.textContent = data.earth_image.caption || 'Earth from space';
        earthImageSection.style.display = 'block';
        
        // Add click to view full resolution
        earthImage.style.cursor = 'pointer';
        earthImage.title = 'Click to view full resolution';
        earthImage.onclick = () => {
            if (data.earth_image.full_url) {
                window.open(data.earth_image.full_url, '_blank');
            }
        };
    }
    
    // Show results first (so canvas has dimensions)
    card.classList.remove('error');
    card.classList.add('success');
    results.classList.add('visible');
    
    // Add has-results class for desktop layout
    const contentWrapper = document.getElementById('contentWrapper');
    if (contentWrapper) {
        contentWrapper.classList.add('has-results');
    }
    
    // Draw map after results are visible (need small delay for layout)
    requestAnimationFrame(() => {
        drawMap(data);
    });
    
    // Scroll to results on mobile only
    if (window.innerWidth < 1024) {
        results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

function displayError(message) {
    const results = document.getElementById('results');
    const card = document.getElementById('resultCard');
    
    document.getElementById('resultIcon').textContent = '😢';
    document.getElementById('resultTitle').textContent = 'No Pass Found';
    document.getElementById('resultSubtitle').textContent = message;
    
    // Hide details
    document.getElementById('passDetails').style.display = 'none';
    document.getElementById('astronautsSection').style.display = 'none';
    document.getElementById('cosmicFact').style.display = 'none';
    
    card.classList.remove('success');
    card.classList.add('error');
    results.classList.add('visible');
    
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Draw map visualization
 */
function drawMap(data) {
    const canvas = document.getElementById('mapCanvas');
    const ctx = canvas.getContext('2d');
    
    // Set canvas size
    canvas.width = canvas.offsetWidth * 2;
    canvas.height = canvas.offsetHeight * 2;
    ctx.scale(2, 2);
    
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;
    
    // Background - High contrast black for data terminal look
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    
    // Draw grid lines - subtle gray
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1;
    
    // Latitude lines with labels
    for (let lat = -60; lat <= 60; lat += 30) {
        const y = latToY(lat, height);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
        
        // Label
        ctx.fillStyle = '#666666';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText(`${lat}°`, 5, y - 3);
    }
    
    // Longitude lines
    for (let lon = -180; lon <= 180; lon += 60) {
        const x = lonToX(lon, width);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    }
    
    // Draw ISS orbit band (51.6 degree inclination) - Safety Orange style
    ctx.fillStyle = 'rgba(255, 77, 0, 0.1)';
    const topY = latToY(51.6, height);
    const bottomY = latToY(-51.6, height);
    ctx.fillRect(0, topY, width, bottomY - topY);
    
    // Draw orbit band borders
    ctx.strokeStyle = 'rgba(255, 77, 0, 0.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, topY);
    ctx.lineTo(width, topY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, bottomY);
    ctx.lineTo(width, bottomY);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Draw location marker
    const locX = lonToX(data.longitude, width);
    const locY = latToY(data.latitude, height);
    
    // Target Reticle
    ctx.strokeStyle = '#00cc66'; // Success green
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(locX, locY, 10, 0, Math.PI * 2);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(locX - 15, locY);
    ctx.lineTo(locX + 15, locY);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(locX, locY - 15);
    ctx.lineTo(locX, locY + 15);
    ctx.stroke();
    
    // Center dot
    ctx.fillStyle = '#00cc66';
    ctx.beginPath();
    ctx.arc(locX, locY, 3, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw ISS position at closest approach
    const issX = lonToX(data.pass_details.iss_position.longitude, width);
    const issY = latToY(data.pass_details.iss_position.latitude, height);
    
    // ISS marker
    ctx.fillStyle = '#ffcc00'; // Gold
    ctx.beginPath();
    ctx.rect(issX - 6, issY - 6, 12, 12); // Square for ISS
    ctx.fill();
    
    // Draw line between location and ISS
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(locX, locY);
    ctx.lineTo(issX, issY);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Distance label with background
    const midX = (locX + issX) / 2;
    const midY = (locY + issY) / 2;
    const distText = `${data.pass_details.min_distance_km.toFixed(0)} km`;
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    const textWidth = ctx.measureText(distText).width;
    
    // Background pill for distance
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.rect(midX - textWidth/2 - 4, midY - 10, textWidth + 8, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(distText, midX, midY + 1);
    ctx.textAlign = 'left';
}

function latToY(lat, height) {
    return (90 - lat) / 180 * height;
}

function lonToX(lon, width) {
    return (lon + 180) / 360 * width;
}


/**
 * Preset buttons
 */
function initPresetButtons() {
    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const eventNameField = document.getElementById('eventName');
            eventNameField.value = btn.dataset.value;
            eventNameField.classList.remove('has-placeholder');
        });
    });
}

/**
 * Location detection
 */
function initLocationDetection() {
    document.getElementById('detectLocation').addEventListener('click', async () => {
        if ('geolocation' in navigator) {
            const statusEl = document.getElementById('locationStatus');
            statusEl.textContent = 'Detecting your location...';
            statusEl.className = 'location-status loading';
            
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    const lat = position.coords.latitude;
                    const lon = position.coords.longitude;
                    
                    // Reverse geocode to get address
                    try {
                        const address = await reverseGeocode(lat, lon);
                        const locationField = document.getElementById('locationName');
                        locationField.value = address;
                        locationField.classList.remove('has-placeholder');
                        
                        // Set coordinates
                        document.getElementById('latitude').value = lat.toFixed(6);
                        document.getElementById('longitude').value = lon.toFixed(6);
                        
                        statusEl.textContent = '✓ Location detected';
                        statusEl.className = 'location-status success';
                    } catch (error) {
                        // Still set coordinates even if reverse geocoding fails
                        document.getElementById('latitude').value = lat.toFixed(6);
                        document.getElementById('longitude').value = lon.toFixed(6);
                        statusEl.textContent = '✓ Location detected (address lookup failed)';
                        statusEl.className = 'location-status success';
                    }
                },
                (error) => {
                    statusEl.textContent = 'Could not detect location: ' + error.message;
                    statusEl.className = 'location-status error';
                }
            );
        } else {
            alert('Geolocation is not supported by your browser');
        }
    });
}

/**
 * Geocoding using Nominatim (OpenStreetMap)
 */
let geocodeTimeout = null;
let currentGeocodeAbortController = null;
const geocodeCache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

function normalizeQuery(query) {
    // Normalize and enhance query for better results
    let normalized = query.trim();
    
    // Check if USA/United States is already in the query
    const hasCountry = /\b(?:USA|US|United States|America|United States of America)\b/i.test(normalized);
    
    // Famous landmarks that might be ambiguous - prioritize the most famous location
    const famousLandmarks = {
        'eiffel tower': 'Eiffel Tower, Paris, France',
        'eiffel': 'Eiffel Tower, Paris, France',
        'statue of liberty': 'Statue of Liberty, New York, USA',
        'big ben': 'Big Ben, London, England',
        'tower bridge': 'Tower Bridge, London, England',
        'colosseum': 'Colosseum, Rome, Italy',
        'taj mahal': 'Taj Mahal, Agra, India',
        'golden gate bridge': 'Golden Gate Bridge, San Francisco, USA',
        'christ the redeemer': 'Christ the Redeemer, Rio de Janeiro, Brazil',
        'sydney opera house': 'Sydney Opera House, Sydney, Australia'
    };
    
    // Check if query matches a famous landmark (case-insensitive)
    const lowerQuery = normalized.toLowerCase();
    for (const [key, value] of Object.entries(famousLandmarks)) {
        if (lowerQuery.includes(key) && !hasCountry && !/\b(?:paris|france|london|england|rome|italy|agra|india|san francisco|rio|brazil|sydney|australia|alberta|canada)\b/i.test(normalized)) {
            // Only enhance if location context is missing
            normalized = value;
            break;
        }
    }
    
    // US state codes (including DC)
    const stateCodePattern = /\b(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/i;
    
    // US state names
    const stateNamePattern = /\b(?:Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia)\b/i;
    
    // US address patterns (street numbers with street names)
    const usAddressPattern = /\d+\s+\w+.*(?:street|st|avenue|ave|road|rd|drive|dr|boulevard|blvd|way|lane|ln|court|ct|circle|cir|plaza|plz|highway|hwy|parkway|pkwy)/i;
    
    // Check if this looks like a US address
    const looksLikeUS = usAddressPattern.test(normalized) || 
                        stateCodePattern.test(normalized) || 
                        stateNamePattern.test(normalized) ||
                        /\b(?:Arlington|Alexandria|Fairfax|Richmond|Norfolk|Virginia Beach)\b.*\b(?:VA|Virginia)\b/i.test(normalized);
    
    if (looksLikeUS && !hasCountry) {
        // Add USA hint if not already present
        normalized += ', USA';
    }
    
    return normalized;
}

async function geocodeAddress(query) {
    if (!query || query.trim().length < 3) {
        return [];
    }
    
    const normalizedQuery = normalizeQuery(query);
    
    // Check cache
    const cacheKey = normalizedQuery.toLowerCase();
    const cached = geocodeCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
        return cached.results;
    }
    
    // Cancel previous request
    if (currentGeocodeAbortController) {
        currentGeocodeAbortController.abort();
    }
    const requestAbortController = new AbortController();
    currentGeocodeAbortController = requestAbortController;
    
    try {
        // Use Nominatim with optimized settings - it's reliable and free
        // Add countrycodes=us for better US address results
        const params = new URLSearchParams({
            format: 'json',
            q: normalizedQuery,
            limit: '8',
            addressdetails: '1',
            dedupe: '1',
            extratags: '1',
            namedetails: '1'
        });
        
        // If query looks like US address, prioritize US results
        if (normalizedQuery.includes('USA') || normalizedQuery.includes(', US') || 
            normalizedQuery.includes('United States')) {
            params.append('countrycodes', 'us');
        }
        
        const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
        
        // Use request abort controller as primary signal
        // Add timeout handling separately
        const timeoutId = setTimeout(() => {
            requestAbortController.abort();
        }, 10000); // 10 second timeout
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'SpaceSelfie/1.0 (https://spaceselfie.app)',
                'Accept-Language': 'en-US,en',
                'Accept': 'application/json'
            },
            signal: requestAbortController.signal
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
            throw new Error(`Geocoding failed: ${response.status}`);
        }
        
        const data = await response.json();
        
        // Handle both array and object responses
        const resultsArray = Array.isArray(data) ? data : (data.results || []);
        
        const results = resultsArray
            .filter(item => item && item.lat && item.lon) // Filter out invalid results
            .map(item => ({
                display_name: item.display_name || item.name || normalizedQuery,
                lat: parseFloat(item.lat),
                lon: parseFloat(item.lon),
                type: item.type || 'address',
                importance: item.importance || 0,
                address: item.address || {}
            }))
            .sort((a, b) => b.importance - a.importance); // Sort by importance
        
        // Cache results
        if (results.length > 0) {
            geocodeCache.set(cacheKey, {
                results: results,
                timestamp: Date.now()
            });
            
            // Limit cache size
            if (geocodeCache.size > 100) {
                const firstKey = geocodeCache.keys().next().value;
                geocodeCache.delete(firstKey);
            }
        }
        
        return results;
    } catch (error) {
        if (error.name === 'AbortError') {
            return [];
        }
        console.error('Geocoding error:', error);
        return [];
    }
}

async function reverseGeocode(lat, lon) {
    try {
        // Use Nominatim reverse geocoding
        const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&addressdetails=1`;
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'SpaceSelfie/1.0 (https://spaceselfie.app)',
                'Accept-Language': 'en-US,en',
                'Accept': 'application/json'
            }
        });
        
        if (!response.ok) {
            throw new Error('Reverse geocoding failed');
        }
        
        const data = await response.json();
        return data.display_name || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    } catch (error) {
        console.error('Reverse geocoding error:', error);
        return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    }
}

/**
 * Initialize location autocomplete
 */
function initLocationAutocomplete() {
    const locationField = document.getElementById('locationName');
    const dropdown = document.getElementById('autocompleteDropdown');
    const statusEl = document.getElementById('locationStatus');
    let selectedIndex = -1;
    let currentResults = [];
    
    // Debounced geocoding with faster response
    locationField.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        
        // Clear previous timeout
        if (geocodeTimeout) {
            clearTimeout(geocodeTimeout);
        }
        
        // Hide dropdown if query is too short
        if (query.length < 3) {
            dropdown.classList.remove('visible');
            statusEl.textContent = '';
            statusEl.className = 'location-status';
            currentResults = [];
            return;
        }
        
        // Show funny loading message instead of "Searching..."
        statusEl.textContent = 'It takes a while for space satellites to find addresses...';
        statusEl.className = 'location-status loading';
        
        // Faster debounce - 150ms instead of 300ms
        geocodeTimeout = setTimeout(async () => {
            try {
                const results = await geocodeAddress(query);
                
                // Simple check: only ignore if field is now empty or query is much shorter
                const currentValue = locationField.value.trim();
                if (currentValue.length === 0 || currentValue.length < query.length - 5) {
                    return; // User cleared field or deleted a lot, ignore results
                }
                
                currentResults = results;
                selectedIndex = -1;
                
                if (results.length === 0) {
                    dropdown.classList.remove('visible');
                    statusEl.textContent = 'No locations found. Try a more specific address.';
                    statusEl.className = 'location-status error';
                } else {
                    renderAutocompleteResults(results);
                    dropdown.classList.add('visible');
                    statusEl.textContent = '';
                    statusEl.className = 'location-status';
                }
            } catch (error) {
                // Network error or API failure - keep showing loading message or show retry message
                const currentValue = locationField.value.trim();
                if (currentValue.length > 0 && currentValue.length >= query.length - 5) {
                    // Only show error if field still has content
                    statusEl.textContent = 'Geocoding service unavailable. Please try again.';
                    statusEl.className = 'location-status error';
                    dropdown.classList.remove('visible');
                }
                console.error('Geocoding failed:', error);
            }
        }, 150); // Reduced from 300ms to 150ms
    });
    
    // Handle keyboard navigation
    locationField.addEventListener('keydown', (e) => {
        if (!dropdown.classList.contains('visible') || currentResults.length === 0) {
            return;
        }
        
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            selectedIndex = Math.min(selectedIndex + 1, currentResults.length - 1);
            updateSelectedItem();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            selectedIndex = Math.max(selectedIndex - 1, -1);
            updateSelectedItem();
        } else if (e.key === 'Enter' && selectedIndex >= 0) {
            e.preventDefault();
            selectLocation(currentResults[selectedIndex]);
        } else if (e.key === 'Escape') {
            dropdown.classList.remove('visible');
            if (locationField.value.trim().length === 0) {
                statusEl.textContent = '';
                statusEl.className = 'location-status';
            }
        }
    });
    
    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
        if (!locationField.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.classList.remove('visible');
        }
    });
    
    function renderAutocompleteResults(results) {
        dropdown.innerHTML = '';
        results.forEach((result, index) => {
            const item = document.createElement('div');
            item.className = 'autocomplete-item';
            item.dataset.index = index;
            
            // Truncate long display names
            const displayName = result.display_name.length > 80 
                ? result.display_name.substring(0, 80) + '...'
                : result.display_name;
            
            item.innerHTML = `
                <div class="autocomplete-item-name">${displayName}</div>
                <div class="autocomplete-item-details">${result.lat.toFixed(4)}°, ${result.lon.toFixed(4)}°</div>
            `;
            
            item.addEventListener('click', () => selectLocation(result));
            item.addEventListener('mouseenter', () => {
                selectedIndex = index;
                updateSelectedItem();
            });
            
            dropdown.appendChild(item);
        });
    }
    
    function updateSelectedItem() {
        const items = dropdown.querySelectorAll('.autocomplete-item');
        items.forEach((item, index) => {
            if (index === selectedIndex) {
                item.classList.add('selected');
            } else {
                item.classList.remove('selected');
            }
        });
    }
    
    function selectLocation(result) {
        locationField.value = result.display_name;
        locationField.classList.remove('has-placeholder');
        
        // Set coordinates
        document.getElementById('latitude').value = result.lat.toFixed(6);
        document.getElementById('longitude').value = result.lon.toFixed(6);
        
        // Hide dropdown
        dropdown.classList.remove('visible');
        statusEl.textContent = '✓ Location selected';
        statusEl.className = 'location-status success';
        
        // Clear results
        currentResults = [];
        selectedIndex = -1;
    }
}

/**
 * Set default date to today
 */
function setDefaultDate() {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    document.getElementById('eventDate').value = now.toISOString().slice(0, 16);
}

/**
 * Set default placeholder values for form fields
 */
function setDefaultPlaceholders() {
    const eventNameField = document.getElementById('eventName');
    const locationField = document.getElementById('locationName');
    const latitudeField = document.getElementById('latitude');
    const longitudeField = document.getElementById('longitude');
    
    // Set default values
    eventNameField.value = 'Visit to Paris';
    locationField.value = 'Eiffel Tower, Paris, France';
    
    // Set Eiffel Tower coordinates immediately so form works even before geocode completes
    latitudeField.value = '48.8584';
    longitudeField.value = '2.2945';
    
    // Also show location confirmed status
    const statusEl = document.querySelector('.location-status');
    if (statusEl) {
        statusEl.textContent = '✓ Location ready';
        statusEl.className = 'location-status success';
    }
    
    // Optionally try to get more precise coordinates in background
    geocodeAddress('Eiffel Tower, Paris, France').then(results => {
        if (results.length > 0) {
            const result = results[0];
            latitudeField.value = result.lat.toFixed(6);
            longitudeField.value = result.lon.toFixed(6);
        }
    }).catch(() => {
        // Already have fallback coordinates set, so no action needed
    });
    
    // Mark fields as having placeholder values
    eventNameField.classList.add('has-placeholder');
    locationField.classList.add('has-placeholder');
    
    // Remove placeholder class when user starts typing
    [eventNameField, locationField].forEach(field => {
        field.addEventListener('input', function() {
            if (this.value.trim() !== '') {
                this.classList.remove('has-placeholder');
            } else {
                this.classList.add('has-placeholder');
            }
        });
        
        field.addEventListener('focus', function() {
            // Keep placeholder styling on focus if value matches default
            if (this.classList.contains('has-placeholder')) {
                // User can still see it's a placeholder
            }
        });
    });
}

/**
 * Utility functions
 */
function formatDateTime(date) {
    return date.toLocaleString('en-US', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short'
    });
}

// Fun loading messages array
const loadingMessages = [
    'Beep boop... Phoning home...',
    'Engaging warp drive...',
    'Scanning for ISS signatures...',
    'Making it so...',
    'Calculating orbital trajectories...'
];

let loadingMessageInterval = null;

function showLoading(show) {
    const overlay = document.getElementById('loadingOverlay');
    const loadingText = overlay.querySelector('.loading-text');
    
    if (show) {
        // Start with a random message
        let currentIndex = Math.floor(Math.random() * loadingMessages.length);
        loadingText.textContent = loadingMessages[currentIndex];
        overlay.classList.add('visible');
        
        // Clear any existing interval
        if (loadingMessageInterval) {
            clearInterval(loadingMessageInterval);
        }
        
        // Cycle through messages every 3 seconds
        loadingMessageInterval = setInterval(() => {
            currentIndex = (currentIndex + 1) % loadingMessages.length;
            loadingText.textContent = loadingMessages[currentIndex];
        }, 3000);
    } else {
        overlay.classList.remove('visible');
        // Clear the interval when loading stops
        if (loadingMessageInterval) {
            clearInterval(loadingMessageInterval);
            loadingMessageInterval = null;
        }
    }
}

function setButtonLoading(loading) {
    const btn = document.getElementById('submitBtn');
    if (loading) {
        btn.disabled = true;
        btn.innerHTML = '<div class="spinner"></div> Calculating...';
    } else {
        btn.disabled = false;
        btn.innerHTML = '<span class="btn-text">🔭 Find ISS</span>';
    }
}

// Famous locations for quick testing
const FAMOUS_LOCATIONS = {
    'Eiffel Tower': { lat: 48.8584, lon: 2.2945 },
    'Statue of Liberty': { lat: 40.6892, lon: -74.0445 },
    'Sydney Opera House': { lat: -33.8568, lon: 151.2153 },
    'Big Ben': { lat: 51.5007, lon: -0.1246 },
    'Colosseum': { lat: 41.8902, lon: 12.4922 },
    'Taj Mahal': { lat: 27.1751, lon: 78.0421 },
    'Golden Gate Bridge': { lat: 37.8199, lon: -122.4783 },
    'Christ the Redeemer': { lat: -22.9519, lon: -43.2105 }
};

/**
 * Setup share buttons for downloading and sharing the report
 */
function setupShareButtons(data) {
    const downloadBtn = document.getElementById('downloadBtn');
    const twitterBtn = document.getElementById('twitterBtn');
    
    // Download button - captures the result card as a high-quality screenshot
    downloadBtn.onclick = async () => {
        downloadBtn.disabled = true;
        downloadBtn.innerHTML = '⏳ Generating...';
        
        try {
            const resultCard = document.getElementById('resultCard');
            const shareSection = document.getElementById('shareSection');
            
            if (!resultCard) {
                throw new Error('Result card not found');
            }
            
            // Temporarily hide share buttons for cleaner screenshot
            if (shareSection) {
                shareSection.style.display = 'none';
            }
            
            // Use html2canvas to capture the result card
            const canvas = await html2canvas(resultCard, {
                backgroundColor: '#000000',
                scale: 2, // 2x resolution for high quality
                useCORS: true,
                allowTaint: true,
                logging: false,
                // Ignore images that fail to load (CORS issues with NASA images)
                ignoreElements: (element) => {
                    // Don't ignore anything - let html2canvas handle failures gracefully
                    return false;
                },
                onclone: (clonedDoc) => {
                    // Hide any broken images in the clone
                    const images = clonedDoc.querySelectorAll('img');
                    images.forEach(img => {
                        if (!img.complete || img.naturalHeight === 0) {
                            img.style.display = 'none';
                        }
                    });
                }
            });
            
            // Restore share buttons
            if (shareSection) {
                shareSection.style.display = '';
            }
            
            // Convert canvas to blob and download
            canvas.toBlob((blob) => {
                if (!blob) {
                    alert('Could not generate image. Please try again.');
                    return;
                }
                
                const blobUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = `space-selfie-${data.event_name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.png`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                // Clean up blob URL
                setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
            }, 'image/png', 1.0);
            
        } catch (error) {
            console.error('Error generating report:', error);
            alert('Could not generate report image. Please try again.');
            
            // Restore share buttons on error
            const shareSection = document.getElementById('shareSection');
            if (shareSection) {
                shareSection.style.display = '';
            }
        } finally {
            downloadBtn.disabled = false;
            downloadBtn.innerHTML = 'DOWNLOAD LOG';
        }
    };
    
    // Twitter share button
    twitterBtn.onclick = () => {
        // Create a compelling tweet text
        const distance = data.pass_details.min_distance_km.toFixed(0);
        const crewCount = data.astronauts?.length || 0;
        const crewNames = data.astronauts?.slice(0, 2).map(a => a.name.split(' ').pop()).join(' & ');
        const crewText = crewNames ? `with ${crewNames} ${crewCount > 2 ? `+${crewCount-2} others` : ''} aboard` : '';
        
        const text = encodeURIComponent(
            `I had a cosmic connection! 🛸✨\n\n` +
            `The ISS was only ${distance}km overhead during my ${data.event_name}!\n` +
            `${crewText ? `Astronauts ${crewText} were watching Earth right then.` : ''}\n\n` +
            `Find your cosmic moment 👇\n` +
            `spaceselfie.app`
        );
        window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank');
    };
}
