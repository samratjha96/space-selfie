# NASA EPIC Integration Plan

## Goal
Replace the random ISS image with a **real photo of Earth from space** taken on the user's selected date, using NASA's EPIC (Earth Polychromatic Imaging Camera) API.

## What is EPIC?
- Camera aboard the DSCOVR satellite, 1 million miles from Earth
- Takes full-disk photos of Earth multiple times per day
- Data available from 2015 to present
- **Free, no API key required** for basic access

## API Details

### Endpoint to get available images for a date:
```
GET https://epic.gsfc.nasa.gov/api/natural/date/YYYY-MM-DD
```

### Response format:
```json
[
  {
    "identifier": "20240615004554",
    "caption": "This image was taken by NASA's EPIC camera...",
    "image": "epic_1b_20240615004554",
    "date": "2024-06-15 00:45:54",
    "centroid_coordinates": {
      "lat": -5.23,
      "lon": 172.61
    }
  }
]
```

### Image URL format:
```
https://epic.gsfc.nasa.gov/archive/natural/YYYY/MM/DD/png/{image_name}.png
```

For thumbnails (faster loading):
```
https://epic.gsfc.nasa.gov/archive/natural/YYYY/MM/DD/thumbs/{image_name}.jpg
```

## Implementation Tasks

### Task 1: Backend - Add EPIC API function
- [ ] Create `get_earth_image_for_date(date)` function in `app.py`
- [ ] Handle dates before 2015 (EPIC didn't exist) - use fallback
- [ ] Handle dates with no data - find nearest available date
- [ ] Return image URL, date, and caption
- [ ] Cache results to avoid repeated API calls

### Task 2: Backend - Update spaceselfie/generate endpoint
- [ ] Replace `get_iss_image()` call with `get_earth_image_for_date()`
- [ ] Pass the user's target date to the function
- [ ] Include earth_image in response instead of iss_image

### Task 3: Frontend - Update display
- [ ] Rename section from "View from the ISS" to "Earth from Space"
- [ ] Update caption to show the actual date of the photo
- [ ] Handle loading state for the image

### Task 4: Rebuild and test
- [ ] Rebuild Docker image
- [ ] Test with various dates (recent, 2015, before 2015)
- [ ] Verify image loads correctly

## Edge Cases to Handle

1. **Date before 2015**: EPIC didn't exist. Fallback to ISS image or show message.
2. **Date in the future**: Use most recent available date.
3. **Date with no images**: Some days may have gaps. Find nearest date.
4. **API timeout**: Use cached/fallback image.

## Files to Modify

1. `/Users/samratj/Documents/scratch/space-selfie/app.py`
   - Add `get_earth_image_for_date()` function
   - Modify `generate_space_selfie()` to use it

2. `/Users/samratj/Documents/scratch/space-selfie/index.html`
   - Update section title and styling

3. `/Users/samratj/Documents/scratch/space-selfie/app.js`
   - Update to use `earth_image` instead of `iss_image`
   - Show actual photo date in caption

## Testing Commands

```bash
# Test EPIC API for a specific date
curl -s "https://epic.gsfc.nasa.gov/api/natural/date/2024-06-15" | python3 -m json.tool

# Test image URL works
curl -I "https://epic.gsfc.nasa.gov/archive/natural/2024/06/15/thumbs/epic_1b_20240615004554.jpg"
```

## Status
- [x] Plan created
- [x] Task 1: Backend EPIC function ✅
- [x] Task 2: Backend endpoint update ✅
- [x] Task 3: Frontend update ✅
- [x] Task 4: Rebuild and test ✅

## Completed: December 16, 2025

All tests passing:
- Recent dates: Shows actual Earth photo from that day
- Old dates (pre-2015): Shows fallback with explanation
- Image URLs verified accessible
- Frontend displays circular Earth image with date caption
