// FarmOS dev setup: the phone already reaches this Metro server (it loads the app bundle from it),
// so we also forward /api/* to the local Laravel server. This means the app never needs the PC's
// LAN IP, a separate firewall rule for port 8000, or an .env file during development.
const { getDefaultConfig } = require('expo/metro-config');
const http = require('http');

const LARAVEL_HOST = process.env.FARMOS_BACKEND_HOST || '127.0.0.1';
const LARAVEL_PORT = Number(process.env.FARMOS_BACKEND_PORT || 8000);

const config = getDefaultConfig(__dirname);

const previousEnhance = config.server && config.server.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (metroMiddleware, metroServer) => {
    const base = previousEnhance ? previousEnhance(metroMiddleware, metroServer) : metroMiddleware;

    return (req, res, next) => {
      if (!req.url || !req.url.startsWith('/api/')) {
        return base(req, res, next);
      }

      const upstream = http.request(
        {
          host: LARAVEL_HOST,
          port: LARAVEL_PORT,
          path: req.url,
          method: req.method,
          timeout: 60000,
          headers: { ...req.headers, host: `${LARAVEL_HOST}:${LARAVEL_PORT}`, connection: 'close' },
        },
        (upstreamRes) => {
          res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
          upstreamRes.pipe(res);
        },
      );

      upstream.on('timeout', () => {
        upstream.destroy();
        if (!res.headersSent) {
          res.writeHead(504, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, data: null, message: 'Backend request timed out.', errors: {} }));
        }
      });

      upstream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              success: false,
              data: null,
              message: `FarmOS backend is not running on ${LARAVEL_HOST}:${LARAVEL_PORT}. Start it with: php artisan serve`,
              errors: {},
            }),
          );
        }
      });

      req.pipe(upstream);
    };
  },
};

module.exports = config;
