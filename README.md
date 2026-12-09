# Bizagist Backend deployment

## Vercel

Set Vercel's project root to this `Backend` directory. The root `index.js` exports the Express application as a Vercel Function and preserves `npm.cmd start` for a conventional Node server. The API root returns a JSON service response, `/favicon.ico` returns 204, and `/api/v1/health` reports database readiness.

Configure these runtime variables in Vercel project settings:

- `MONGODB_URI`
- `JWT_SECRET`
- `CLIENT_ORIGIN`
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

The serverless handler does not load a local `.env` file. `PORT` and `ADMIN_*` are not needed by the request handler; configure admin seed credentials only where the seed command runs. Missing runtime settings produce a safe JSON 503 for API endpoints rather than a function invocation error. MongoDB connects lazily and is reused across warm requests.

After deployment, verify `/` returns the API JSON, `/favicon.ico` returns 204, and `/api/v1/health` returns 200 with a connected database.
