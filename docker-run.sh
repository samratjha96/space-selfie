#!/bin/bash
# Run Space Selfie in Docker

set -e

IMAGE_NAME="space-selfie"
CONTAINER_NAME="space-selfie"
PORT="${PORT:-3000}"

echo "🛸 Space Selfie - Docker Runner"
echo ""

# Check if container is already running
if docker ps -q -f name=$CONTAINER_NAME 2>/dev/null | grep -q .; then
    echo "Container already running. Stopping..."
    docker stop $CONTAINER_NAME >/dev/null
    docker rm $CONTAINER_NAME >/dev/null
fi

# Check if container exists but stopped
if docker ps -aq -f name=$CONTAINER_NAME 2>/dev/null | grep -q .; then
    echo "Removing old container..."
    docker rm $CONTAINER_NAME >/dev/null
fi

# Build if image doesn't exist or --build flag passed
if [[ "$1" == "--build" ]] || ! docker image inspect $IMAGE_NAME >/dev/null 2>&1; then
    echo "Building Docker image..."
    docker build -t $IMAGE_NAME .
fi

echo ""
echo "Starting container..."
docker run -d --name $CONTAINER_NAME -p $PORT:80 $IMAGE_NAME

echo ""
echo "Waiting for services to start..."
sleep 3

# Health check
if curl -sf http://localhost:$PORT/api/health >/dev/null 2>&1; then
    echo ""
    echo "✅ Space Selfie is running!"
    echo ""
    echo "🌐 Open http://localhost:$PORT in your browser"
    echo ""
    echo "To stop: docker stop $CONTAINER_NAME"
    echo "To view logs: docker logs -f $CONTAINER_NAME"
else
    echo ""
    echo "❌ Container may still be starting. Check logs with:"
    echo "   docker logs $CONTAINER_NAME"
fi
