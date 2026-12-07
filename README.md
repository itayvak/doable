# Doable

A self-hosted Next.js app with PostgreSQL and the [AnvilUI](https://www.npmjs.com/package/anvilui) component library.

## Development

```bash
npm install
cp .env.example .env   # DATABASE_URL for the dev database
npm run db:up          # PostgreSQL in Docker, on localhost:5433
npm run dev
```

Open <http://localhost:3000>. With an empty database you get the first-user setup screen; that user is an admin. After that there's no sign-up: admins create users from **Manage users** in the user menu.

The tables are created when the server starts, so there's no migration step. `npm run db:reset` wipes the database, which brings back first-user setup.

## Self-hosting with Docker

```bash
docker build -t doable .
docker run -d -p 3000:3000 \
  -e DATABASE_URL=postgres://user:password@db-host:5432/doable \
  doable
```

The image needs only `DATABASE_URL`, pointing at a PostgreSQL 13 or newer database.

Each push to `main` builds the image in Woodpecker CI (`.woodpecker.yml`) and pushes it to `registry.itayvak.com/doable`, tagged `latest` and with the 8-character commit SHA.

- Behind an HTTPS reverse proxy, pass `X-Forwarded-Proto` and `X-Forwarded-Host`. The session cookie is marked `Secure` only over HTTPS, so plain HTTP on a LAN still works.
- Failed logins are limited per username or email in memory, so the limit resets on restart and isn't shared between instances.

## Theme

The colors come from a Material Theme Builder export in [src/theme/material-theme.json](src/theme/material-theme.json). To change them, export a new theme and replace that file. [src/theme/theme.ts](src/theme/theme.ts) maps its light and dark schemes to AnvilUI's color roles.
