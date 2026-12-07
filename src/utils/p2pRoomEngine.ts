import Peer, { type DataConnection } from 'peerjs';
import {
  buildClientPayload,
  clearRoomTimer,
  createRoomRecord,
  processRoomAction,
  type RoomRecord,
  type RoomStatePayload,
} from './kahootRoomCore';

function getPeerIdForRoom(roomCode: string): string {
  return `logistica-kahoot-sala-${roomCode}`;
}

export interface P2PRoomController {
  mode: 'host' | 'guest';
  sendAction: (action: Record<string, unknown>) => void;
  close: () => void;
}

interface WireMessage {
  kind: 'join' | 'action' | 'state' | 'error';
  clientId?: string;
  hostSecret?: string;
  action?: Record<string, unknown>;
  state?: RoomStatePayload;
  message?: string;
  targetClientId?: string;
}

/**
 * Starts a P2P WebRTC + BroadcastChannel room host (used on static hosts like GitHub Pages
 * where Express/WebSocket backend is not present).
 */
export function startP2PHostRoom(
  roomCode: string,
  hostClientId: string,
  hostSecret: string,
  callbacks: {
    onState: (state: RoomStatePayload) => void;
    onConnectionChange: (connected: boolean) => void;
    onError: (message: string) => void;
  }
): P2PRoomController {
  const room: RoomRecord = createRoomRecord(roomCode, hostSecret, hostClientId);
  const hostTeam = room.teams.find((t) => t.isHostTeam);
  if (hostTeam) {
    hostTeam.connected = true;
  }

  const connections = new Map<DataConnection, { clientId: string; isHost: boolean }>();
  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(`logistica_kahoot_${roomCode}`)
      : null;

  const broadcastAll = (targetRoom: RoomRecord) => {
    const hostState = buildClientPayload(targetRoom, {
      clientId: hostClientId,
      isHost: true,
    });
    callbacks.onState(hostState);

    connections.forEach((meta, conn) => {
      if (!conn.open) return;
      const payload = buildClientPayload(targetRoom, meta);
      conn.send({ kind: 'state', state: payload } satisfies WireMessage);
    });

    if (channel) {
      // BroadcastChannel fallback for other tabs in the same browser
      targetRoom.teams.forEach((t) => {
        if (t.claimedByClientId && t.claimedByClientId !== hostClientId) {
          channel.postMessage({
            kind: 'state',
            targetClientId: t.claimedByClientId,
            state: buildClientPayload(targetRoom, {
              clientId: t.claimedByClientId,
              isHost: false,
            }),
          } satisfies WireMessage);
        }
      });
      channel.postMessage({
        kind: 'state',
        targetClientId: '*',
        state: buildClientPayload(targetRoom, {
          clientId: '__broadcast_observer__',
          isHost: false,
        }),
      } satisfies WireMessage);
    }
  };

  const handleIncoming = (
    senderClientId: string,
    senderSecret: string,
    msgKind: 'join' | 'action',
    action?: Record<string, unknown>,
    replyError?: (err: string) => void
  ) => {
    const isHost = Boolean(senderSecret && senderSecret === room.hostSecret);
    if (msgKind === 'join') {
      room.teams.forEach((t) => {
        if (t.claimedByClientId === senderClientId) {
          t.connected = true;
          t.lastSeenMs = Date.now();
        }
      });
      broadcastAll(room);
      return;
    }

    if (msgKind === 'action' && action) {
      const result = processRoomAction(room, { clientId: senderClientId, isHost }, action, broadcastAll);
      if (!result.ok && replyError) {
        replyError(result.error);
      }
    }
  };

  if (channel) {
    channel.onmessage = (ev: MessageEvent<WireMessage>) => {
      const msg = ev.data;
      if (!msg || !msg.clientId || msg.clientId === hostClientId) return;
      if (msg.kind === 'join' || msg.kind === 'action') {
        handleIncoming(msg.clientId, msg.hostSecret ?? '', msg.kind, msg.action, (err) => {
          channel.postMessage({
            kind: 'error',
            targetClientId: msg.clientId,
            message: err,
          } satisfies WireMessage);
        });
      }
    };
  }

  let peer: Peer | null = null;
  try {
    peer = new Peer(getPeerIdForRoom(roomCode));
    peer.on('open', () => {
      callbacks.onConnectionChange(true);
      broadcastAll(room);
    });

    peer.on('connection', (conn) => {
      conn.on('data', (raw) => {
        const msg = raw as WireMessage;
        if (!msg || typeof msg !== 'object') return;
        const cid = msg.clientId ?? conn.peer;
        const isHost = Boolean(msg.hostSecret && msg.hostSecret === room.hostSecret);
        connections.set(conn, { clientId: cid, isHost });

        if (msg.kind === 'join' || msg.kind === 'action') {
          handleIncoming(cid, msg.hostSecret ?? '', msg.kind, msg.action, (err) => {
            if (conn.open) {
              conn.send({ kind: 'error', message: err } satisfies WireMessage);
            }
          });
        }
      });

      conn.on('close', () => {
        const meta = connections.get(conn);
        connections.delete(conn);
        if (!meta) return;
        room.teams.forEach((t) => {
          if (t.claimedByClientId === meta.clientId && !t.isHostTeam) {
            t.connected = false;
          }
        });
        broadcastAll(room);
      });
    });

    peer.on('error', () => {
      // Keep local BroadcastChannel active even if PeerJS signaling fails on restricted Wi-Fi
      callbacks.onConnectionChange(Boolean(channel));
    });
  } catch {
    callbacks.onConnectionChange(Boolean(channel));
  }

  // Emit initial host state immediately
  broadcastAll(room);

  return {
    mode: 'host',
    sendAction: (action) => {
      const res = processRoomAction(room, { clientId: hostClientId, isHost: true }, action, broadcastAll);
      if (!res.ok) {
        callbacks.onError(res.error);
      }
    },
    close: () => {
      clearRoomTimer(room);
      connections.forEach((_m, conn) => conn.close());
      connections.clear();
      channel?.close();
      peer?.destroy();
    },
  };
}

