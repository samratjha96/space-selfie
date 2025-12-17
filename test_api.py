#!/usr/bin/env python3
"""Quick API test script"""

import requests
import json

BASE_URL = "http://localhost:5050/api"

def test_health():
    print("Testing /api/health...")
    r = requests.get(f"{BASE_URL}/health")
    print(f"  Status: {r.status_code}")
    print(f"  Response: {r.json()}")
    return r.status_code == 200

def test_iss_current():
    print("\nTesting /api/iss/current...")
    r = requests.get(f"{BASE_URL}/iss/current")
    print(f"  Status: {r.status_code}")
    data = r.json()
    print(f"  ISS Position: {data.get('position', {})}")
    print(f"  Astronauts: {data.get('astronaut_count', 0)} on ISS")
    return r.status_code == 200

def test_space_selfie():
    print("\nTesting /api/spaceselfie/generate...")
    payload = {
        "latitude": 40.7128,
        "longitude": -74.0060,
        "date": "2025-12-15T14:30:00",
        "event_name": "Test Event",
        "location_name": "New York City"
    }
    r = requests.post(f"{BASE_URL}/spaceselfie/generate", json=payload)
    print(f"  Status: {r.status_code}")
    data = r.json()
    if r.status_code == 200:
        print(f"  Pass found: {data.get('pass_found', False)}")
        if 'pass_details' in data:
            print(f"  Closest time: {data['pass_details']['closest_time']}")
            print(f"  Distance: {data['pass_details']['min_distance_km']} km")
    else:
        print(f"  Error: {data.get('error', 'Unknown')}")
    return r.status_code == 200

def test_certificate():
    print("\nTesting /api/spaceselfie/certificate...")
    # First get a space selfie
    payload = {
        "latitude": 40.7128,
        "longitude": -74.0060,
        "date": "2025-12-15T14:30:00",
        "event_name": "Test Event",
        "location_name": "New York City"
    }
    r = requests.post(f"{BASE_URL}/spaceselfie/generate", json=payload)
    if r.status_code == 200:
        data = r.json()
        # Generate certificate
        cert_r = requests.post(f"{BASE_URL}/spaceselfie/certificate", json=data)
        print(f"  Status: {cert_r.status_code}")
        if cert_r.status_code == 200:
            cert_data = cert_r.json()
            print(f"  Image generated: {len(cert_data.get('image_base64', ''))} bytes")
            return True
    return False

if __name__ == "__main__":
    print("=" * 50)
    print("Space Selfie API Tests")
    print("=" * 50)
    
    results = []
    results.append(("Health Check", test_health()))
    results.append(("ISS Current", test_iss_current()))
    results.append(("Space Selfie", test_space_selfie()))
    results.append(("Certificate", test_certificate()))
    
    print("\n" + "=" * 50)
    print("Results:")
    print("=" * 50)
    for name, passed in results:
        status = "✅ PASS" if passed else "❌ FAIL"
        print(f"  {name}: {status}")
