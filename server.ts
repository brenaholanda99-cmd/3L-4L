import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  buildClientPayload,
  clearRoomTimer,
  computeSortedLeaderboard,
  createRoomRecord,
  processRoomAction,
  type RoomRecord,
} from './src/utils/kahootRoomCore.ts';

interface SocketMeta {
  roomCode: string | null;
  clientId: string;
  isHost: boolean;
}

const rooms = new Map<string, RoomRecord>();
const roomSockets = new Map<string, Set<WebSocket>>();
const socketMetaMap = new WeakMap<WebSocket, SocketMeta>();

function generateRoomCode(): string {
  for (let i = 0; i < 40; i += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function broadcastRoom(room: RoomRecord) {
  const sockets = roomSockets.get(room.code);
  if (!sockets) return;

  sockets.forEach((ws) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const meta = socketMetaMap.get(ws);
    if (!meta) return;
    ws.send(JSON.stringify(buildClientPayload(room, meta)));
  });
}

function safeSendError(ws: WebSocket, message: string) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'room:error', message }));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Allow CORS on /api/rooms* so fallback or cross-origin clients don't fail preflight
  app.use('/api/rooms', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-host-secret');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Periodic cleanup for abandoned rooms (> 6 hours)
  setInterval(() => {
    const now = Date.now();
    rooms.forEach((room, code) => {
      if (now - room.createdAt > 6 * 60 * 60 * 1000) {
        clearRoomTimer(room);
        rooms.delete(code);
        roomSockets.delete(code);
      }
    });
  }, 15 * 60 * 1000);

  // Create new Kahoot room (Equipe 6 is always Room Master)
  app.post('/api/rooms', (req, res) => {
    const code = generateRoomCode();
    const hostSecret = crypto.randomBytes(16).toString('hex');
    const hostClientId =
      typeof req.body?.clientId === 'string' && req.body.clientId.trim()
        ? req.body.clientId.trim()
        : crypto.randomBytes(8).toString('hex');

    const room = createRoomRecord(code, hostSecret, hostClientId);
    rooms.set(code, room);
    roomSockets.set(code, new Set());

    res.status(201).json({
      roomCode: code,
      hostSecret,
      state: buildClientPayload(room, {
        clientId: hostClientId,
        isHost: true,
      }),
    });
  });

  // Inspect room summary
  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code ?? '').trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({
        error: 'Sala não encontrada. Confira o código com o Mestre da Sala (Equipe 6).',
      });
      return;
    }
    res.json({
      roomCode: room.code,
      phase: room.phase,
      teamsInOrder: computeSortedLeaderboard(room, '', false).sort((a, b) => a.order - b.order),
    });
  });

  // HTTP state polling fallback (used automatically if WebSocket is blocked/reconnecting)
  app.get('/api/rooms/:code/state', (req, res) => {
    const code = String(req.params.code ?? '').trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada ou encerrada.' });
      return;
    }

    const clientId = String(req.query.clientId ?? '').trim();
    const hostSecret = String(req.headers['x-host-secret'] ?? req.query.hostSecret ?? '').trim();
    const isHost = Boolean(hostSecret && hostSecret === room.hostSecret);

    if (clientId) {
      room.teams.forEach((team) => {
        if (team.claimedByClientId === clientId) {
          team.connected = true;
          team.lastSeenMs = Date.now();
        }
      });
    }

    res.json({
      state: buildClientPayload(room, { clientId, isHost }),
    });
  });

  // HTTP action fallback (ensures clicks work even if WS is temporarily unavailable)
  app.post('/api/rooms/:code/action', (req, res) => {
    const code = String(req.params.code ?? '').trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada ou encerrada.' });
      return;
    }

    const clientId = String(req.body?.clientId ?? '').trim();
    const hostSecret = String(
      req.headers['x-host-secret'] ?? req.body?.hostSecret ?? ''
    ).trim();
    const action = (req.body?.action ?? {}) as Record<string, unknown>;

    if (!clientId) {
      res.status(400).json({ error: 'Identificador de sessão ausente.' });
      return;
    }

    const meta = {
      clientId,
      isHost: Boolean(hostSecret && hostSecret === room.hostSecret),
    };

    const result = processRoomAction(room, meta, action, broadcastRoom);
    if (!result.ok) {
      res.status(403).json({
        error: result.error,
        state: buildClientPayload(room, meta),
      });
      return;
    }

    res.json({
      state: buildClientPayload(room, meta),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const initialMeta: SocketMeta = {
      roomCode: null,
      clientId: crypto.randomBytes(8).toString('hex'),
      isHost: false,
    };
    socketMetaMap.set(ws, initialMeta);

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        safeSendError(ws, 'Mensagem inválida recebida pelo servidor.');
        return;
      }

      const type = String(msg.type ?? '');
      const meta = socketMetaMap.get(ws) ?? initialMeta;

      if (type === 'room:join') {
        const roomCode = String(msg.roomCode ?? '').trim();
        const clientId = String(msg.clientId ?? '').trim() || meta.clientId;
        const hostSecret = typeof msg.hostSecret === 'string' ? msg.hostSecret : '';

        const room = rooms.get(roomCode);
        if (!room) {
          safeSendError(ws, 'Sala não encontrada ou encerrada.');
          return;
        }

        if (meta.roomCode && meta.roomCode !== roomCode) {
          roomSockets.get(meta.roomCode)?.delete(ws);
        }

        meta.roomCode = roomCode;
        meta.clientId = clientId;
        meta.isHost = Boolean(hostSecret && hostSecret === room.hostSecret);
        socketMetaMap.set(ws, meta);

        let sockets = roomSockets.get(roomCode);
        if (!sockets) {
          sockets = new Set();
          roomSockets.set(roomCode, sockets);
        }
        sockets.add(ws);

        room.teams.forEach((team) => {
          if (team.claimedByClientId === clientId) {
            team.connected = true;
            team.lastSeenMs = Date.now();
          }
        });

        broadcastRoom(room);
        return;
      }

      if (type === 'room:ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'room:pong', serverTimeMs: Date.now() }));
        }
        return;
      }

      if (!meta.roomCode) {
        safeSendError(ws, 'Conecte-se primeiro a uma sala.');
        return;
      }

      const room = rooms.get(meta.roomCode);
      if (!room) {
        safeSendError(ws, 'Esta sala não existe mais.');
        return;
      }

      const result = processRoomAction(room, meta, msg, broadcastRoom);
      if (!result.ok) {
        safeSendError(ws, result.error);
      }
    });

    ws.on('close', () => {
      const meta = socketMetaMap.get(ws);
      if (!meta || !meta.roomCode) return;
      roomSockets.get(meta.roomCode)?.delete(ws);

      const room = rooms.get(meta.roomCode);
      if (!room) return;

      const sockets = roomSockets.get(meta.roomCode);
      const stillConnected = Array.from(sockets ?? []).some((other) => {
        if (other === ws || other.readyState !== WebSocket.OPEN) return false;
        return socketMetaMap.get(other)?.clientId === meta.clientId;
      });

      if (!stillConnected) {
        room.teams.forEach((team) => {
          if (team.claimedByClientId === meta.clientId) {
            team.connected = false;
          }
        });
        broadcastRoom(room);
      }
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
