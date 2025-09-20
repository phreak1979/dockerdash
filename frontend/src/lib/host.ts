export const API_BASE = import.meta.env.VITE_API_BASE || "http://192.168.137.63:8080";
export function hostWS(): WebSocket {
  // Build from URL parts to avoid subtle string issues
  const base = new URL(API_BASE);
  base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  base.pathname = "/api/hostws";   // no trailing slash
  base.search = "";
  const url = base.toString();
  console.log("[hostWS] connecting to", url);  // <-- TEMP: verify in console
  return new WebSocket(url);
}

export type HostSnapshot = {
  ts: number;
  cpu: number; // percent
  mem: { used: number; total: number; pct: number };
  disk: { used: number; total: number; pct: number };
};


export function fmtBytes(n: number) {
  const units = ["B","KB","MB","GB","TB","PB"];
  let i = 0, v = n;
  while (v >= 1024 && i < units.length-1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${units[i]}`;
}
