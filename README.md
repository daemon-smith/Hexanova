# SkillUp

## Accounts, dashboard, and offer administration

After sign-in or registration, users arrive at `/#dashboard`. The header's Dashboard button returns there. A signed-in user sees their own applications and event registrations and can sign out.

Accounts are stored in MySQL `users`; passwords are stored as bcrypt hashes, never as readable passwords. Session files are stored privately in `backend/storage/sessions`, with an HttpOnly session cookie in the browser.

Run `npm run db:setup` after updating this project. It adds the administrator role and offer metadata/publication fields to existing databases, preserving existing accounts and posts. `data/catalog.json` is initial seed/preview content. Once connected, Info Offer reads published posts from MySQL `events`; the frontend no longer overrides database edits with JSON. Administration provides a read-only account list. Rerunning setup does not overwrite edited posts.

To manage the site:

1. Register your own account on the website.
2. In a local project terminal, run `npm run admin:grant -- your-account@example.com` with that account's email.
3. Refresh the website and open Dashboard. The Administration section appears for administrators only.
4. Accounts lists names, emails, roles, and creation dates. Offer editing is not available in the dashboard. Offer content is managed in the database.

Regular registrations always receive the member role. Admin APIs verify the role in MySQL for each request. No shared default admin password is supplied.

The six original poster files are bundled in `src/assets/offers`. New offer posters can use an HTTP/HTTPS image URL configured in database metadata; that URL is stored in offer metadata. Direct image uploads are not implemented. Keep a database backup plus a copy of project image assets when moving the site to another server.

A responsive recreation of the supplied SkillUp homepage, built with **React, JavaScript, Tailwind CSS, PHP, and MySQL**. The warm cream background, coral buttons, pill navigation, workflow cards, challenge cards, and event filters follow the screenshot.

## Run locally

`npm run dev` connects the local frontend to the same Railway API configured for Vercel. Local and live sites share accounts, posts, and database changes. Sign in separately on each site. A local PHP server is not required for this mode. Restart Vite after changing its proxy configuration.

To use an isolated local PHP backend instead, set `$env:API_PROXY_TARGET = 'http://127.0.0.1:8000'` in PowerShell before running `npm run dev`, and follow the database setup below. Remove that override with `Remove-Item Env:API_PROXY_TARGET` to return to Railway.

Requirements: Node.js 20+, PHP 8.1+ with `pdo_mysql` and `mbstring`, and MySQL 8.0+. No Composer dependencies are required.

1. Install frontend dependencies:

   ```sh
   npm install
   ```

2. Edit `backend/.env` with your MySQL connection details. A local file is already included in this workspace and is ignored by Git. For a fresh checkout, copy `backend/.env.example` to `backend/.env` first.

   ```dotenv
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_NAME=skillup
   DB_USER=root
   DB_PASSWORD=your_local_mysql_password
   ```

3. Start MySQL, then create the tables and seed the reference content:

   ```sh
   npm run db:setup
   ```

   This creates the `skillup` database if it does not exist. Existing records are preserved. The two sample challenge deadlines are set 12 and 18 days after initial setup; rerunning setup does not reset them. The sample event dates match the supplied content.

4. Start the PHP API in one terminal:

   ```sh
   npm run api
   ```

5. Start React in another terminal:

   ```sh
   npm run dev
   ```

6. Open **http://127.0.0.1:5173**. Use the exact address printed by Vite if that port is occupied. Vite forwards `/api` requests to PHP on port 8000.

Without the API, the homepage remains available as a clearly labeled design preview using the sample catalog. Applications and event registration require the database-backed API.

### Windows / XAMPP

The PHP runner automatically loads `php_pdo_mysql.dll` when it exists beside your Windows PHP installation but is not enabled. It does not change your system `php.ini`.

To use a specific PHP installation, set `PHP_BIN` in each PowerShell terminal before running the database or API commands:

```powershell
$env:PHP_BIN = 'C:\xampp\php\php.exe'
npm run db:setup
npm run api
```

Your system MySQL service was already running during development and requires a password. It was not modified. API integration tests were run against a separate temporary MySQL instance.

## Included behavior

