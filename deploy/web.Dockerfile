# The site: the built app, served by Caddy with automatic HTTPS, in front of
# the API (roadmap L3). Build from the repository root.
FROM node:22-slim AS build

WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# Empty: the app calls its own origin (/api/..., /health), which Caddy
# forwards to the API.
ENV VITE_API_BASE_URL=
# The commit the footer and the report show (.git isn't in the build
# context), and the site's public address for link previews. Both optional;
# compose passes them (see docs/operations/deploy.md).
ARG GIT_COMMIT=
ARG SITE_URL=
RUN npm run build

FROM caddy:2.10-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
