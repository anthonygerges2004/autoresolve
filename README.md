# AutoResolve

before testing:
npm run install:all 

Full-stack web application for **vehicle plate lookup**, **tickets**, **account balance**, and **payments**, with **JWT authentication** and **staff tools** (admin / sub-admin: user management, dashboard, vehicle lifecycle, tickets).

**Monorepo:** `api/` (NestJS) + `app/` (React + Vite).

---

## Project description

AutoResolve lets **authorized users** search by **license plate** (letter prefix + digits), view vehicle and owner fields returned by policy, see linked **tickets**, and **pay** unpaid tickets from an **account balance**. **Administrators** and **sub-admins** get extra capabilities: dashboard summaries, user listing and balance changes (with sub-admin restrictions), vehicle CRUD, ticket create/delete, owner-name search, and **locked** vehicle handling. Optional **plate OCR** (camera or image upload) uses **Tesseract.js** on the client. **Users** and **sub-admins** can start a **WebRTC video call** to an **admin** via Nest’s **`/video-call`** Socket.IO namespace (default), or optionally via standalone **`api/sockets`** on port 3010.

Design goals: **relational integrity** (transactions for payments), **JWT security**, **role checks** on the server, and **clear errors** in the UI and API.

---

## Tech stack

| Layer | Technology |
|--------|------------|
| **Frontend** | React 19, Vite 7, React Router 7, MUI 7, Emotion, Redux Toolkit, Apollo Client (GraphQL), Socket.IO client, Tesseract.js (OCR) |
| **Backend** | NestJS 11, TypeORM, PostgreSQL (`pg`), REST under `/api/*`, GraphQL at `/graphql`, Socket.IO, Swagger, `class-validator`, bcrypt (`bcryptjs`), JWT (`jsonwebtoken`) |
| **Database** | PostgreSQL (quoted tables: `"User"`, `"Vehicle"`, `"Ticket"`, `"Payment"`, `"Search"`, etc.) |
| **Video signaling** | Default: Nest Socket.IO **`/video-call`** (same port as API). Optional: Node **`api/sockets`** on **3010** if you set `VITE_VIDEO_SIGNAL_URL` |
| **Testing** | Jest (API), Supertest (e2e scaffold) |

---

## Repository layout

```
advancesMid/
├── package.json              # root scripts: install:all, dev (api + app + video signal)
├── README.md                 # this file
├── api/
│   ├── sockets/              # WebRTC signaling (Node + Socket.IO, port 3010 by default)
│   │   ├── package.json
│   │   ├── index.js
│   │   └── videocallsockethandler.js
│   ├── .env                  # create locally (JWT_SECRET, DB_* — see below)
│   ├── package.json
│   ├── nest-cli.json
│   ├── tsconfig.json
│   └── src/
│       ├── main.ts           # Nest bootstrap, Swagger, listen
│       ├── app.module.ts     # Config, GraphQL, TypeORM, UsersModule, GatewayModule
│       ├── app.controller.ts # GET / health
│       ├── app.service.ts
│       ├── database/         # DatabaseService (raw SQL pool), TypeORM entities
│       ├── gateway/          # AppDataService, REST controllers, GraphQL resolver, Socket gateway
│       └── users/            # UsersController (REST)
└── app/
    ├── .env / .env.local     # VITE_* (see **Environment variables** below)
    ├── package.json
    ├── vite.config.js
    ├── public/
    └── src/
        ├── main.jsx
        ├── app/              # App shell, routes, RealtimeSync
        ├── pages/            # Home, About (+ index barrel)
        ├── features/         # auth, dashboard, home, …
        ├── components/
        ├── context/          # AuthContext
        ├── services/
        │   ├── api/          # Apollo GraphQL client
        │   ├── socket/       # Socket.IO (Nest realtime)
        │   └── videoCall/    # Socket.IO client for api/sockets WebRTC signaling
        ├── store/            # Redux (e.g. dashboard slice)
        ├── hooks/, utils/, styles/, assets/
        └── constants.js
```

**Backend flow:** HTTP → **controllers** in `gateway/legacy-api.service.ts` (and `users/users.controller.ts`) → **`AppDataService`** (`app-data.service.ts`) → **PostgreSQL** (raw SQL + TypeORM where used).

