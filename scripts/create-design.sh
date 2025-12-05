#!/bin/bash

# Script to easily create designs from schema files
# Usage: ./scripts/create-design.sh <schema-file> <channel-id>

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_step() {
    echo -e "${GREEN}[STEP]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check arguments
if [ "$#" -ne 2 ]; then
    echo "Usage: $0 <schema-file> <channel-id>"
    echo ""
    echo "Examples:"
    echo "  $0 test/mocks/login-page.json nemdnfei"
    echo "  $0 test/mocks/dashboard-page.json my-channel-123"
    echo ""
    echo "Available schema files:"
    find test/mocks -name "*.json" -type f 2>/dev/null | sed 's/^/  /' || echo "  No schema files found in test/mocks/"
    exit 1
fi

SCHEMA_FILE="$1"
CHANNEL_ID="$2"

# Check if schema file exists
if [ ! -f "$SCHEMA_FILE" ]; then
    print_error "Schema file not found: $SCHEMA_FILE"
    exit 1
fi

print_step "🎨 Creating Figma design from schema"
echo "Schema file: $SCHEMA_FILE"
echo "Channel ID: $CHANNEL_ID"
echo ""

# Check if WebSocket server is running
print_step "🔍 Checking if WebSocket server is running..."
if ! curl -s -f http://localhost:3055/status > /dev/null 2>&1; then
    print_warning "WebSocket server doesn't seem to be running on port 3055"
    print_warning "Please start it with: bun run socket"
    echo ""
    read -p "Continue anyway? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
else
    print_step "✅ WebSocket server is running"
fi

# Check if Figma plugin is connected
print_step "🔗 Make sure your Figma plugin is running and connected to channel: $CHANNEL_ID"
read -p "Press Enter when ready..."

# Run the CLI command
print_step "🚀 Executing design creation..."
bun run cli "$SCHEMA_FILE" "$CHANNEL_ID"

if [ $? -eq 0 ]; then
    print_step "🎉 Design creation completed successfully!"
else
    print_error "❌ Design creation failed"
    exit 1
fi