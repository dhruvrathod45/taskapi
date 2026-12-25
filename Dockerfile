FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY app.js db.js openapi.json ./

USER node

EXPOSE 3000

CMD ["node", "app.js"]

