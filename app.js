'use strict';
// Fleet Node.js adapter — PaaS with only a web entry (VLESS+WS).
// Same parameter set as the Docker image (entrypoint.sh): PORT, UUID, WS_PATH.
// Listens on 0.0.0.0:$PORT (platforms route HTTPS to it); /sub serves the link.
const http = require('http');
const net = require('net');
const WebSocket = require('ws');

const PORT = Number(process.env.PORT || 8000);
const UUID = process.env.UUID || '';
const WS_PATH = process.env.WS_PATH || '/fleet-ws';
const PUBLIC_HOST = process.env.PUBLIC_HOST || '';
const PUBLIC_PORT = process.env.PUBLIC_PORT || '443';
const REMARK = process.env.REMARK || 'Fleet';
if (!UUID) { console.error('fleet: UUID env var is required'); process.exit(2); }
const UUID_HEX = UUID.replace(/-/g, '');

const server = http.createServer((req, res) => {
  const pathname = req.url.split('?')[0];
  if (pathname === '/sub' && PUBLIC_HOST) {
    const link = 'vless://' + UUID + '@' + PUBLIC_HOST + ':' + PUBLIC_PORT
      + '?encryption=none&security=tls&type=ws&host=' + PUBLIC_HOST
      + '&path=' + encodeURIComponent(WS_PATH)
      + '&sni=' + PUBLIC_HOST + '#' + encodeURIComponent(REMARK);
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(link + '\n');
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('not found\n');
});

const wss = new WebSocket.Server({ noServer: true });
server.on('upgrade', (req, socket, head) => {
  if (req.url.split('?')[0] !== WS_PATH) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
  let tcp = null, headerParsed = false, headerBuf = Buffer.alloc(0), closed = false;
  const closeAll = () => {
    if (closed) return; closed = true;
    try { ws.close(); } catch (e) {}
    try { if (tcp) tcp.destroy(); } catch (e) {}
  };
  ws.on('message', (data) => {
    if (closed) return;
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (!headerParsed) {
      headerBuf = Buffer.concat([headerBuf, buf]);
      if (headerBuf.length < 22) return;
      if (headerBuf[0] !== 0 || headerBuf.slice(1, 17).toString('hex') !== UUID_HEX) { closeAll(); return; }
      const addonLen = headerBuf[17];
      if (headerBuf[18] !== 1) { closeAll(); return; }
      const port = headerBuf.readUInt16BE(19);
      const atyp = headerBuf[21];
      let addr = '', headerLen = 0;
      if (atyp === 1) { addr = Array.from(headerBuf.slice(22, 26)).join('.'); headerLen = 26; }
      else if (atyp === 2) { const l = headerBuf[22]; addr = headerBuf.slice(23, 23 + l).toString(); headerLen = 23 + l; }
      else if (atyp === 3) { const p = []; for (let i = 0; i < 16; i += 2) p.push(headerBuf.readUInt16BE(22 + i).toString(16)); addr = p.join(':'); headerLen = 38; }
      else { closeAll(); return; }
      headerLen += addonLen;
      if (headerBuf.length < headerLen) return;
      ws.send(Buffer.from([0x00, 0x00]));
      tcp = net.connect(port, addr, () => {
        const rest = headerBuf.slice(headerLen);
        if (rest.length) tcp.write(rest);
        headerBuf = null;
      });
      tcp.on('data', (c) => { if (ws.readyState === WebSocket.OPEN) ws.send(c); });
      tcp.on('error', closeAll);
      tcp.on('close', closeAll);
      headerParsed = true;
    } else if (tcp && !tcp.destroyed) tcp.write(buf);
  });
  ws.on('close', closeAll);
  ws.on('error', closeAll);
});

server.listen(PORT, '0.0.0.0', () => console.log('fleet: vless-ws listening on 0.0.0.0:' + PORT + ' path ' + WS_PATH));
