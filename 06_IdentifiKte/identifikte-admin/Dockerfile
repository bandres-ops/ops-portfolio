# Stage 1: Build Frontend
FROM node:22-alpine AS builder

WORKDIR /app

COPY identifikte-admin/package.json identifikte-admin/package-lock.json identifikte-admin/.npmrc ./
# npm ci runs postinstall, which verifies and applies the pinned security patch.
COPY identifikte-admin/scripts/apply-secure-storage-fail-closed-patch.mjs ./scripts/apply-secure-storage-fail-closed-patch.mjs
COPY identifikte-admin/patches/capacitor-secure-storage-plugin+0.13.0/ ./patches/capacitor-secure-storage-plugin+0.13.0/
RUN npm ci

COPY identifikte-admin/ .
# Vite resolves the editor's relative import to /shared during compilation.
COPY shared/cardLayoutGeometry.cjs shared/stagingApiConfig.cjs /shared/
# We assume the build command is "npm run build" and it outputs to "dist"
RUN npm run build

# Stage 2: Production Nginx Server
FROM nginx:alpine

# Remove default nginx config
RUN rm -rf /usr/share/nginx/html/*

# Copy built assets
COPY --from=builder /app/dist /usr/share/nginx/html

# Add custom Nginx config if needed for client-side routing (React Router / React)
COPY identifikte-admin/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
