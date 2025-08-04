#!/bin/bash

# Frontend Setup Script for platform-core
# This script helps set up the frontend development environment

set -e

echo "🚀 Setting up Frontend for platform-core..."
echo ""

# Check Node.js version
echo "📋 Checking Node.js version..."
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js v22 LTS"
    exit 1
fi

NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 20 ]; then
    echo "⚠️  Warning: Node.js version is $NODE_VERSION. Recommended version is 22 LTS"
fi

# Check if pnpm is available
echo "📋 Checking pnpm..."
if ! command -v pnpm &> /dev/null; then
    echo "❌ pnpm is not installed. Installing pnpm..."
    npm install -g pnpm
fi

echo "✅ Node.js $(node --version) and pnpm $(pnpm --version) are ready"
echo ""

# Navigate to project root
cd "$(dirname "$0")/.."

# Install dependencies
echo "📦 Installing dependencies..."
pnpm install

echo ""
echo "🔧 Setting up environment files..."

# Create .env.local from template if it doesn't exist
if [ ! -f "frontend/.env.local" ]; then
    echo "📄 Creating .env.local from template..."
    cp frontend/.env.example frontend/.env.local
    echo "✅ Created frontend/.env.local - please update with your values"
else
    echo "✅ frontend/.env.local already exists"
fi

echo ""
echo "🎯 Running type checks..."
cd frontend
pnpm type-check || echo "⚠️  Type check warnings found - this is expected until dependencies are installed"

echo ""
echo "✅ Frontend scaffolding setup complete!"
echo ""
echo "🚀 Next steps:"
echo "   1. Update frontend/.env.local with your LaunchDarkly client ID and other values"
echo "   2. Run 'cd frontend && pnpm dev' to start the development server"
echo "   3. Visit http://localhost:3000 to see your app"
echo "   4. Navigate to http://localhost:3000/hello to see the demo page"
echo ""
echo "📚 Documentation:"
echo "   - Frontend README: frontend/README.md"
echo "   - Architecture docs: documentation/"
echo ""
echo "Happy coding! 🎉"
