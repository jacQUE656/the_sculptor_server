import { HttpError } from "./httpError.js";

const TIMEOUT_MS = 5000;
const signal = () => AbortSignal.timeout(TIMEOUT_MS);

// Verifies a Google OAuth *access token* and returns { sub, email }.
// Checks that the token was issued to THIS app (aud/azp === GOOGLE_CLIENT_ID); otherwise any valid
// Google token minted for some other app could sign a user into this one.
export async function verifyGoogleAccessToken(token) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  try {
    const infoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`,
      { signal: signal() }
    );
    if (!infoRes.ok) throw new HttpError(401, "Invalid or expired Google access token");
    const info = await infoRes.json();
    if (info.aud !== clientId && info.azp !== clientId) {
      throw new HttpError(401, "Google token was not issued for this application");
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${token}` },
      signal: signal(),
    });
    if (!profileRes.ok) throw new HttpError(401, "Invalid or expired Google access token");
    const profile = await profileRes.json();

    if (typeof profile.sub !== "string" || typeof profile.email !== "string") {
      throw new HttpError(401, "Google profile is missing required fields");
    }
    const infoSub = info.sub ?? info.user_id;
    if (infoSub && String(infoSub) !== profile.sub) {
      throw new HttpError(401, "Google token mismatch");
    }
    if (profile.email_verified !== true && profile.email_verified !== "true") {
      throw new HttpError(401, "Google account email is not verified");
    }
    return { sub: profile.sub, email: profile.email };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error("Google verification failed:", err.message);
    throw new HttpError(502, "Could not reach Google to verify sign-in");
  }
}
