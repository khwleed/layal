# Production image for Taraweeh Tracker (Railway, Fly.io, Render or any Docker host).
# Mount a persistent volume at /data so the SQLite database survives restarts.
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN mkdir -p listings && npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    DATABASE_PATH=/data/taraweeh.db \
    PORT=3000
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
# Real masjid listings (OpenStreetMap, ODbL), if generated with npm run fetch:london
COPY --from=build /app/listings ./listings
RUN mkdir -p /data
EXPOSE 3000
CMD ["npm", "start"]
