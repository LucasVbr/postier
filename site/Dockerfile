# Built from the root of the repository: the site needs the documentation, the demos and postier itself.
#   docker build -f site/Dockerfile .

FROM oven/bun:1.5-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY site/package.json site/
RUN bun install --frozen-lockfile
COPY . .
ENV ASTRO_TELEMETRY_DISABLED=1
RUN bun run site

# Served under /postier/ (https://projects.lucasvbr.dev/postier/).
FROM nginx:1-alpine
COPY site/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/site/dist /usr/share/nginx/html/postier
EXPOSE 80
