# syntax=docker/dockerfile:1

# --- deps -------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# --- prod-deps --------------------------------------------------------------
# Next 的 file tracing 只會複製它「看得到」的檔案，遇到 exports map 有 import/require
# 兩條路的套件（例如 ws）會漏掉 CJS 入口，讓 dist/*.cjs 在 runtime require 不到。
# 這一層備一份完整的 production node_modules 墊底。
FROM node:22-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# --- build ------------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# next build 產出 standalone；build:worker 產出 dist/worker.cjs
RUN npm run build

# --- runner -----------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    TZ=Asia/Taipei \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nextjs -G nodejs

# 先鋪完整的 production 相依，再讓 standalone 覆蓋上去（Next 對自己的套件有做裁剪與修補）
COPY --from=prod-deps --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public
# worker 與 migrate/seed 需要的檔案
COPY --from=build --chown=nextjs:nodejs /app/dist ./dist
COPY --from=build --chown=nextjs:nodejs /app/lib/db/schema.sql ./lib/db/schema.sql

# 名片／收據／錄音存這裡（compose 掛 media volume，app 與 worker 共用）
RUN mkdir -p /app/.data/media && chown -R nextjs:nodejs /app/.data

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
