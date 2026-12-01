# Fleet Node.js adapter image — lightweight VLESS+WS (pure Node.js, no xray).
# For PaaS whose ingress breaks xray's WebSocket: a different WS implementation.
# Run: docker run -e UUID=... -e WS_PATH=... -e PORT=8080 -e PUBLIC_HOST=... -e PUBLIC_PORT=443 -e REMARK=... -p 8080:8080 fleet-node:latest
FROM node:20-slim
WORKDIR /app
COPY package.json /app/package.json
COPY package-lock.json /app/package-lock.json
RUN npm ci --omit=dev
COPY app.js /app/app.js
CMD ["node", "app.js"]
