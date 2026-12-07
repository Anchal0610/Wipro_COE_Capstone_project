# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
ENV NODE_OPTIONS="--dns-result-order=ipv4first"
COPY package*.json ./
RUN npm ci --no-audit --no-fund --maxsockets=3
COPY . .
RUN npm run build
FROM nginx:alpine
ENV GATEWAY_HOSTPORT=api-gateway:8080 FRONTEND_HTTP_PORT=80
ENV NGINX_ENVSUBST_FILTER="^(GATEWAY_HOSTPORT|FRONTEND_HTTP_PORT)$"
COPY --chmod=644 nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
