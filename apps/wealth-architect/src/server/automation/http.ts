import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

/* Requests made by automations. Addresses come from data, so the server's own network must stay out of reach. */

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) blocked.addSubnet(net, bits, "ipv4");
// Only global unicast (2000::/3) is public in IPv6, minus ranges that can embed an IPv4 address.
const publicV6 = new BlockList(); publicV6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) blocked.addSubnet(net, bits, "ipv6");
export function isPublicAddress(ip: string) {
  const family = isIP(ip);
  if (family === 4) return !blocked.check(ip, "ipv4");
  return family === 6 && publicV6.check(ip, "ipv6") && !blocked.check(ip, "ipv6");
}
const allowPrivate = () => process.env.AUTOMATION_ALLOW_PRIVATE_HOSTS === "true";
const REFUSED = "This address is inside a private network and cannot be used.";

/** Checks the address that is really connected to, so a name cannot change its meaning in between. */
const lookup: LookupFunction = (host, options, done) => {
  dnsLookup(host, { ...options, all: true }, (error, found) => {
    const list = (found ?? []) as LookupAddress[];
    if (error || !list.length) return done(error ?? new Error("Address not found."), "", 4);
    if (!allowPrivate() && list.some((a) => !isPublicAddress(a.address))) return done(new Error(REFUSED), "", 4);
    if (options.all) return done(null, list as never);
    done(null, list[0]!.address, list[0]!.family);
  });
};

const MAX = 1_000_000;
export function request(url: URL, init: { method: string; headers: [string, string][]; body?: string }): Promise<{ status: number; body: unknown }> {
  if (!/^https?:$/.test(url.protocol)) throw new Error("The address must start with https:// or http://.");
  if (url.username || url.password) throw new Error("Put the login in a header, not in the address.");
  const literal = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(literal) && !allowPrivate() && !isPublicAddress(literal)) throw new Error(REFUSED);
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { accept: "application/json, text/plain, */*", "user-agent": "WealthArchitect/1.0" };
    if (init.body !== undefined) headers["content-type"] = "application/json";
    for (const [k, v] of init.headers) headers[k.toLowerCase()] = v;
    if (init.body !== undefined) headers["content-length"] = String(Buffer.byteLength(init.body));
    const req = (url.protocol === "https:" ? https : http).request(url, { method: init.method, headers, lookup, signal: AbortSignal.timeout(30_000) }, (res) => {
      const parts: Buffer[] = []; let size = 0;
      res.on("data", (d: Buffer) => { size += d.length; if (size > MAX) req.destroy(new Error("The answer is larger than 1 MB.")); else parts.push(d); });
      res.on("error", reject);
      res.on("end", () => {
        const text = Buffer.concat(parts).toString("utf8");
        let body: unknown = text;
        if (/json/i.test(res.headers["content-type"] ?? "")) try { body = JSON.parse(text); } catch { /* keep the text */ }
        resolve({ status: res.statusCode ?? 0, body });
      });
    });
    req.on("error", (e) => reject(e.name === "AbortError" || e.name === "TimeoutError" ? new Error("The service did not answer within 30 seconds.") : e));
    req.end(init.body);
  });
}
