# AXON — MERN Conversational & Analytical Platform

React/Vite frontend, Express/Node REST API and MongoDB/Mongoose for users, private chat sessions and document metadata. A separate optional FastAPI developer API still uses its own SQLite API-key store (not chat data).

## Setup (local)
1. Install Node 22 and run MongoDB locally, or create an Atlas database.
2. In backend, copy .env.example to .env, set MONGODB_URI, generate JWT_SECRET with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`, set OPENROUTER_API_KEY and CORS_ORIGINS.
3. Run `npm install` and `npm start` in backend. The old SQLite chat database is not automatically migrated; retain its backup.
4. In frontend copy .env.example to .env, run `npm ci` then `npm run dev`.
5. Create a new account; guest chat and document uploads are intentionally disabled to isolate private data.

## Deployment
Deploy the backend Dockerfile to a Node/container host with a private MongoDB URI and environment secrets. Set CORS_ORIGINS to the precise frontend origin. Build frontend with VITE_API_URL pointing to the HTTPS API host; publish dist to gh-pages. GitHub Pages cannot execute Node. Do not deploy without validating login, chat, ownership and upload limits. No production URL or credentials are assumed.

## Testing
Run backend npm test with MONGODB_URI pointing to a disposable database named axon_test. CI starts MongoDB and builds React. Run npm install to regenerate the backend lockfile after dependency changes. Run npm audit and review advisories before release.

## Status
Candidate MERN migration, not yet a verified live backend. Optional FastAPI is not included in the Docker deployment; set a distinct AXON_ADMIN_TOKEN before enabling it. Charges and provider availability apply to LLM calls; stock signals are illustrative, not investment advice.
