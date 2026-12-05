# Build from the app/ folder: docker build -f services/intake-api/Dockerfile .
FROM node:22-alpine
WORKDIR /app/services/intake-api
COPY services/intake-api/package*.json ./
RUN npm ci --omit=dev
COPY shared /app/shared
COPY services/intake-api/src ./src
ENV PORT=4000
EXPOSE 4000
CMD ["node", "src/server.js"]
