import express from "express";
import cors from "cors";
import Docker from "dockerode";
import http from "http";
import { WebSocketServer } from "ws";
import dotenv from "dotenv";
import si from "systeminformation";

dotenv.config();

// ------- config -------
const PORT = Number(process.env.PORT ?? 8080);
const ALLOW_ORIGIN = process.env.ALLOW_ORIGIN || "*";
const HOST = process.env.DASHBOARD_HOST || "localhost";
const DOCKER_SOCKET = process.env.DOCKER_SOCKET || "/var/run/docker.sock";

// ------- docker & express -------
const docker = new Docker({ socketPath: DOCKER_SOCKET });

const app = express();
app.use(cors({ origin: ALLOW_ORIGIN }));
app.use(express.json());

// ------- REST: list containers -------
app.get("/api/containers", async (req, res) => {
  try {
    const all = req.query.all === "1" || req.query.all === "true";
    const containers = await docker.listContainers({ all });

    const mapped = containers.map((c) => ({
      id: c.Id,
      name: c.Names?.[0]?.replace(/^\//, "") ?? c.Id.slice(0, 12),
      image: c.Image,
      state: c.State,
      status: c.Status,
      ports: (c.Ports || []).map((p) => ({
        private: p.PrivatePort,
        public: p.PublicPort,
        type: p.Type,
        ip: HOST,
        href: p.PublicPort ? `http://${HOST}:${p.PublicPort}` : null
      })),
      labels: c.Labels || {}
    }));

    res.json(mapped);
  } catch (e: any) {
    res.status(500).json({ error: e.message || String(e) });
  }
});

// ------- REST: inspect -------
app.get("/api/containers/:id", async (req, res) => {
  try {
    const data = await docker.getContainer(req.params.id).inspect();
    res.json(data);
  } catch (e: any) {
    res.status(500).json({ error: e.message || String(e) });
  }
});

// ------- REST: actions -------
app.post("/api/containers/:id/:action", async (req, res) => {
  try {
    const c = docker.getContainer(req.params.id);
    const action = req.params.action;
    if (action === "start") await c.start();
    else if (action === "stop") await c.stop();
    else if (action === "restart") await c.restart();
    else return res.status(400).json({ error: "Invalid action" });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message || String(e) });
  }
});

// ------- REST: host metrics (snapshot) -------
app.get("/api/host", async (_req, res) => {
  try {
    const [load, mem, fs] = await Promise.all([si.currentLoad(), si.mem(), si.fsSize()]);
    const totalDisk = fs.reduce((a, d) => a + d.size, 0);
    const usedDisk = fs.reduce((a, d) => a + d.used, 0);
    res.json({
      cpu: load.currentLoad,
      mem: { used: mem.active, total: mem.total, pct: (mem.active / mem.total) * 100 },
      disk: { used: usedDisk, total: totalDisk, pct: (usedDisk / totalDisk) * 100 }
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message || String(e) });
  }
});

// ------- single HTTP server -------
const server = http.createServer(app);

// ------- two WS servers (noServer) -------
const logsWSS = new WebSocketServer({ noServer: true });
const hostWSS = new WebSocketServer({ noServer: true });

// explicit upgrade routing so paths never clash
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url || "/", "http://localhost");
  const path = url.pathname;
  if (path === "/api/logs") {
    logsWSS.handleUpgrade(req, socket, head, (ws) => {
      logsWSS.emit("connection", ws, req);
    });
  } else if (path === "/api/hostws") {
    hostWSS.handleUpgrade(req, socket, head, (ws) => {
      hostWSS.emit("connection", ws, req);
    });
  } else {
    socket.destroy();
  }
});

// ------- LOGS WS (demux for non-TTY) -------
logsWSS.on("connection", async (ws, req) => {
  try {
    const url = new URL(req.url || "/api/logs", "http://localhost");
    const id = url.searchParams.get("id");
    const tail = parseInt(url.searchParams.get("tail") || "200", 10);
    if (!id) return ws.close(1008, "Missing container id");

    const container = docker.getContainer(id);
    const info = await container.inspect();
    const isTTY = !!info.Config?.Tty;

    const stream = await container.logs({
      follow: true,
      stdout: true,
      stderr: true,
      tail,
      timestamps: true
    });

    if (!isTTY) {
      const { PassThrough } = await import("stream");
      const out = new PassThrough();
      const err = new PassThrough();
      (docker as any).modem.demuxStream(stream, out, err);
      out.on("data", (b: any) => ws.readyState === ws.OPEN && ws.send(b.toString("utf8")));
      err.on("data", (b: any) => ws.readyState === ws.OPEN && ws.send(b.toString("utf8")));
    } else {
      stream.on("data", (b: any) => ws.readyState === ws.OPEN && ws.send(b.toString("utf8")));
    }

    stream.on("error", (e: any) => {
      if (ws.readyState === ws.OPEN) ws.send(`[error] ${e}`);
      ws.close();
    });
    ws.on("close", () => {
      try { stream.destroy(); } catch {}
    });
  } catch (e: any) {
    if (ws.readyState === ws.OPEN) ws.send(`[error] ${e?.message || String(e)}`);
    ws.close();
  }
});

// ------- HOST METRICS WS (every 2s) -------
hostWSS.on("connection", (ws) => {
  let alive = true;
  ws.on("close", () => { alive = false; });

  const tick = async () => {
    try {
      const [load, mem, fs] = await Promise.all([si.currentLoad(), si.mem(), si.fsSize()]);
      const totalDisk = fs.reduce((a, d) => a + d.size, 0);
      const usedDisk = fs.reduce((a, d) => a + d.used, 0);
      const payload = {
        ts: Date.now(),
        cpu: load.currentLoad,
        mem: { used: mem.active, total: mem.total, pct: (mem.active / mem.total) * 100 },
        disk: { used: usedDisk, total: totalDisk, pct: (usedDisk / totalDisk) * 100 }
      };
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload));
    } catch (e: any) {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ error: String(e) }));
    }
    if (alive) setTimeout(tick, 2000);
  };

  tick();
});

// ------- start -------
server.listen(PORT, () => {
  console.log(`Server listening on :${PORT}`);
  console.log(`CORS origin: ${ALLOW_ORIGIN}`);
  console.log(`Docker socket: ${DOCKER_SOCKET}`);
  console.log(`Public host for links: ${HOST}`);
});
