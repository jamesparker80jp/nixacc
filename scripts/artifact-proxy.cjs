#!/usr/bin/env node
// Artifact proxy: opens PORT immediately (so Replit port-validation passes),
// then proxies traffic to TARGET once the main server is ready.
// Uses /proc/net/tcp to kill any stale holder of PORT — no lsof/fuser needed.

const http = require('http');
const fs = require('fs');

const TARGET = 5000;
const FROM = parseInt(process.env.PORT || '21923', 10);

// ── Port cleanup via /proc/net/tcp ─────────────────────────────────────────
function killProcessOnPort(port) {
  const hexPort = port.toString(16).toUpperCase().padStart(4, '0');
  let targetInode = null;
  for (const file of ['/proc/net/tcp', '/proc/net/tcp6']) {
    try {
      for (const line of fs.readFileSync(file, 'utf8').split('\n').slice(1)) {
        const p = line.trim().split(/\s+/);
        if (p.length < 10) continue;
        if (p[1].split(':')[1] === hexPort && p[3] === '0A') {
          targetInode = p[9]; break;
        }
      }
    } catch (_) {}
    if (targetInode) break;
  }
  if (!targetInode) return;
  try {
    for (const pid of fs.readdirSync('/proc').filter(d => /^\d+$/.test(d))) {
      try {
        for (const fd of fs.readdirSync(`/proc/${pid}/fd`)) {
          try {
            if (fs.readlinkSync(`/proc/${pid}/fd/${fd}`) === `socket:[${targetInode}]`) {
              console.log(`[artifact-proxy] Killing PID ${pid} (held port ${port})`);
              process.kill(parseInt(pid, 10), 'SIGKILL');
              return;
            }
          } catch (_) {}
        }
      } catch (_) {}
    }
  } catch (_) {}
}

// ── State ──────────────────────────────────────────────────────────────────
let targetReady = false;

// ── Kill any stale holder synchronously before binding ────────────────────
killProcessOnPort(FROM);
// Give the kernel a moment to release the socket after SIGKILL
const deadline = Date.now() + 500;
while (Date.now() < deadline) { /* busy-wait 500 ms */ }

// ── Bind immediately so Replit port-validation sees an open port ──────────
const server = http.createServer((req, res) => {
  if (!targetReady) {
    // Proxy not ready yet — return a minimal loading response
    res.writeHead(503, { 'Content-Type': 'text/plain', 'Retry-After': '2' });
    res.end('Starting...');
    return;
  }
  const opts = {
    hostname: 'localhost',
    port: TARGET,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: `localhost:${TARGET}` },
  };
  const proxy = http.request(opts, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  proxy.on('error', () => {
    if (!res.headersSent) { res.writeHead(502); res.end('Server starting...'); }
  });
  req.pipe(proxy);
});

server.on('upgrade', (req, socket) => {
  if (!targetReady) { socket.destroy(); return; }
  const opts = { hostname: 'localhost', port: TARGET, path: req.url, headers: req.headers };
  const proxy = http.request(opts);
  proxy.on('upgrade', (res, proxySocket) => {
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\n` +
      Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') +
      '\r\n\r\n'
    );
    proxySocket.pipe(socket).pipe(proxySocket);
  });
  proxy.on('error', () => socket.destroy());
  proxy.end();
});

server.on('error', (err) => {
  console.error(`[artifact-proxy] Server error: ${err.message}`);
  process.exit(1);
});

server.listen(FROM, '0.0.0.0', () => {
  console.log(`[artifact-proxy] Port ${FROM} open (target not ready yet)`);
  pollForTarget();
});

// ── Poll until port 5000 is ready, then flip targetReady ─────────────────
function pollForTarget() {
  const req = http.request(
    { hostname: 'localhost', port: TARGET, path: '/api/health', method: 'GET' },
    () => {
      targetReady = true;
      console.log(`[artifact-proxy] Target ready — now proxying ${FROM} -> ${TARGET}`);
    }
  );
  req.on('error', () => setTimeout(pollForTarget, 1000));
  req.on('timeout', () => { req.destroy(); });
  req.setTimeout(2000);
  req.end();
}
