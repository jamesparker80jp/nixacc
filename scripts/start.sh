#!/bin/bash
# Wait up to 30 seconds for the nixron artifact on port 21923.
# If it comes up, proxy port 5000 -> 21923 (lightweight, no memory cost).
# If it doesn't come up in time, start nixron directly on port 5000 as fallback.

TIMEOUT=30
ELAPSED=0

echo "[start] Waiting up to ${TIMEOUT}s for nixron artifact on port 21923..."
while [ $ELAPSED -lt $TIMEOUT ]; do
  if curl -s -o /dev/null -f http://localhost:21923/; then
    echo "[start] Artifact ready. Starting proxy on port 5000 -> 21923..."
    exec node -e "
const http = require('http');
const server = http.createServer((req, res) => {
  const options = {
    hostname: 'localhost',
    port: 21923,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: 'localhost:21923' },
  };
  const proxy = http.request(options, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  proxy.on('error', () => { res.writeHead(502); res.end('Nixron restarting...'); });
  req.pipe(proxy);
});
server.listen(5000, '0.0.0.0', () => console.log('[proxy] port 5000 -> 21923'));
"
  fi
  sleep 1
  ELAPSED=$((ELAPSED + 1))
done

# Artifact didn't start in time — run nixron directly on port 5000
echo "[start] Artifact not ready after ${TIMEOUT}s. Starting nixron directly on port 5000..."
cd nixron
exec NODE_OPTIONS='--max-old-space-size=384' PORT=5000 npm run dev
