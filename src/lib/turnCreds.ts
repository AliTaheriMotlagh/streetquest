// Short-lived TURN credentials for our own relay (coturn's "use-auth-secret", the TURN REST API scheme):
// the username is "<expiry unix seconds>:<who>", the password HMAC-SHA1(secret, username) in base64.
// The relay checks both with the same shared secret, so nothing is stored and a leaked pair dies with
// its expiry. Web Crypto only: runs on Node and on Workers.

export const TURN_PORT = 3478;

export async function turnCreds(secret: string, who: string, ttlS: number, nowMs = Date.now()): Promise<{ username: string; credential: string }> {
  const username = `${Math.floor(nowMs / 1000) + ttlS}:${who}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(username)));
  let bin = "";
  for (const b of sig) bin += String.fromCharCode(b);
  return { username, credential: btoa(bin) };
}

/** The relay's addresses: UDP first (best), TCP for networks that only let TCP out, TLS on 5349 when it has a certificate. */
export function turnUrls(host: string, tls = false): string[] {
  return [`turn:${host}:${TURN_PORT}?transport=udp`, `turn:${host}:${TURN_PORT}?transport=tcp`, ...(tls ? [`turns:${host}:5349?transport=tcp`] : [])];
}