**Frontend flow:** **Pages / features** → `fetch('/api/...')` or **Apollo** (`/graphql`) → **Redux** for a slice of global UI state (e.g. dashboard sync ticks) + **AuthContext** for session.

---

## Prerequisites

- **Node.js** 18+ (20+ recommended), **npm** 9+
- **PostgreSQL** running locally (or reachable from the API)

---

## Environment variables

### API — `api/.env` (required)

| Variable | Required | Description |
|----------|----------|---------------|
| `JWT_SECRET` | **Yes** | Secret for signing JWTs. Server exits if missing. |
| `DB_HOST` / `DATABASE_HOST` | No | Default `localhost` |
| `DB_PORT` / `DATABASE_PORT` | No | Default `5432` |
| `DB_USER` / `DATABASE_USER` | No | Default `postgres` |
| `DB_PASSWORD` / `DATABASE_PASSWORD` | No | Default `postgres` |
| `DB_NAME` / `DATABASE_NAME` | No | Default `autoresolve` |
| `PORT` | No | HTTP port (default **3000**) |
| `PRIMARY_ADMIN_EMAIL` | No | Email whose JWT is treated as **privileged admin** alongside `admin` / `sub_admin` roles in several checks (`assertPrivileged`). **Vehicle delete:** this email may delete **any** vehicle (even if the DB `role` is not `admin`). Default in code matches the course primary unless you override. |

Example:

```env
JWT_SECRET=your-long-random-secret
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=autoresolve
PORT=3000
```

### App — `app/.env`

| Variable | Description |
|----------|-------------|
| `VITE_API_URL` | Base URL of the API for the Vite dev proxy (default `http://localhost:3000`). **Do not** set to the Vite port (`5173`). |
| `VITE_VIDEO_SIGNAL_URL` | Optional. If set (e.g. `http://localhost:3010`), use standalone **`api/sockets`**. If **unset**, video uses **`VITE_API_URL` + `/video-call`** on Nest (no port 3010). |
| `VITE_ADMIN_USER_ID` | Optional numeric id of the admin user to call (skips `/api/users` lookup). |

### Video signaling — `api/sockets/.env` (optional)

| Variable | Description |
|----------|-------------|
| `JWT_SECRET` | Must match **`api/.env`** (same JWT for handshake auth). |
| `VIDEO_SIGNAL_PORT` | Port (default **3010**). |

Create **`app/.env`** (or `.env.local`) with the variables in **App — `app/.env`** below.

---

## Nest API — development notes

- **Layout:** `api/src/main.ts` (bootstrap, Swagger), `app.module.ts` (Config, GraphQL, TypeORM, modules), `gateway/` (REST controllers, `AppDataService`, GraphQL resolver, **RealtimeGateway** + **VideoCallGateway** `/video-call`), `users/`, `database/`, `test/` e2e scaffold.
- **Install / run (from `api/`):** `npm install` → `npm run start:dev` (or `npm run dev`). Production: `npm run build` then `npm run start:prod`.
- **Env:** create **`api/.env`** with **`JWT_SECRET`** and **`DB_*`** (see **API — `api/.env`** below; aliases `DATABASE_*` supported).

### PostgreSQL: `Connection terminated due to connection timeout`

Nest may log **`NestAPI running`** and still throw **`pg-pool` … connection timeout** when a request hits the DB but PostgreSQL is unreachable.

1. Start PostgreSQL on **`DB_HOST`** (default `localhost`) and **`DB_PORT`** (default `5432`).
2. Verify with `psql -h localhost -p 5432 -U postgres -d autoresolve` (adjust credentials) or pgAdmin.
3. Ensure **`DB_NAME`** exists and **`api/.env`** matches your instance.
4. Docker: publish port (`-p 5432:5432`) if you use `localhost` from the host.

TypeORM uses a **15s** connect timeout (`app.module.ts` → `extra.connectionTimeoutMillis`). Persistent timeouts are almost always Postgres configuration or the server not running.

### Swagger

Open **http://localhost:3000/api/docs**. In **Authorize**, use **`Bearer <paste_jwt>`** (the word `Bearer`, a space, then the token).

---

## Frontend (Vite app) — development notes

