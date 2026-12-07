# syntax=docker/dockerfile:1
FROM node:22-alpine
WORKDIR /app
COPY --chmod=644 package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev
COPY --chmod=644 server.js policy.js ./
USER node
EXPOSE 8084
CMD ["node", "server.js"]
