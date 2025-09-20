FROM node:20-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./tsconfig.json
COPY src ./src
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=base /app/dist ./dist
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
ENV PORT=8080
CMD ["node", "dist/index.js"]