- **Stack:** React 19, Vite, React Router, MUI, Redux Toolkit, Apollo Client (GraphQL), Socket.IO client, Tesseract.js; WebRTC client in `app/src/services/videoCall/`.
- **From `app/`:** `npm install` → `npm run dev` (Vite only). Use **`npm run dev:with-video`** only if `VITE_VIDEO_SIGNAL_URL` points at **`api/sockets`** on port 3010.
- **Proxy:** Vite proxies `/api`, `/graphql`, and `/socket.io` to **`VITE_API_URL`** (`app/vite.config.js`).
- **Structure:** `src/app/` (shell, routes, RealtimeSync), `features/` (auth, dashboard, home), `pages/`, `components/`, `context/`, `services/`, `store/`, `utils/`, etc.

---

## WebRTC video calls (user / sub-admin → admin)

- **Default (no extra port):** Nest hosts Socket.IO namespace **`/video-call`** on the same port as the REST API (e.g. `http://localhost:3000`). The app connects to `VITE_API_URL` + `/video-call` when **`VITE_VIDEO_SIGNAL_URL`** is unset.
- **Optional standalone:** **`api/sockets/`** (`index.js`, `videocallsockethandler.js`) on port **3010** — set **`VITE_VIDEO_SIGNAL_URL=http://localhost:3010`** in `app/.env` if you want a separate signaling process.
- **Users** and **sub-admins** use **“Call admin”** in the nav. The callee is **`VITE_ADMIN_USER_ID`** (fixed) or **`GET /api/users/call-admin-target`**, which picks a **random** admin when several exist.
- **Admins** keep a signaling connection open and get an **incoming call** dialog (Accept / Decline).
- **STUN** uses Google’s public STUN server; for strict NAT in production add **TURN**.

**Run:** Repo root **`npm run dev`** still starts API + app + optional **`api/sockets`** (for teams using port 3010). **`npm run dev:app-api`** runs API + app only — enough for video if you do **not** set `VITE_VIDEO_SIGNAL_URL` (signaling uses Nest **`/video-call`**).

**Troubleshooting:** **`ERR_CONNECTION_REFUSED` on `localhost:3010`** means `VITE_VIDEO_SIGNAL_URL` still points at the standalone server but it is not running — either **remove / comment out** `VITE_VIDEO_SIGNAL_URL` in `app/.env` to use Nest, or start **`api/sockets`**.

**Standalone health check:** `GET http://localhost:3010/health` → `{ "ok": true, "service": "video-signal" }`.

## Database setup

1. **Create a database** (name should match `DB_NAME`, default `autoresolve`):

   ```sql
   CREATE DATABASE autoresolve;
   ```

2. **Apply schema** so tables exist: `"User"`, `"Vehicle"`, `"Ticket"`, `"Payment"`, `"Search"` (see **Database schema**), and any columns your course SQL specifies. The API uses **quoted identifiers** and expects columns consistent with `AppDataService` queries and TypeORM entities under `api/src/database/entities/`.


     ```bash
     psql -U postgres -d autoresolve -f path/to/your/schema.sql
     ```

   - There is **no** `api/sql/` folder in this workspace by default; maintain DDL in your team’s canonical dump or migration tool.

3. **Roles:** `User.role` should support at least `user`, `admin`, and `sub_admin` (varchar). Registration creates `user` by default; promote admins in SQL or via an existing admin user-management flow.

---

## Install and run

**Windows PowerShell:** use `;` between commands (e.g. `cd api; npm run dev`), not `&&`, unless your shell supports `&&`.

### Option A — both API and app (recommended)

From the **repository root**:

```bash
npm run install:all
npm run dev
```

**Production builds (sanity check):** from root, `npm run build:app` (Vite) and `npm run build:api` (Nest `dist/`). From `api/`, `npm run lint` runs ESLint on the API.

- **API:** http://localhost:3000  
- **GraphQL:** POST http://localhost:3000/graphql  
- **Swagger:** http://localhost:3000/api/docs  
- **Video signaling (default):** same host as API, Socket.IO namespace **`/video-call`** (no extra process if `VITE_VIDEO_SIGNAL_URL` is unset in `app/.env`).  
- **Video signaling (optional):** standalone **`api/sockets`** on **3010** if `VITE_VIDEO_SIGNAL_URL=http://localhost:3010` is set.

The Vite dev server **proxies** `/api`, `/graphql`, and `/socket.io` to `VITE_API_URL` (see `app/vite.config.js`). WebRTC signaling uses **`VITE_API_URL/video-call`** by default, or **`VITE_VIDEO_SIGNAL_URL`** when set.

