// Observer is a closed set of capabilities, independent of UI navigation.
// Keep this check in authenticate so newly added protected routes fail closed.
const OBSERVER_ROUTES = {
  GET: [
    /^\/api\/auth\/(me|sessions)$/,
    /^\/api\/observer\/me$/,
    /^\/api\/scenarios$/,
    /^\/api\/scenarios\/[^/]+$/,
    /^\/api\/scenarios\/[^/]+\/(stations|observers|firing-units)$/,
    /^\/api\/missions\/scenario\/[^/]+$/,
    /^\/api\/missions\/[^/]+$/,
    /^\/api\/observer-fire-alerts\/pending$/,
  ],
  POST: [
    /^\/api\/auth\/logout$/,
    /^\/api\/observer\/me\/positions$/,
    /^\/api\/observer\/me\/positions\/[^/]+\/activate$/,
    /^\/api\/missions\/cff$/,
    /^\/api\/missions\/[^/]+\/rounds$/,
    /^\/api\/observer-fire-alerts\/acknowledge$/,
  ],
  PATCH: [/^\/api\/observer\/me\/profile$/],
  PUT: [
    /^\/api\/observer\/me\/positions\/[^/]+$/,
    /^\/api\/missions\/[^/]+\/observations$/,
    /^\/api\/missions\/[^/]+\/observer-records\/\d+$/,
    /^\/api\/missions\/[^/]+\/(cff|status)$/,
    /^\/api\/missions\/rounds\/[^/]+$/,
  ],
  DELETE: [
    /^\/api\/auth\/sessions\/[^/]+$/,
    /^\/api\/missions\/rounds\/[^/]+$/,
  ],
};

function authorizeObserverRoute(req, res, next) {
  if (req.user?.role !== 'OBSERVER') return next();
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  const path = String(req.originalUrl || '').split('?')[0].replace(/\/$/, '').toLowerCase();
  if (!OBSERVER_ROUTES[method]?.some((pattern) => pattern.test(path))) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  return next();
}

module.exports = { authorizeObserverRoute };
