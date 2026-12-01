# Cả game trong một image: server Hono (server/index.ts) phục vụ API /api lẫn bản build dist/ trên một cổng.
# Cloud Run chạy image này (DEPLOY.md, job deploy trong .github/workflows/ci.yml); host nào chạy được container
# cũng chạy được. Dữ liệu nằm ở Postgres (DATABASE_URL, Neon): đĩa của container mất khi khởi động lại.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Build cần đồ dev (TypeScript, Vite); server thì không: bỏ đi cho image nhỏ, khởi động nhanh.
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0
# server/ chạy qua tsx và import thẳng src/content (đọc content/*.json) để kiểm tra cá ghi lên;
# migration chạy từ drizzle/ lúc khởi động.
COPY --chown=node:node --from=build /app/package.json /app/package-lock.json /app/tsconfig.json /app/tsconfig.app.json /app/tsconfig.node.json ./
COPY --chown=node:node --from=build /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
COPY --chown=node:node --from=build /app/server ./server
COPY --chown=node:node --from=build /app/src ./src
COPY --chown=node:node --from=build /app/content ./content
COPY --chown=node:node --from=build /app/drizzle ./drizzle
USER node
EXPOSE 8080
CMD ["node", "--import", "tsx", "server/index.ts"]
