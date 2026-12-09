const PRODUCTION_FRONTEND_ORIGIN = 'https://bizagist-frontend.vercel.app';

function getAllowedClientOrigins(clientOrigin) {
  const configuredOrigins = (Array.isArray(clientOrigin) ? clientOrigin : [clientOrigin])
    .filter((origin) => typeof origin === 'string')
    .flatMap((origin) => origin.split(','))
    .map((origin) => origin.trim())
    .filter(Boolean);

  return new Set([...configuredOrigins, PRODUCTION_FRONTEND_ORIGIN]);
}

module.exports = { getAllowedClientOrigins, PRODUCTION_FRONTEND_ORIGIN };