- Responsive navigation and stacked cards on mobile.
- Challenge search by title, company, category, or eligibility.
- Hackathon, event, and webinar category filters.
- Accessible detail dialogs with keyboard focus containment and Escape to close.
- Account creation, sign-in, sign-out, and persistent cookie sessions.
- Challenge applications with portfolio URL and introduction.
- Event interest registration.
- Account view showing the signed-in user's applications and registered events.
- Loading, validation, duplicate-submission, empty-search, and API-unavailable states.

Passwords are hashed with bcrypt. Database queries use prepared statements. POST requests require a session CSRF token. Session IDs rotate on authentication changes, cookies are HttpOnly/SameSite, and authentication attempts are limited per IP.

## Project structure

```text
src/
  App.jsx                   Homepage and application flows
  components/               Dialog, authentication form, icons
  lib/                      API client and catalog filtering
  styles.css                Tailwind theme and responsive styling
data/catalog.json           Reference content and seed data
backend/
  public/index.php          JSON API entry point
  bootstrap.php             Database, sessions, validation, CSRF
  schema.sql                MySQL tables and constraints
  setup.php                 Idempotent schema/seed setup
  router.php                Local PHP development router
  .env.example              Environment configuration template
scripts/php.mjs             Cross-platform PHP runner
scripts/test-api.mjs        API integration checks
tests/catalog.test.js       Search/filter/currency checks
```

## API

All paths are relative to `/api`. Responses are JSON. Fetch `/session` first to obtain the CSRF token and cookie; send the token as `X-CSRF-Token` on every POST. Authentication responses return a replacement CSRF token.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Database health |
| GET | `/session` | User and CSRF token |
| GET | `/challenges` | Open challenges |
| GET | `/events` | Event catalog |
| POST | `/auth/register` | `{ name, email, password }` for members. Company signup adds `{ accountType: "company", companyName, website }`. |
| POST | `/auth/login` | `{ email, password }` |
| POST | `/auth/logout` | End authenticated session |
| POST | `/challenges/{id}/applications` | `{ portfolioUrl, motivation }` |
| POST | `/events/{id}/registrations` | Register interest |
| GET | `/me/activity` | Current user's applications and events |

Companies can sign up and see their verification status in **Company Dashboard**. Admins verify company profiles and review submissions from **Dashboard → Administration → Company review**. Approval publishes the submission to Skill Challenges or Info Offer. Companies can review applications to their own published challenges from their dashboard.

## Verification

```sh
npm test
npm run build
```

API integration tests need a running PHP API connected to a **disposable database**. They create test accounts and intentionally trigger the authentication rate limit; avoid running them against your everyday development database. Set `DB_NAME` to a fresh test database, run setup, and start the API with the same environment before running:

```sh
npm run test:api
```

`API_TEST_URL` can point the test runner at another local API address. Coverage includes session cookies, CSRF rejection, registration/login/logout, invalid input, application and event persistence, duplicates, account isolation, and rate limiting.

`npm run test:company` checks company registration, admin approval, post moderation, and application visibility. Use a fresh disposable `DB_NAME` beginning with `skillup_` and containing `test`. Point `API_TEST_URL` at the matching local API (default `http://127.0.0.1:8017/api`).

## Hosting

Build the frontend with `npm run build`. Serve `dist/` at the website root, and route `/api/*` to `backend/public/index.php` using PHP-FPM or Apache. Keep `backend/.env`, the schema, setup script, and storage outside the public document root. Vite's proxy is for development; production needs its own API route.

Use HTTPS and set `SESSION_SECURE=true` in production. The PHP process needs write access to `backend/storage/sessions`. Use a database account scoped to the SkillUp database; the setup step requires schema-creation privileges, while normal API operation needs only SELECT, INSERT, and UPDATE.

## Scope

The companies and events are sample records taken from the supplied design. The original screenshot did not contain full briefs; the additional deliverable lists are editable demonstration content. The original vector logo and font files were not supplied, so the implementation includes a small geometric SVG mark and a system-font stack.

The homepage's escrow and recommendation-letter copy is reproduced from the design. Payment escrow, company verification, automated letters, email delivery, password recovery, and company/admin publishing tools are not implemented. Event registration stores interest in SkillUp; it does not book admission with an external organizer.
