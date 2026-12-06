# Deploying the site

How to run the whole site (the app, the API and HTTPS) with Docker, on a
laptop or a server. Written in L3; followed for real at launch (L5), which
will fix anything this misses.

## What runs

Two containers, from [`deploy/compose.yml`](../../deploy/compose.yml):

| Container | What it is | Built from |
|---|---|---|
| `web` | Caddy: serves the built app, forwards `/api/*` and `/health` to the API, gets HTTPS certificates | `deploy/web.Dockerfile`, `deploy/Caddyfile` |
| `api` | The FastAPI app under one uvicorn process, with its sweep worker pool | `deploy/api.Dockerfile` |

- Only `web` is reachable from outside: ports 80 and 443, and 443/udp for
  HTTP/3.
- The API trusts `X-Forwarded-For` only from Caddy, at a fixed address on
  the compose network (`BG3SIM_TRUSTED_PROXIES`). So the rate limit (L1)
  sees each player's address, and a client can't choose its own by sending
  the header.
- Caddy writes an access log (JSON): each visitor's address, the path, the
  status and the time taken. Logs rotate at 3 × 10 MB per container, so how
  many days they cover depends on traffic. The privacy note (L4) states the
  retention.

## On a laptop

Needs Docker (on Windows, Docker Desktop with WSL integration on for your
distribution).

```bash
docker compose -f deploy/compose.yml up --build --detach --wait
python3 scripts/smoke_test.py http://localhost
```

- The site is at http://localhost.
- Stop it with `docker compose -f deploy/compose.yml down`.
- If port 80 is taken, set `HTTP_PORT` (e.g. `HTTP_PORT=8080`) for the
  command, and use that port in the URL.
- To try HTTPS as the server runs it, start it with
  `SITE_ADDRESS=localhost`. Caddy then uses its own local certificate
  authority, so browsers warn about the certificate, and plain HTTP
  redirects to HTTPS. Start it again without the variable to go back.

## On a server

### Once: prepare the server

For a fresh Ubuntu 24.04 server (2 vCPU, 4 GB is plenty; see the roadmap).
Commands run as root unless noted.

1. **Updates:**
   ```bash
   apt update && apt upgrade -y && apt install -y unattended-upgrades
   ```
2. **A deploy user with your SSH key; no password logins:**
   ```bash
   adduser --disabled-password deploy
   mkdir -p /home/deploy/.ssh
   cp ~/.ssh/authorized_keys /home/deploy/.ssh/
   chown -R deploy:deploy /home/deploy/.ssh
   sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
   systemctl reload ssh
   ```
3. **Firewall: SSH and web only:**
   ```bash
   ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
   ```
4. **Docker:** use Docker's official apt repository
   (docs.docker.com/engine/install/ubuntu), then `usermod -aG docker deploy`.
5. **The code.** As `deploy`, clone the repository into
   `/home/deploy/bg3-simulator`:
   - while it's private, use a read-only deploy key: GitHub, Settings →
     Deploy keys;
   - check out `main`.
6. **Settings:**
   ```bash
   cp deploy/.env.example deploy/.env
   ```
   Set `SITE_ADDRESS` to the domain, `SITE_URL` to `https://` and the
   domain (link previews need it), and any limits. `deploy/.env` is ignored
   by git.

### DNS

Point the domain's A record at the server's IPv4 address. Caddy can only get
a certificate once the name resolves to the server and ports 80 and 443 are
open.

Add an AAAA record (IPv6) only after checking that Caddy sees IPv6 visitors'
own addresses ("Check visitor addresses", below). When Docker forwards IPv6
through its proxy, every IPv6 visitor arrives from the Docker network's
gateway (`172.30.53.1`), and they'd all share one rate limit. IPv6 visitors
reach an IPv4-only site anyway.

### First deploy

As `deploy`, in the repository:

```bash
GIT_COMMIT=$(git rev-parse --short HEAD) docker compose -f deploy/compose.yml up --build --detach --wait
python3 scripts/smoke_test.py https://<domain>
```

`GIT_COMMIT` puts the commit in the footer's version, so a report or a bug
report says which build made it. The image can't read it itself: `.git`
isn't copied into it. Without it, the footer shows the version and date
only.

Caddy gets the certificate on the first HTTPS request, which takes a few
seconds.

Then check visitor addresses: open the site from your phone on mobile data,
and confirm its public address appears in the access log (the command is in
"Day to day"). If every request shows `172.30.53.1`, the rate limit can't
tell visitors apart: stop and fix that before launch.

### Updating

```bash
git pull
GIT_COMMIT=$(git rev-parse --short HEAD) docker compose -f deploy/compose.yml up --build --detach --wait
python3 scripts/smoke_test.py https://<domain>
```

The result cache (L2) starts empty after every update, so no stale answers
survive it.

### Rolling back

Check out the previous good commit, then rebuild:

```bash
git checkout <commit>
GIT_COMMIT=$(git rev-parse --short HEAD) docker compose -f deploy/compose.yml up --build --detach --wait
```

Go back to `main` with `git checkout main` once it's fixed. Tagging each
deployed commit (`git tag deploy-YYYY-MM-DD`) makes the previous one easy to
find.

### Day to day

| Task | Command |
|---|---|
| Follow the logs | `docker compose -f deploy/compose.yml logs -f` |
| See the containers and health | `docker compose -f deploy/compose.yml ps` |
| Restart the API | `docker compose -f deploy/compose.yml restart api` |
| Free disk from old images | `docker image prune -f` |
| Check visitor addresses | `docker compose -f deploy/compose.yml logs web \| grep -o '"client_ip":"[^"]*"' \| sort \| uniq -c \| sort -rn \| head` |
| Count refusals (429 rate limit, 503 busy) | `docker compose -f deploy/compose.yml logs web \| grep -o -e '"status":429' -e '"status":503' \| sort \| uniq -c` |
| What a click costs on this server | `python3 scripts/measure_click.py https://<domain>`. Needs `BG3SIM_RATE_PER_MINUTE=0` while measuring |