### Option B — two terminals

**API**

```bash
cd api
npm install
npm run start:dev
# same as: npm run dev
```

**Video signaling (WebRTC)**

```bash
cd api/sockets
npm install
npm run dev
```

---

## Roles (authorization)

| Role | Typical access |
|------|----------------|
| **user** | Plate search (non-locked vehicles), pay own tickets, own dashboard data. |
| **sub_admin** | Privileged vehicle/ticket/dashboard operations **except** where code restricts (e.g. cannot modify **admin/sub_admin** users’ balances or delete them; **create user** limited to **`user`** role; **cannot delete a vehicle that still has tickets**). |
| **admin** | Full privileged operations as implemented in `AppDataService` + controllers (including deleting any vehicle and related rows). |
| **Primary admin email** | JWT `email` equal to **`PRIMARY_ADMIN_EMAIL`** is treated as **privileged** in several server checks (see `assertPrivileged` in `app-data.service.ts`). **Vehicle delete** also allows this account to remove **any** vehicle. |

JWT payload includes **`id`**, **`role`**, **`email`**. Send:

```http
Authorization: Bearer <JWT>
```

---

## REST API reference

Base path: **`/api`**.  
Unless noted, routes require **`Authorization: Bearer <JWT>`**.

### Auth (no JWT)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Body: `user_email`, `user_password`, `user_first_name`, `user_last_name`, `user_phone`. |
| POST | `/api/auth/login` | Body: `user_email`, `user_password` → `{ token, user }`. |

### Dashboard (JWT)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/dashboard/summary` | Rich JSON for the SPA dashboard (REST; not the small GraphQL `dashboardSummary`). |

**`GET /api/dashboard/summary` payload (main fields):** `account` (profile + `role` + `account_balance`), `admin_actions_enabled` (admin or sub-admin), `kpis` (`total_vehicles`, `paid_today_count`, `paid_today_amount` — for staff, paid-today stats are **system-wide**; for normal users they are **for that user only**), `own_recent_searches` (rows from `"Search"` for **Recent plate lookups**), `own_recent_payments`, and `all_vehicles_searched` (staff only, vehicle list snippet). Realtime event **`dashboard:changed`** (Socket.IO) prompts the app to refetch this endpoint.

### Vehicles (JWT)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/vehicles/search?plate=...` | Search by full plate (letters + digits). |
| POST | `/api/vehicles/normalize-plate` | Body: `{ rawText }` — OCR helper. |
| POST | `/api/vehicles` | Create vehicle (privileged + validation). |
| PUT | `/api/vehicles/:id` | Update vehicle (owner or privileged). |
| DELETE | `/api/vehicles/:id` | Delete vehicle: **owner**, **`admin` role**, or account whose JWT **`email`** matches **`PRIMARY_ADMIN_EMAIL`** (default primary in code). **`sub_admin`:** only if the vehicle has **no tickets**. Server removes dependent **`Payment`** / **`Ticket`** rows and clears matching **`Search`** history (by `vehicle_id` and normalized plate) before deleting the vehicle. |
| GET | `/api/vehicles/admin/by-owner?name=...` | **Privileged:** search by owner name. |

### Tickets (JWT; writes privileged)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/tickets` | Create ticket (privileged). |
| DELETE | `/api/tickets/:id` | Delete ticket (privileged). |

### Payments (JWT)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/payments/tickets/:ticketId/pay` | Body (optional): `method`, `currency` — pay from account balance. |

