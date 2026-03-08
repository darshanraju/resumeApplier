FROM node:20-slim

# Install system dependencies for better-sqlite3 and Playwright
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files and install dependencies
COPY package.json package-lock.json ./
RUN npm ci

# Install Playwright Chromium with system deps
RUN npx playwright install --with-deps chromium

# Copy source and build
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Create data directory for SQLite volume mount
RUN mkdir -p /data

CMD ["node", "dist/index.js"]
