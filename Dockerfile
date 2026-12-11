# THE CORPORATE UNIVERSE - production image for Fly.io
# Node 24 is required for the built-in node:sqlite module.

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3002
ENV DB_PATH=/data/corporate-universe.db

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist
COPY server ./server

# Fly mounts the persistent volume at /data.
RUN mkdir -p /data
EXPOSE 3002
CMD ["npm", "start"]
