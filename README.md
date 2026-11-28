# UCC-LOST-AND-FOUND-MANAGEMENT-SYSTEM

A responsive React + TypeScript frontend with an Express API and a local SQLite database for campus lost-and-found reports.

## Requirements

- Node.js 22.5 or newer (the backend uses Node's built-in SQLite module)

No separate database server or Docker installation is needed.

## Free deployment to Render and Supabase

The [Render Blueprint](./render.yaml) runs the frontend and API on Render's free web-service plan and stores application data in Supabase PostgreSQL. This avoids losing SQLite data when Render's free service sleeps or redeploys. The free tiers have limits: Render services cold-start after inactivity, and Supabase free projects are limited to 500 MB and may pause after a week without activity. This is suitable for a demo, not a production availability guarantee.

1. Create a free Supabase project. In **Project Settings → Database**, copy its PostgreSQL connection string using the **Session pooler** option.
2. In Render, choose **New → Blueprint**, connect this repository, and select `render.yaml`.
3. Set `DATABASE_URL` to the Supabase connection string and `ADMIN_PASSWORD` to a new, unique password of at least 12 characters in Render's secret prompts. Never put either value in source control or send it in chat.
4. Confirm Render's service plan is **Free**, then deploy. Render builds the frontend and API and checks `/api/health`; the app creates the tables and configured admin at startup.
5. Open the Render URL and sign in with `ADMIN_EMAIL` and the password you set in Render.

The cloud database starts fresh with sample reports; local users, reports, and claims are not migrated. The Supabase connection string is a secret and must be configured only in Render's environment settings.

## First-time setup (Windows PowerShell)

From the project folder, install dependencies and create your local environment file:

```powershell
npm install
Copy-Item .env.example .env
```

Edit `.env` and set `ADMIN_PASSWORD` to a unique password with at least 12 characters. `.env` is ignored by Git. The database and its tables are created automatically when the API starts.

Create the initial administrator account:

```powershell
npm run db:seed-admin
```

Start the API and frontend together:

```powershell
npm run dev
```

Open the Vite URL printed in the terminal (normally http://localhost:5173). The database file is stored at `data/ucc-lost-found.sqlite` by default and is excluded from Git.

When the database is empty, the API adds six example reports so the home and explore screens are populated. They are shared sample reports, not a user's own posts. Create a campus-member account to submit and track reports; sign in as the administrator using the email and password from `.env` to review claims and manage report status. Existing databases with reports are never automatically changed.

## Available commands

- `npm run dev` — start the API and Vite development server
- `npm run build` — type-check and create the frontend production bundle
- `npm run test:api` — run API, password, and SQLite schema tests
- `npm run db:seed-admin` — create or reset the configured administrator account
- `npm run db:seed-samples` — add starter reports to an empty database without changing existing reports
- `npm start` — start the API without the Vite development server

## API routes

| Method and route | Access | Request body |
|---|---|---|
| `POST /api/auth/register` | Public | `{ "fullName", "email", "password" }` |
| `POST /api/auth/login` | Public | `{ "email", "password" }` |
| `POST /api/auth/logout`, `GET /api/auth/me` | Signed in | None |
| `GET /api/items` | Public | None |
| `POST /api/items` | Signed in | `{ "type", "title", "category", "location", "description", "reward?", "imageUri?" }` |
| `GET /api/claims` | Signed in; admins see all | None |
| `POST /api/items/:itemId/claims` | Signed in | `{ "message" }` |
| `PATCH /api/admin/claims/:claimId` | Admin | `{ "status": "approved" \| "rejected" }` |
| `PATCH /api/admin/items/:itemId/status` | Admin | `{ "status": "open" \| "in-review" \| "claimed" \| "resolved" }` |
| `DELETE /api/admin/items/:itemId` | Admin; resolved reports only | None |
| `GET /api/health` | Public | None |

Deleting a resolved report also deletes its associated claims. The API stores passwords as scrypt hashes, keeps session tokens in HttpOnly cookies, validates request data, and enforces administrator permissions on the server. Public report responses do not include reporter contact details. Uploaded images are stored as data URLs in SQLite for local use; use object storage before production deployment. This local setup is not production-ready: production deployments also need HTTPS, backups, monitoring, and an appropriate image-storage service.
