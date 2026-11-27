# UCC-LOST-AND-FOUND-MANAGEMENT-SYSTEM

A responsive React + TypeScript frontend with an Express API and a local SQLite database for campus lost-and-found reports.

## Requirements

- Node.js 22.5 or newer (the backend uses Node's built-in SQLite module)

No separate database server or Docker installation is needed.

## Deploy to Render

The [Render Blueprint](./render.yaml) deploys the frontend and API as one Node web service and mounts a persistent disk for the SQLite database. A persistent disk requires a paid Render service plan and may incur charges.

1. Push this project to a GitHub repository you control. Do not commit `.env`, the SQLite database, or credentials.
2. In Render, choose **New → Blueprint**, connect the repository, and select `render.yaml`.
3. When prompted, set `ADMIN_PASSWORD` to a new, unique password of at least 12 characters in Render's environment-variable form. Do not put it in `render.yaml` or source control.
4. Review the selected plan and disk cost, then approve creation. Render builds the frontend, starts the API, and checks `/api/health`.
5. Open the Render URL and sign in with `ADMIN_EMAIL` and the password you configured.

The first deployment creates the configured administrator if it is missing, then adds sample reports if the database is empty. Restarting the service does not reset an existing admin password or erase the database. Back up the persistent disk before making changes; this SQLite setup is intended for a small demo, not high-availability production use.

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
