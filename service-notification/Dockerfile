# service-notification/Dockerfile
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# New volumes take their owner from this folder
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node

EXPOSE 4000
CMD ["node", "index.js"]
