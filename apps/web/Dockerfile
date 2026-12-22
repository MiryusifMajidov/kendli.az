# Build from the repo root: docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @sifte/web --workspace @sifte/shared --include-workspace-root
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG PUBLIC_WEB_URL=http://localhost:3001
ENV NEXT_TELEMETRY_DISABLED=1 PUBLIC_WEB_URL=$PUBLIC_WEB_URL
RUN npm run build -w @sifte/shared && npm run build -w @sifte/web

FROM node:22-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
