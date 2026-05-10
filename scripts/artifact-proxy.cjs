#!/usr/bin/env node
// Artifact proxy: waits for port 5000 (main server) then proxies PORT -> 5000.
// The artifact system sets PORT=21923, so this makes the artifact canvas iframe
// work without running a second nixron server (no memory competition).
//
// STARTUP SAFETY: kills any stale process on FROM before binding so EADDRINUSE
// can never crash this script, even after an unclean Replit environment wake-up.

const http = require('http');
const { execSync } = require('child_process');

const TARGET = 5000;
const FROM = parseInt(process.env.PORT || '21923', 10);

console.log(`[artifact-proxy] Waiting for nixron on port ${TARGET}...`);

// Kill anything still holding FROM so we never get EADDRINUSE
try {
  execSync(`fuser -k ${FROM}/tcp`, { stdio: 'ignore' });
  console.log(`[artifact-proxy] Cleared any stale process on port ${FROM}`);
} catch (_) {
  // fuser exits non-zero when no process found — that's fine
}

let started = false;

function waitForServer() {
  if (started) return;
  const req = http.request(
    { hostname: 'localhost', port: TARGET, path: '/api/health', method: 'GET' },
    (res) => {
      if (started) return;
      started = true;
      startProxy();
    }
  );
  req.on('error', () => setTimeout(waitForServer, 1000));
  req.on('timeout', () => { req.destroy(); });
  req.setTimeout(2000);
  req.end();
}

function startProxy() {
  console.log(`[artifact-proxy] Port ${TARGET} ready. Starting ${FROM} -> ${TARGET}`);

  const server = http.createServer((req, res) => {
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

  // Also proxy WebSocket upgrades (Vite HMR)
  server.on('upgrade', (req, socket, head) => {
    const opts = { hostname: 'localhost', port: TARGET, path: req.url, headers: req.headers };
    const proxy = http.request(opts);
    proxy.on('upgrade', (res, proxySocket) => {
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n` +
        Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
      proxySocket.pipe(socket).pipe(proxySocket);
    });
    proxy.on('error', () => socket.destroy());
    proxy.end();
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      // Belt-and-suspenders: kill again and retry after a short delay
      console.error(`[artifact-proxy] Port ${FROM} still busy — force-clearing and retrying in 2s...`);
      try { execSync(`fuser -k ${FROM}/tcp`, { stdio: 'ignore' }); } catch (_) {}
      setTimeout(() => {
        server.close();
        startProxy();
      }, 2000);
    } else {
      console.error('[artifact-proxy] Fatal error:', err.message);
      process.exit(1);
    }
  });

  server.listen(FROM, '0.0.0.0', () => {
    console.log(`[artifact-proxy] Listening on port ${FROM} -> ${TARGET}`);
  });
}

waitForServer();
