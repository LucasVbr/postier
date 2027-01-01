# Built from the root of the repository: the site needs the documentation, the demos and postier itself.
#   docker build -f apps/doc/Dockerfile .

FROM oven/bun:1.5-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY packages/postier/package.json packages/postier/
COPY apps/doc/package.json apps/doc/
RUN bun install --frozen-lockfile
COPY . .
ENV ASTRO_TELEMETRY_DISABLED=1
RUN bun run site

# Served under /postier/ (https://projects.lucasvbr.dev/postier/).
FROM nginx:1-alpine
COPY apps/doc/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/doc/dist /usr/share/nginx/html/postier
EXPOSE 80
