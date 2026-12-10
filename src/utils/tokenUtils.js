import jwt from "jsonwebtoken";

const isProduction = () => process.env.NODE_ENV === "production";

// COOKIE_SAMESITE=lax|strict|none overrides the default (none in production for cross-site SPAs, lax in dev).
// If the web app and API share a registrable domain (app.example.com / api.example.com), use "lax".
function sameSite() {
  const v = (process.env.COOKIE_SAMESITE || "").toLowerCase();
  if (["lax", "strict", "none"].includes(v)) return v;
  return isProduction() ? "none" : "lax";
}

function cookieOptions(maxAge) {
  const site = sameSite();
  const opts = { httpOnly: true, secure: isProduction() || site === "none", sameSite: site };
  return maxAge === undefined ? opts : { ...opts, maxAge };
}

// Cookie lifetime follows the token's own `exp`, so the two can't drift apart.
const maxAgeFor = (token) => {
  const { exp } = jwt.decode(token);
  return Math.max(exp * 1000 - Date.now(), 0);
};

// Short-lived access token — sent in response body and as a short-lived cookie
export const generateAccessToken = (userId, userEmail, userRole) =>
  jwt.sign({ userId, userEmail, userRole }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: process.env.JWT_EXPIRES_IN || "15m",
  });

// Long-lived refresh token — used only to mint new access tokens.
// `tv` is the user's tokenVersion; bumping it in the DB revokes every outstanding refresh token.
export const generateRefreshToken = (userId, tokenVersion = 0) =>
  jwt.sign({ userId, tv: tokenVersion }, process.env.JWT_REFRESH_SECRET, {
    algorithm: "HS256",
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "30d",
  });

export function setAccessCookie(res, accessToken) {
  res.cookie("accessToken", accessToken, cookieOptions(maxAgeFor(accessToken)));
}

// Issues both tokens and sets them as httpOnly cookies. `user` is a full DB row (no extra query).
export function generateTokens(user, res) {
  const accessToken = generateAccessToken(user.id, user.email, user.role);
  const refreshToken = generateRefreshToken(user.id, user.tokenVersion ?? 0);
  setAccessCookie(res, accessToken);
  res.cookie("refreshToken", refreshToken, cookieOptions(maxAgeFor(refreshToken)));
  return { accessToken, refreshToken };
}

// Options must match the ones used to set the cookie, or browsers won't clear it.
export function clearAuthCookies(res) {
  res.clearCookie("accessToken", cookieOptions());
  res.clearCookie("refreshToken", cookieOptions());
}

// Verifies a refresh token and returns its payload, or throws if invalid/expired
export const verifyRefreshToken = (token) =>
  jwt.verify(token, process.env.JWT_REFRESH_SECRET, { algorithms: ["HS256"] });