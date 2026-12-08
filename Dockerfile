# 构建应用（仓库锁定的是 pnpm-lock.yaml，用 pnpm 才能复现构建）
FROM node:20-alpine AS builder
WORKDIR /app
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NPM_CONFIG_REGISTRY=https://registry.npmmirror.com

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --registry=https://registry.npmmirror.com

COPY . .
RUN pnpm run build

# 运行
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NPM_CONFIG_REGISTRY=https://registry.npmmirror.com

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile --registry=https://registry.npmmirror.com \
    && pnpm store prune

COPY --from=builder /app/dist ./dist
COPY server.js ./

EXPOSE 3000
CMD ["node", "server.js"]
