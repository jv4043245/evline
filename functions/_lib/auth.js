import { json } from "./http.js";

function configuredUsers(env) {
  const users = [];
  // A separate owner secret permits recovery without reading/replacing the
  // encrypted additional-users secret or rotating another person's token.
  const ownerToken = typeof env.ADMIN_OWNER_TOKEN === "string" ? env.ADMIN_OWNER_TOKEN.trim() : "";
  if (typeof env.ADMIN_TOKEN === "string" && env.ADMIN_TOKEN.trim()) {
    users.push({ id: "andrii", name: "Андрій", token: env.ADMIN_TOKEN.trim() });
  }
  if (ownerToken) users.push({ id: "owner", name: "Власник", token: ownerToken });
  // Rotate only the existing Igor identity. Never create a new admin from this setting.
  const igorToken = typeof env.ADMIN_IGOR_TOKEN === "string" ? env.ADMIN_IGOR_TOKEN.trim() : "";
  try {
    const additional = JSON.parse(env.ADMIN_USERS_JSON || "[]");
    if (Array.isArray(additional)) {
      for (const user of additional) {
        if (typeof user?.id !== "string" || typeof user?.name !== "string" || typeof user?.token !== "string") continue;
        if (!user.id.trim() || !user.name.trim() || !user.token.trim() || user.id.trim() === "andrii") continue;
        if (ownerToken && user.id.trim() === "owner") continue;
        const id = user.id.trim();
        const token = id === "igor" && igorToken ? igorToken : user.token.trim();
        users.push({ id, name: user.name.trim(), token });
      }
    }
  } catch {
    // A malformed additional-users secret must not lock out the existing token.
  }
  return users;
}

export function adminUser(request, env = {}) {
  const auth = request?.headers?.get("authorization") || "";
  const bearer = /^Bearer\s+/i.test(auth) ? auth.replace(/^Bearer\s+/i, "").trim() : "";
  const headerToken = (request?.headers?.get("x-admin-token") || "").trim();
  if (bearer && headerToken && bearer !== headerToken) return null;
  const token = bearer || headerToken;
  if (!token) return null;

  const users = configuredUsers(env);
  const matches = users.filter((user) => user.token === token);
  if (matches.length !== 1) return null;
  const user = matches[0];
  if (users.filter((entry) => entry.id === user.id).length !== 1) return null;
  return { id: user.id, name: user.name, role: "admin" };
}

export function isAdminRequest(request, env) {
  return Boolean(adminUser(request, env));
}

export function adminIdentities(env) {
  const users = configuredUsers(env);
  return users.filter(user => users.filter(other => other.id === user.id || other.token === user.token).length === 1)
    .map(({ id, name }) => ({ id, name }));
}

export function unauthorized() {
  return json({ error: "Unauthorized" }, { status: 401 });
}
