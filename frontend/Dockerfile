# syntax=docker/dockerfile:1
FROM node:22-slim AS build
WORKDIR /app
ENV NODE_OPTIONS="--max-old-space-size=1024 --dns-result-order=ipv4first"
COPY package*.json ./
RUN npm ci --no-audit --no-fund --maxsockets=2 --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000
COPY . .
RUN npm run build
FROM nginx:alpine
ENV GATEWAY_HOSTPORT=api-gateway:8080 FRONTEND_HTTP_PORT=80
ENV NGINX_ENVSUBST_FILTER="^(GATEWAY_HOSTPORT|FRONTEND_HTTP_PORT)$"
COPY --chmod=644 nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
