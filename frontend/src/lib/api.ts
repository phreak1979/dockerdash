export const API_BASE = import.meta.env.VITE_API_BASE || "http://192.168.137.63:8080";

export type Port = { private: number; public?: number; type: string; ip: string; href: string | null };
export type ContainerSummary = {
  id: string; name: string; image: string; state: string; status: string; ports: Port[]; labels: Record<string,string>;
};

export async function listContainers(all = false): Promise<ContainerSummary[]> {
  const r = await fetch(`${API_BASE}/api/containers?all=${all ? 1 : 0}`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function action(id: string, what: "start" | "stop" | "restart") {
  const r = await fetch(`${API_BASE}/api/containers/${id}/${what}`, { method: "POST" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export function logsWS(id: string, tail = 200): WebSocket {
  const url = new URL(`${API_BASE.replace(/^http/, "ws")}/api/logs`);
  url.searchParams.set("id", id);
  url.searchParams.set("tail", String(tail));
  return new WebSocket(url.toString());
}
