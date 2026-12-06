import "server-only";

const configured = process.env.AUTH_SESSION_MAX_AGE_SECONDS ?? "7200";
const maxAge = Number(configured);
if (!/^[1-9][0-9]*$/.test(configured) || !Number.isSafeInteger(maxAge) || maxAge > 86_400) {
  throw new Error("AUTH_SESSION_MAX_AGE_SECONDS must be an integer between 1 and 86400");
}

export const sessionMaxAge = maxAge;