/**
 * Connects as a guest player to a P2P WebRTC / BroadcastChannel room host.
 */
export function connectP2PGuestRoom(
  roomCode: string,
  clientId: string,
  callbacks: {
    onState: (state: RoomStatePayload) => void;
    onConnectionChange: (connected: boolean) => void;
    onError: (message: string) => void;
  }
): P2PRoomController {
  let active = true;
  let conn: DataConnection | null = null;
  let receivedAnyState = false;

  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(`logistica_kahoot_${roomCode}`)
      : null;

  if (channel) {
    channel.onmessage = (ev: MessageEvent<WireMessage>) => {
      if (!active) return;
      const msg = ev.data;
      if (!msg) return;
      if (msg.kind === 'state' && msg.state) {
        if (msg.targetClientId === clientId || (msg.targetClientId === '*' && !receivedAnyState)) {
          receivedAnyState = true;
          callbacks.onConnectionChange(true);
          callbacks.onState(msg.state);
        }
      } else if (msg.kind === 'error' && msg.targetClientId === clientId && msg.message) {
        callbacks.onError(msg.message);
      }
    };
    channel.postMessage({ kind: 'join', clientId } satisfies WireMessage);
  }

  let peer: Peer | null = null;
  const connectTimeout = window.setTimeout(() => {
    if (!active || receivedAnyState) return;
    callbacks.onError(
      'Sala não encontrada ou inacessível. Verifique o código com a Equipe 6 (Mestre da Sala).'
    );
  }, 8500);

  try {
    peer = new Peer();
    peer.on('open', () => {
      if (!active || !peer) return;
      const c = peer.connect(getPeerIdForRoom(roomCode), { reliable: true });
      conn = c;

      c.on('open', () => {
        if (!active) return;
        callbacks.onConnectionChange(true);
        c.send({ kind: 'join', clientId } satisfies WireMessage);
      });

      c.on('data', (raw) => {
        if (!active) return;
        const msg = raw as WireMessage;
        if (!msg || typeof msg !== 'object') return;
        if (msg.kind === 'state' && msg.state) {
          receivedAnyState = true;
          window.clearTimeout(connectTimeout);
          callbacks.onConnectionChange(true);
          callbacks.onState(msg.state);
        } else if (msg.kind === 'error' && msg.message) {
          callbacks.onError(msg.message);
        }
      });

      c.on('close', () => {
        if (!active) return;
        callbacks.onConnectionChange(false);
      });

      c.on('error', () => {
        if (!active) return;
        if (!receivedAnyState) {
          callbacks.onConnectionChange(false);
        }
      });
    });

    peer.on('error', () => {
      if (!active || receivedAnyState) return;
      if (!channel) {
        callbacks.onError('Não foi possível conectar à sala P2P.');
      }
    });
  } catch {
    // Rely on BroadcastChannel if available
  }

  return {
    mode: 'guest',
    sendAction: (action) => {
      if (conn && conn.open) {
        conn.send({ kind: 'action', clientId, action } satisfies WireMessage);
      } else if (channel) {
        channel.postMessage({ kind: 'action', clientId, action } satisfies WireMessage);
      } else {
        callbacks.onError('Conexão com a sala ainda está sendo estabelecida.');
      }
    },
    close: () => {
      active = false;
      window.clearTimeout(connectTimeout);
      conn?.close();
      channel?.close();
      peer?.destroy();
    },
  };
}
