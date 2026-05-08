#!/bin/bash
# Lightweight reverse proxy: forwards port 5000 → port 21923 (nixron artifact)
# This lets the main preview URL work while the artifact is the real server.
echo "[start] Waiting for nixron artifact to be ready on port 21923..."
until curl -s -o /dev/null -f http://localhost:21923/; do
  sleep 1
done
echo "[start] Nixron ready. Starting proxy on port 5000..."
node -e "
const http = require('http');
const server = http.createServer((req, res) => {
  const options = {
    hostname: 'localhost',
    port: 21923,
    path: req.url,
    method: req.method,
    headers: req.headers,
  };
  const proxy = http.request(options, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  proxy.on('error', (e) => {
    res.writeHead(502);
    res.end('Nixron starting...');
  });
  req.pipe(proxy);
});
server.listen(5000, '0.0.0.0', () => console.log('[proxy] Listening on port 5000 -> 21923'));
"