### Users

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/users/call-admin-target` | Any authenticated JWT | WebRTC helper: `{ adminUserId }` — id of a random user with role **`admin`**. |
| GET | `/api/users` | Privileged (admin / sub-admin) | List users. |
| POST | `/api/users` | Privileged | Create user (sub-admin may only create **`user`** role). |
| POST | `/api/users/:id/balance` | Privileged | Body: `{ amount }` — add balance. |
| POST | `/api/users/:id/balance/remove` | Privileged | Body: `{ amount }` — remove balance. |
| DELETE | `/api/users/:id` | Privileged | Delete user. |

### Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Simple health string from Nest. |

**Interactive docs:** after the API is running, open **http://localhost:3000/api/docs** (Swagger). Use **Authorize** with value **`Bearer <your_jwt>`** (include the word `Bearer` and a space before the token).

---

## GraphQL

- **Endpoint:** `POST /graphql` (same host/port as API; proxied as `/graphql` from Vite in dev).
- **Example query:** `dashboardSummary` — returns `totalVehicles`, `userBalance` for the authenticated user (JWT in `Authorization` header).
- Client setup: `app/src/services/api/graphqlClient.js`; see **`app/GRAPHQL_INTEGRATION.md`** for examples.

---

## Database schema (overview)

| Table | Purpose |
|-------|---------|
| **User** | `id`, `user_email`, `user_password` (hash), names, phone, `role`, `account_balance`, `created_at`. |
| **Vehicle** | `vehicle_id`, `plate_number`, make/year/color, registration status, `is_locked`, owner id/name/phone. |
| **Ticket** | Linked to `vehicle_id`; description, location, amount, status, dates. |
| **Payment** | Links `user_id` + `ticket_id`; amount, currency, method, status, timestamps. |
| **Search** | Plate lookup audit for the dashboard: `search_id`, `user_id`, `plate_number`, optional `vehicle_id`, `searched_at`. A row is inserted after each **successful** `GET /api/vehicles/search`. On first use, the API may run **`CREATE TABLE IF NOT EXISTS "Search"`** when the DB role allows it; otherwise create the table manually to match the queries in `app-data.service.ts`. |

**Relationships (conceptual):** `Vehicle` → owner `User`; `Ticket` → `Vehicle`; `Payment` → `User` + `Ticket`; `Search` → `User` (and optionally `Vehicle`).

Exact DDL is **your** PostgreSQL dump or migration; align with `api/src/gateway/app-data.service.ts` SQL and entities.

---

## Error handling and validation

- **API:** Nest **ValidationPipe** (global), DTOs where used; service methods throw Nest HTTP exceptions (`UnauthorizedException`, `ForbiddenException`, `BadRequestException`, etc.).
- **App:** `fetch` handlers check `res.ok` / status codes; user-facing **alerts** and loading states on main flows (e.g. Home, Dashboard).
- **Security:** JWT on protected routes; bcrypt for passwords; CORS enabled on API; staff checks in `AppDataService`.

---

## Testing

From **repository root**:

```bash
npm run test:api
```

Or from `api/`:

```bash
npm run test
npm run test:e2e
```

Requires PostgreSQL and valid `api/.env` where tests touch the database.

---

## Third-party libraries (main)

**API:** `@nestjs/*`, `typeorm`, `pg`, `graphql`, `@nestjs/graphql`, `@nestjs/apollo`, `@nestjs/swagger`, `socket.io`, `bcryptjs`, `class-validator`, `class-transformer`, `jsonwebtoken`, `rxjs`, `reflect-metadata`.

**App:** `react`, `react-dom`, `react-router-dom`, `@mui/material`, `@emotion/*`, `@reduxjs/toolkit`, `react-redux`, `@apollo/client`, `graphql`, `socket.io-client`, `tesseract.js`, `vite`, `@vitejs/plugin-react`, `eslint` (dev).

---

## Additional documentation

| Document | Content |
|----------|---------|
| **README.md** (this file) | Monorepo setup, env, API + frontend notes, REST/GraphQL, DB, WebRTC, testing. |
| **FINAL_DOCUMENTATION.md** | Course notes (may overlap; prefer this README for setup accuracy). |
| **app/GRAPHQL_INTEGRATION.md** | Apollo + GraphQL usage. |
| **app/README-REDUX.md** | Redux slice usage. |
| **app/SOCKET_README.md** | Socket.IO events and client. |

**Per-method technical docs:** not every function is documented in prose; **Swagger** documents REST contracts.

---

## Course / rubric alignment (short)

| Expectation | How it is addressed |
|-------------|---------------------|
| NestJS backend | Nest modules, controllers, services, TypeORM, Swagger, GraphQL gateway. |
| Modular React | `features/`, `pages/`, `components/`, shared `services/` and `store/`. |
| Redux + GraphQL | Redux for part of global UI state; GraphQL for `dashboardSummary`; majority of data still REST (acceptable split for “partial” advanced stack). |
| Advanced feature | Client-side **plate OCR** (Tesseract) + server **normalize-plate**. |
| Errors / validation / JWT | Described above. |

---


 — **CSIS 279** — 
