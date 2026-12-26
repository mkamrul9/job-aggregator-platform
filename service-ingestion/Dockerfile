# service-ingestion/Dockerfile
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# New volumes take their owner from this folder
RUN mkdir -p /app/data/state && chown -R node:node /app/data
USER node

EXPOSE 5000
CMD ["node", "index.js"]
