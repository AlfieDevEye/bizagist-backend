# Bizagist Backend deployment

## Vercel

The Git repository root is this `Backend` directory; use that as Vercel's project root. Vercel selects `index.js` as the Express Function entry point. The Express factory lives in `application.js` so Vercel does not mistake it for a second entry point. The API root returns a JSON service response, `/favicon.ico` returns 204, and `/api/v1/health` reports database readiness.

CORS and CSRF allow the configured `CLIENT_ORIGIN` value(s), plus the production Frontend origin `https://bizagist-frontend.vercel.app`. Separate multiple configured origins with commas. Other browser origins remain blocked. Production session cookies use `SameSite=None; Secure` so browsers can send them between the separately hosted Frontend and API; local development keeps `SameSite=Lax`.

Configure these runtime variables in Vercel project settings:

- `MONGODB_URI`
- `JWT_SECRET`
- `CLIENT_ORIGIN`
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

The serverless handler does not load a local `.env` file. `PORT` and `ADMIN_*` are not needed by the request handler; configure admin seed credentials only where the seed command runs. Missing runtime settings produce a safe JSON 503 for API endpoints rather than a function invocation error. MongoDB connects lazily and is reused across warm requests.

After deployment, verify `/` returns the API JSON, `/favicon.ico` returns 204, and `/api/v1/health` returns 200 with a connected database.
