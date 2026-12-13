/**
 * Domínio dos Distritos — Servidor WebSocket Cooperativo (Zero Dependências)
 * Permite jogar em salas compartilhadas em rede local (LAN) ou internet.
 *
 * Uso:
 *   node server/multiplayer-server.mjs
 *   PORT=8787 node server/multiplayer-server.mjs
 */
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';

const PORT = Number(process.env.PORT || 8787);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/** @type {Map<string, Set<ClientConn>>} */
const rooms = new Map();

/**
 * Codifica um frame WebSocket (RFC 6455) do servidor para o cliente (sem máscara).
 */
function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

class ClientConn {
  constructor(socket) {
    this.socket = socket;
    this.roomCode = null;
    this.senderId = null;
    this.peer = null;
    this.buffer = Buffer.alloc(0);
    this.fragmentChunks = [];
    this.fragmentOpcode = 0;
    this.closed = false;

    socket.on('data', (chunk) => this.onData(chunk));
    socket.on('close', () => this.cleanup());
    socket.on('error', () => this.cleanup());
  }

  sendJson(obj) {
    if (this.closed || this.socket.destroyed) return;
    const payload = Buffer.from(JSON.stringify(obj), 'utf8');
    this.socket.write(encodeWsFrame(0x1, payload));
  }

  sendPong(payload) {
    if (this.closed || this.socket.destroyed) return;
    this.socket.write(encodeWsFrame(0xA, payload));
  }

  onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);

    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < offset + 2) return;
        payloadLen = this.buffer.readUInt16BE(offset);
        offset += 2;
      } else if (payloadLen === 127) {
        if (this.buffer.length < offset + 8) return;
        const bigLen = this.buffer.readBigUInt64BE(offset);
        if (bigLen > 16n * 1024n * 1024n) {
          this.socket.destroy();
          return;
        }
        payloadLen = Number(bigLen);
        offset += 8;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) return;

      const maskKey = masked ? this.buffer.subarray(offset, offset + 4) : null;
      offset += maskLen;

      const payload = Buffer.from(this.buffer.subarray(offset, offset + payloadLen));
      this.buffer = this.buffer.subarray(offset + payloadLen);

      if (masked && maskKey) {
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= maskKey[i & 3];
        }
      }

      if (opcode === 0x8) {
        // Close
        this.cleanup();
        this.socket.end();
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        this.sendPong(payload);
        continue;
      }
      if (opcode === 0xA) {
        // Pong
        continue;
      }

      if (opcode !== 0x0) {
        this.fragmentOpcode = opcode;
        this.fragmentChunks = [payload];
      } else {
        this.fragmentChunks.push(payload);
      }

      if (fin) {
        const fullBuf = Buffer.concat(this.fragmentChunks);
        const finalOpcode = this.fragmentOpcode;
        this.fragmentChunks = [];
        this.fragmentOpcode = 0;

        if (finalOpcode === 0x1) {
          this.handleTextMessage(fullBuf.toString('utf8'));
        }
      }
    }
  }

  handleTextMessage(raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'subscribe' && typeof msg.roomCode === 'string') {
      const code = msg.roomCode.trim().toUpperCase().slice(0, 24);
      this.joinRoom(code, msg.senderId, msg.peer);
      return;
    }

    if (!this.roomCode) return;
    if (msg.peer) this.peer = msg.peer;
    if (msg.senderId) this.senderId = msg.senderId;

    const members = rooms.get(this.roomCode);
    if (!members) return;
    for (const member of members) {
      if (member !== this) {
        member.sendJson(msg);
      }
    }
  }

  joinRoom(code, senderId, peer) {
    if (this.roomCode && rooms.has(this.roomCode)) {
      rooms.get(this.roomCode).delete(this);
      if (rooms.get(this.roomCode).size === 0) {
        rooms.delete(this.roomCode);
      }
    }
    this.roomCode = code;
    this.senderId = senderId || this.senderId;
    this.peer = peer || this.peer;
    if (!rooms.has(code)) {
      rooms.set(code, new Set());
    }
    rooms.get(code).add(this);
    console.log(`[Sala ${code}] Jogador conectado (${this.peer?.name || this.senderId}) — Total: ${rooms.get(code).size}`);
  }

  cleanup() {
    if (this.closed) return;
    this.closed = true;
    if (this.roomCode && rooms.has(this.roomCode)) {
      const members = rooms.get(this.roomCode);
      members.delete(this);
      for (const member of members) {
        member.sendJson({
          roomCode: this.roomCode,
          senderId: this.senderId || 'unknown',
          type: 'leave',
          peer: this.peer || undefined,
        });
      }
      console.log(`[Sala ${this.roomCode}] Jogador saiu (${this.peer?.name || this.senderId}) — Restantes: ${members.size}`);
      if (members.size === 0) {
        rooms.delete(this.roomCode);
      }
    }
  }
}

const server = http.createServer((req, res) => {
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  });
  const activeRooms = {};
  for (const [code, members] of rooms.entries()) {
    activeRooms[code] = members.size;
  }
  res.end(
    JSON.stringify({
      service: 'Dominio dos Distritos Multiplayer Server',
      status: 'online',
      port: PORT,
      rooms: activeRooms,
    })
  );
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + WS_GUID)
    .digest('base64');

  const responseHeaders = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '\r\n',
  ].join('\r\n');

  socket.write(responseHeaders);
  new ClientConn(socket);
});

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const net of list) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('====================================================');
  console.log(' Domínio dos Distritos — Servidor Multiplayer Online');
  console.log('====================================================');
  console.log(` Local: ws://localhost:${PORT}`);
  for (const ip of getLanAddresses()) {
    console.log(` Rede (LAN): ws://${ip}:${PORT}`);
  }
  console.log(' Status HTTP: http://localhost:' + PORT);
  console.log(' Pressione Ctrl+C para encerrar.');
});
