FROM node:24-bookworm-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm test && npm run build

FROM node:24-bookworm-slim AS backend
WORKDIR /backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY backend/ ./
RUN npm run build
ENV NODE_ENV=production
USER node
EXPOSE 3100
CMD ["node", "dist/src/main.js"]

# Compose keeps the existing single-origin HTTP and WebSocket endpoint.
FROM backend AS app
COPY --from=frontend /frontend/dist ./dist/web
