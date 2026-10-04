FROM oven/bun:1.4.2-alpine AS base

WORKDIR /app

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile --ignore-scripts

COPY . .

FROM base AS dev

EXPOSE 3333

# No `--env-file`: compose owns the environment.
CMD [ "bun", "--watch", "./src/index.ts" ]

FROM base AS build

RUN bun run build

RUN bun install --frozen-lockfile --production --ignore-scripts

FROM oven/bun:1.4.2-distroless AS prod

WORKDIR /app

# Without it Bun.serve runs in development mode and answers an escaped error with an HTML page.
ENV NODE_ENV=production

# distroless has no useradd/passwd db; a bare numeric UID:GID is enough for Docker to run as non-root.
COPY --from=build --chown=1000:1000 /app/package.json ./
COPY --from=build --chown=1000:1000 /app/node_modules ./node_modules
COPY --from=build --chown=1000:1000 /app/dist ./dist

USER 1000:1000

EXPOSE 3333

# No --env-file: the container's environment is owned by whatever runs the image.
CMD [ "./dist/index.js" ]
