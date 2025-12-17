/**
 * Space Selfie - Frontend Application
 * Find when the ISS flew over your special moments
 */

// Use relative path - works with nginx proxy or direct backend access
const API_BASE = window.location.port === '5050' ? 'http://localhost:5050/api' : '/api';

// State
let currentResult = null;

// Initialize app
document.addEventListener('DOMContentLoaded', () => {
    initStars();
    initISSTracker();
    initForm();
    initPresetButtons();
    initLocationDetection();
    setDefaultDate();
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
    setInterval(updateISSPosition, 5000);
}

async function updateISSPosition() {
    try {
        const response = await fetch(`${API_BASE}/iss/current`);
        if (response.ok) {
            const data = await response.json();
            document.getElementById('issLat').textContent = data.position.latitude.toFixed(2);
            document.getElementById('issLon').textContent = data.position.longitude.toFixed(2);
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
    const latitude = parseFloat(document.getElementById('latitude').value);
    const longitude = parseFloat(document.getElementById('longitude').value);
    const eventDate = document.getElementById('eventDate').value;
    
    // Validate
    if (!eventName || !locationName || isNaN(latitude) || isNaN(longitude) || !eventDate) {
        alert('Please fill in all fields');
        return;
    }
    
    if (latitude < -90 || latitude > 90) {
        alert('Latitude must be between -90 and 90');
        return;
    }
    
    if (longitude < -180 || longitude > 180) {
        alert('Longitude must be between -180 and 180');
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
        displayError('Could not connect to the server. Make sure the backend is running on port 5050.');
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
    document.getElementById('resultTitle').textContent = 'Cosmic Connection Found!';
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
    
    // Update title with expedition name if available
    if (data.expedition) {
        astronautTitle.innerHTML = `👨‍🚀 ${data.expedition} Crew`;
    } else {
        astronautTitle.innerHTML = `👨‍🚀 Astronauts Aboard`;
    }
    
    if (data.astronauts && data.astronauts.length > 0) {
        data.astronauts.forEach(astronaut => {
            const card = document.createElement('div');
            card.className = 'astronaut-card';
            
            // Role-based styling
            const isCommander = astronaut.role && astronaut.role.toLowerCase().includes('commander');
            const roleEmoji = isCommander ? '⭐' : '👨‍🚀';
            const placeholderClass = isCommander ? 'astronaut-photo-placeholder commander' : 'astronaut-photo-placeholder';
            
            // Use placeholder (Space Devs images have auth issues)
            const photoHtml = `<div class="${placeholderClass}">${roleEmoji}</div>`;
            
            // Name with Wikipedia link
            const wikiUrl = astronaut.wiki_url || `https://en.wikipedia.org/wiki/${encodeURIComponent(astronaut.name.replace(/ /g, '_'))}`;
            const nameHtml = `<a href="${wikiUrl}" target="_blank" rel="noopener" class="astronaut-name" title="Learn more about ${astronaut.name} on Wikipedia">${astronaut.name}<span class="astronaut-wiki-icon">🔗</span></a>`;
            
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
    
    // Earth Image from NASA EPIC
    if (data.earth_image && data.earth_image.url) {
        const earthImageSection = document.getElementById('earthImageSection');
        const earthImage = document.getElementById('earthImage');
        const earthCaption = document.getElementById('earthImageCaption');
        
        earthImage.src = data.earth_image.url;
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
    
    // Draw map after results are visible (need small delay for layout)
    requestAnimationFrame(() => {
        drawMap(data);
    });
    
    // Scroll to results
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    
    // Background - darker for better contrast
    ctx.fillStyle = '#0d1421';
    ctx.fillRect(0, 0, width, height);
    
    // Draw grid lines with better visibility
    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 1;
    
    // Latitude lines with labels
    for (let lat = -60; lat <= 60; lat += 30) {
        const y = latToY(lat, height);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
        
        // Label
        ctx.fillStyle = '#4a6580';
        ctx.font = '10px Inter, sans-serif';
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
    
    // Draw ISS orbit band (51.6 degree inclination) with better visibility
    ctx.fillStyle = 'rgba(74, 144, 217, 0.15)';
    const topY = latToY(51.6, height);
    const bottomY = latToY(-51.6, height);
    ctx.fillRect(0, topY, width, bottomY - topY);
    
    // Draw orbit band borders
    ctx.strokeStyle = 'rgba(74, 144, 217, 0.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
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
    
    // Pulse animation circle (larger glow)
    ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
    ctx.beginPath();
    ctx.arc(locX, locY, 18, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = 'rgba(16, 185, 129, 0.4)';
    ctx.beginPath();
    ctx.arc(locX, locY, 10, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(locX, locY, 6, 0, Math.PI * 2);
    ctx.fill();
    
    // White center dot for visibility
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(locX, locY, 2, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw ISS position at closest approach
    const issX = lonToX(data.pass_details.iss_position.longitude, width);
    const issY = latToY(data.pass_details.iss_position.latitude, height);
    
    // ISS marker with glow
    ctx.fillStyle = 'rgba(251, 191, 36, 0.3)';
    ctx.beginPath();
    ctx.arc(issX, issY, 14, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(issX, issY, 8, 0, Math.PI * 2);
    ctx.fill();
    
    // White center for ISS
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(issX, issY, 3, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw line between location and ISS with better visibility
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.moveTo(locX, locY);
    ctx.lineTo(issX, issY);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Distance label with background
    const midX = (locX + issX) / 2;
    const midY = (locY + issY) / 2;
    const distText = `${data.pass_details.min_distance_km.toFixed(0)} km`;
    ctx.font = 'bold 11px Inter, sans-serif';
    const textWidth = ctx.measureText(distText).width;
    
    // Background pill for distance
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.beginPath();
    ctx.roundRect(midX - textWidth/2 - 6, midY - 15, textWidth + 12, 18, 9);
    ctx.fill();
    
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center';
    ctx.fillText(distText, midX, midY - 3);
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
            document.getElementById('eventName').value = btn.dataset.value;
        });
    });
}

/**
 * Location detection
 */
function initLocationDetection() {
    document.getElementById('detectLocation').addEventListener('click', () => {
        if ('geolocation' in navigator) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    document.getElementById('latitude').value = position.coords.latitude.toFixed(6);
                    document.getElementById('longitude').value = position.coords.longitude.toFixed(6);
                },
                (error) => {
                    alert('Could not detect location: ' + error.message);
                }
            );
        } else {
            alert('Geolocation is not supported by your browser');
        }
    });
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

function showLoading(show) {
    document.getElementById('loadingOverlay').classList.toggle('visible', show);
}

function setButtonLoading(loading) {
    const btn = document.getElementById('submitBtn');
    if (loading) {
        btn.disabled = true;
        btn.innerHTML = '<div class="spinner"></div> Calculating...';
    } else {
        btn.disabled = false;
        btn.innerHTML = '<span class="btn-text">🔭 Find My Space Selfie</span>';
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
    
    // Download button - generates report image
    downloadBtn.onclick = async () => {
        downloadBtn.disabled = true;
        downloadBtn.innerHTML = '⏳ Generating...';
        
        try {
            const response = await fetch(`${API_BASE}/spaceselfie/report-image`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            
            if (response.ok) {
                const result = await response.json();
                
                // Convert base64 to blob for reliable download
                const base64Data = result.image_base64;
                const byteCharacters = atob(base64Data);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: 'image/png' });
                
                // Create download link with blob URL
                const blobUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = `space-selfie-${data.event_name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.png`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                // Clean up blob URL
                setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
            } else {
                alert('Could not generate report image. Please try again.');
            }
        } catch (error) {
            console.error('Error generating report:', error);
            alert('Could not generate report image. Please try again.');
        } finally {
            downloadBtn.disabled = false;
            downloadBtn.innerHTML = '⬇️ Download Report';
        }
    };
    
    // Twitter share button
    twitterBtn.onclick = () => {
        const text = encodeURIComponent(
            `🛸 The ISS flew ${data.pass_details.min_distance_km.toFixed(0)}km over "${data.event_name}" at ${data.location_name}! ` +
            `${data.astronauts?.length || 0} astronauts were aboard. Find your cosmic connection at spaceselfie.app`
        );
        window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank');
    };
}
