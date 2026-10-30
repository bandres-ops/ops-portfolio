# Stage 1: Build & Dependencies
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies for node-gyp (if needed by bcrypt or others)
RUN apk add --no-cache python3 make g++ 

COPY identifikte-events-api/package.json identifikte-events-api/package-lock.json ./
RUN npm ci

# Keep build tooling out of the runtime image while retaining native production modules.
RUN npm prune --omit=dev

COPY identifikte-events-api/ .

# Stage 2: Production Image
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Don't run as root
RUN apk add --no-cache postgresql-client && \
    addgroup -S appgroup && \
    adduser -S appuser -G appgroup

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/src ./src
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/db ./db
# cardPrintRenderer resolves ../../../shared relative to /app/src/services.
# This pure CommonJS module has no external runtime dependencies.
COPY shared/cardLayoutGeometry.cjs /shared/cardLayoutGeometry.cjs
COPY --from=builder /app/public ./public

# Uploads directory
RUN mkdir -p /app/uploads && chown -R appuser:appgroup /app/uploads

USER appuser

EXPOSE 5000

CMD ["node", "src/index.js"]
