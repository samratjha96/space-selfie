#!/bin/bash
# Run the Space Selfie application

echo "🛸 Starting Space Selfie..."
echo ""
echo "Backend will run on: http://localhost:5050"
echo "Open index.html in your browser to use the app"
echo ""
echo "Press Ctrl+C to stop"
echo ""

cd "$(dirname "$0")"
uv run python app.py
