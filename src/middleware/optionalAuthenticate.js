import { resolveUser, attachUser } from "./authMiddleware.js";

// Same checks and same req.user / req.uid shape as `authenticate`, but never rejects:
// no token, a bad token, or a deactivated account all just continue as anonymous.
async function optionalAuthenticate(req, res, next) {
  try {
    const result = await resolveUser(req);
    if (result.user) attachUser(req, result.user);
  } catch (err) {
    return next(err);
  }
  return next();
}

export default optionalAuthenticate;