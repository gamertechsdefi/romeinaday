# The game server, as one bundled file. Build from the repository's root:
#   docker build -f server/Dockerfile -t roma-game .
FROM node:22-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.json ./
COPY src ./src
COPY server ./server
RUN pnpm server:build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
# Amazon's certificates, to check that the database is the real one. In /app,
# which exists: --chmod also applies to folders ADD has to make, and a folder
# with 644 can't be opened by the node user.
ADD --chmod=644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /app/rds.pem
ENV NODE_EXTRA_CA_CERTS=/app/rds.pem
COPY --from=build /app/server/dist/index.mjs ./index.mjs
USER node
EXPOSE 3124
# Node itself, not a shell, so that it hears SIGTERM and saves before it goes.
CMD ["node", "index.mjs"]
