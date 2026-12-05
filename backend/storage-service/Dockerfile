FROM node:22-alpine
WORKDIR /app
COPY --chmod=644 package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chmod=644 server.js provider.js file-policy.js ./
USER node
EXPOSE 8085
CMD ["node", "server.js"]
