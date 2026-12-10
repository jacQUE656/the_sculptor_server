// Forwards rejected promises to Express's error handler (Express 4 doesn't do this itself).
export default (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);