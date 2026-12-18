import net from "node:net";

export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    return low === "::1" || low === "::" || low.startsWith("fc") || low.startsWith("fd") || low.startsWith("fe80");
  }
  return false;
}

export function assertSafeHttpUrl(rawUrl) {
  const u = new URL(rawUrl);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error(`Unsupported protocol: ${u.protocol}`);
  }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".") || isPrivateIp(host)) {
    throw new Error(`Blocked or invalid host: ${host}`);
  }
  return u;
}

export function parseStoreTarget(raw) {
  const str = typeof raw === "string" ? raw.trim() : String(raw?.url || raw?.store || "").trim();
  if (!str) throw new Error("Empty store URL");
  const withScheme = /^https?:\/\//i.test(str) ? str : `https://${str.replace(/^\/+/, "")}`;
  const u = assertSafeHttpUrl(withScheme);

  const colMatch = u.pathname.match(/\/collections\/([^/?#]+)/i);
  const prodMatch = u.pathname.match(/\/products\/([^/?#]+)/i);

  return {
    input: str,
    origin: u.origin,
    host: u.hostname.toLowerCase(),
    collectionHandle: colMatch ? colMatch[1] : null,
    productHandle: prodMatch ? prodMatch[1].replace(/\.json$/i, "") : null,
  };
}
