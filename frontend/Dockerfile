# Stage 1: Build stage
FROM node:22-alpine AS builder

WORKDIR /app

# Copy root monorepo files
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

# Install dependencies
RUN npm ci

# Copy frontend source
COPY frontend/ ./frontend/

WORKDIR /app/frontend

# Ensure Linux musl native binding for Tailwind v4 oxide (npm optional dep workaround)
RUN npm install --no-save "@tailwindcss/oxide-linux-x64-musl@$(node -p "require('./node_modules/@tailwindcss/oxide/package.json').version")"

# Build Next.js app in standalone mode
ARG BACKEND_INTERNAL_URL=http://backend:4000
ARG NEXT_PUBLIC_API_URL=/api/v1
ENV BACKEND_INTERNAL_URL=${BACKEND_INTERNAL_URL}
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Stage 2: Production runner stage
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1

USER node

# Copy standalone build output
COPY --chown=node:node --from=builder /app/frontend/.next/standalone ./
COPY --chown=node:node --from=builder /app/frontend/.next/static ./frontend/.next/static
COPY --chown=node:node --from=builder /app/frontend/public ./frontend/public

WORKDIR /app/frontend

EXPOSE 3000

CMD ["node", "server.js"]
