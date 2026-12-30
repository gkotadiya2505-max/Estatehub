# EstateHub

EstateHub is an Angular real-estate marketplace frontend with an Express, MongoDB, and Mongoose API. The homepage's featured cards remain clearly labeled illustrative demo data; `/properties` and `/properties/:id` use approved live API listings, and authenticated users can manage saved listings in `/wishlist`.

## Requirements

- Node.js 22 or newer and npm
- MongoDB running locally or a reachable MongoDB instance
- SMTP credentials to deliver password-reset emails (optional, but required to use email reset)

## Configure and run

Install the frontend dependencies from the repository root:

```powershell
npm install
```

Create the backend environment file:

```powershell
Copy-Item backend\.env.example backend\.env
```

Set `MONGODB_URI`, `FRONTEND_URL`, and two separate random secrets in `backend\.env`. Generate each secret independently with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Use one generated value for `JWT_SECRET` and a different value for `CSRF_SECRET`. Do not commit `backend/.env`.

Install and start the backend in one terminal:

```powershell
Set-Location backend
npm install
npm run dev
```

Start the Angular app from the repository root in another terminal:

```powershell
npm start
```

Open `http://localhost:4200`. The Angular development server proxies `/api` to `http://127.0.0.1:3000` using `proxy.conf.json`. The backend connects to the MongoDB database specified by `MONGODB_URI`.

For password reset, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `EMAIL_FROM`. Without all required SMTP settings, requesting a reset returns an explicit service-unavailable error; the application does not claim that an email was sent.

## Authentication API

All mutation endpoints require the CSRF cookie/header pair issued by `GET /api/auth/csrf`. The browser client obtains it automatically.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Validate and create a standard user account |
| POST | `/api/auth/login` | Authenticate and set the HttpOnly session cookie |
| POST | `/api/auth/logout` | Invalidate the session and clear the cookie |
| GET | `/api/auth/me` | Return the current authenticated user |
| POST | `/api/auth/forgot-password` | Request a reset email when SMTP is configured |
| POST | `/api/auth/reset-password` | Consume a valid reset token and change the password |
| GET | `/api/admin/session` | Example role-protected admin endpoint |

Passwords are bcrypt-hashed. New public registrations receive the `buyer` role; the legacy `user` role remains supported. Admin roles must be assigned through the protected administrative process; there is no public admin-creation endpoint or hardcoded admin account.

## Property browsing and wishlist

The public property page uses `GET /api/categories` and `GET /api/properties`; detail pages use `GET /api/properties/:id`. Only active, non-deleted listings are public. The homepage's sample properties are separate local demo data and are not submitted to the API.

The wishlist page requires authentication and uses `GET /api/wishlist`, `PUT /api/wishlist/:propertyId`, and `DELETE /api/wishlist/:propertyId`. Mutations include the CSRF cookie/header pair. Seller listing management, inquiries, appointments, and notifications have backend APIs but are not yet exposed as complete user dashboards.

## Build and tests

```powershell
# Angular production build and frontend tests (run from repository root)
npm run build
npm test -- --watch=false

# Backend TypeScript build and integration tests (run from backend)
npm run build
npm test
```

Backend integration tests require MongoDB and are guarded to run only against a database whose name ends with `_test` (default: `estatehub_auth_test`). They clear data only in that dedicated test database.

## Deployment notes

Serve the frontend and `/api` from the same origin through a reverse proxy in production. Set `FRONTEND_URL` to the exact browser origin, add the deployed hostname to the Angular SSR `security.allowedHosts` list in the production build configuration, use production-only random secrets, and configure SMTP before enabling password reset. Production cookies are marked `Secure`; do not disable HTTPS. If deploying the API on a separate origin, configure CORS and cookie `SameSite` settings deliberately and serve both applications over HTTPS.
