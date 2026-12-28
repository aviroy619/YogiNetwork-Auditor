FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/psi-api ./apps/psi-api
RUN pnpm install --frozen-lockfile --filter @yoginetwork/psi-api...
RUN pnpm --filter @yoginetwork/psi-api build
RUN pnpm --filter @yoginetwork/psi-api deploy --legacy --prod /deploy
FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY --from=build /deploy ./
COPY --from=build /app/apps/psi-api/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
