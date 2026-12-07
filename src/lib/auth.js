/**
 * Verifies HTTP Basic authentication against ADMIN_EMAIL and ADMIN_PASSWORD env vars.
 * @param {Request} req
 * @returns {boolean}
 */
export function verifyAdminAuth(req) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader) return false;

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    console.error("ADMIN_EMAIL or ADMIN_PASSWORD is not set in environment!");
    return false;
  }

  const token = authHeader.replace("Basic ", "").trim();
  const expected = Buffer.from(`${adminEmail}:${adminPassword}`).toString("base64");
  return token === expected;
}
