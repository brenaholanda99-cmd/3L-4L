import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  TIEBREAKER_QUESTIONS,
  TRUE_FALSE_QUESTIONS,
} from './src/data/logisticsData.ts';

type RoomPhase = 'lobby' | 'question' | 'reveal' | 'tiebreaker' | 'finished';
type ScoringMode = 'kahoot' | 'fixed10';

interface TeamSlot {
  id: string;
  order: number;
  name: string;
  isHostTeam: boolean;
  claimedByClientId: string | null;
  connected: boolean;
  score: number;
  correctCount: number;
  answeredCount: number;
  tiebreakerBonus: number;
  lastRoundDelta: number;
  lastRoundCorrect: boolean | null;
}

interface RoomSettings {
  questionCount: 8 | 16;
  roundSeconds: 20 | 30 | 45;
  scoringMode: ScoringMode;
  hostParticipates: boolean;
}

interface RoomAnswerRecord {
  choice: boolean;
  answeredAtMs: number;
}

interface RoomRecord {
  code: string;
  hostSecret: string;
  createdAt: number;
  phase: RoomPhase;
  settings: RoomSettings;
  teams: TeamSlot[];
  roundIndex: number;
  roundStartedAtMs: number;
  roundDeadlineMs: number;
  roundTimer: NodeJS.Timeout | null;
  answersByRound: Record<string, Record<string, RoomAnswerRecord>>;
  tiebreakerTargetIds: string[];
  tiebreakerQuestionIdx: number;
  tiebreakerGuesses: Record<string, number>;
  tiebreakerRevealed: boolean;
  tiebreakerWinners: string[];
}

interface PublicTeamView {
  id: string;
  order: number;
  name: string;
  isHostTeam: boolean;
  claimed: boolean;
  claimedByMe: boolean;
  connected: boolean;
  score: number;
  correctCount: number;
  answeredCount: number;
  tiebreakerBonus: number;
  lastRoundDelta: number;
  lastRoundCorrect: boolean | null;
  hasAnsweredCurrent: boolean;
  currentChoice?: boolean;
  rank: number;
}

interface SocketMeta {
  roomCode: string | null;
  clientId: string;
  isHost: boolean;
}

const DEFAULT_TEAMS: Array<{ id: string; order: number; name: string; isHostTeam: boolean }> = [
  { id: 't1', order: 1, name: 'Erisvando e Vanessa', isHostTeam: false },
  { id: 't2', order: 2, name: 'Vitória e Isabelly', isHostTeam: false },
  { id: 't3', order: 3, name: 'Fafá e João Carlos', isHostTeam: false },
  { id: 't4', order: 4, name: 'Cecília e Nemésio', isHostTeam: false },
  { id: 't5', order: 5, name: 'Jairo e Shailla', isHostTeam: false },
  { id: 't6', order: 6, name: 'Brena e Wanderleia', isHostTeam: true },
  { id: 't7', order: 7, name: 'Bruna e Layane', isHostTeam: false },
  { id: 't8', order: 8, name: 'Sinara e Leandro', isHostTeam: false },
];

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

function createInitialTeams(): TeamSlot[] {
  return DEFAULT_TEAMS.map((t) => ({
    id: t.id,
    order: t.order,
    name: t.name,
    isHostTeam: t.isHostTeam,
    claimedByClientId: null,
    connected: false,
    score: 0,
    correctCount: 0,
    answeredCount: 0,
    tiebreakerBonus: 0,
    lastRoundDelta: 0,
    lastRoundCorrect: null,
  }));
}

function getActiveQuestions(room: RoomRecord) {
  return TRUE_FALSE_QUESTIONS.slice(0, room.settings.questionCount);
}

function computeSortedLeaderboard(
  room: RoomRecord,
  viewerClientId: string,
  revealChoices: boolean
): PublicTeamView[] {
  const activeQs = getActiveQuestions(room);
  const currentQ = activeQs[room.roundIndex];
  const currentVotes = currentQ ? room.answersByRound[currentQ.id] ?? {} : {};

  const sorted = [...room.teams].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    return a.order - b.order;
  });

  return sorted.map((team, idx) => {
    let rank = 1;
    if (idx > 0) {
      const prev = sorted[idx - 1];
      if (team.score === prev.score) {
        for (let k = idx - 1; k >= 0; k -= 1) {
          if (sorted[k].score === team.score) {
            rank = k + 1;
          } else {
            break;
          }
        }
      } else {
        rank = idx + 1;
      }
    }

    const vote = currentVotes[team.id];
    const isMine = team.claimedByClientId === viewerClientId;

    return {
      id: team.id,
      order: team.order,
      name: team.name,
      isHostTeam: team.isHostTeam,
      claimed: Boolean(team.claimedByClientId),
      claimedByMe: isMine,
      connected: team.connected,
      score: team.score,
      correctCount: team.correctCount,
      answeredCount: team.answeredCount,
      tiebreakerBonus: team.tiebreakerBonus,
      lastRoundDelta: team.lastRoundDelta,
      lastRoundCorrect: team.lastRoundCorrect,
      hasAnsweredCurrent: vote !== undefined,
      currentChoice: revealChoices || isMine ? vote?.choice : undefined,
      rank,
    };
  });
}

function computeTiedGroups(leaderboard: PublicTeamView[]) {
  const byScore = new Map<number, PublicTeamView[]>();
  leaderboard.forEach((team) => {
    const existing = byScore.get(team.score) ?? [];
    existing.push(team);
    byScore.set(team.score, existing);
  });

  const groups: Array<{ rank: number; score: number; teamIds: string[]; teamNames: string[] }> = [];
  byScore.forEach((group, score) => {
    if (group.length > 1) {
      groups.push({
        rank: group[0].rank,
        score,
        teamIds: group.map((t) => t.id),
        teamNames: group.map((t) => t.name),
      });
    }
  });

  return groups.sort((a, b) => a.rank - b.rank);
}

function buildClientPayload(room: RoomRecord, meta: SocketMeta) {
  const activeQs = getActiveQuestions(room);
  const currentQ = activeQs[room.roundIndex];
  const revealChoices = room.phase === 'reveal' || room.phase === 'finished';
  const leaderboard = computeSortedLeaderboard(room, meta.clientId, revealChoices);

  // Teams in fixed slot order (1..8) for lobby/picker stability
  const teamsInOrder = [...leaderboard].sort((a, b) => a.order - b.order);
  const myTeam = leaderboard.find((t) => t.claimedByMe) ?? null;

  const eligibleParticipants = room.teams.filter(
    (t) => t.claimedByClientId && (room.settings.hostParticipates || !t.isHostTeam)
  );
  const currentVotes = currentQ ? room.answersByRound[currentQ.id] ?? {} : {};
  const answeredEligibleCount = eligibleParticipants.filter(
    (t) => currentVotes[t.id] !== undefined
  ).length;

  const currentTiebreaker =
    TIEBREAKER_QUESTIONS[room.tiebreakerQuestionIdx % TIEBREAKER_QUESTIONS.length];

  return {
    type: 'room:state',
    serverTimeMs: Date.now(),
    roomCode: room.code,
    isHost: meta.isHost,
    myTeamId: myTeam?.id ?? null,
    phase: room.phase,
    settings: room.settings,
    roundIndex: room.roundIndex,
    totalRounds: activeQs.length,
    roundStartedAtMs: room.roundStartedAtMs,
    roundDeadlineMs: room.roundDeadlineMs,
    answeredEligibleCount,
    eligibleTeamCount: eligibleParticipants.length,
    teamsInOrder,
    leaderboard,
    tiedGroups: room.phase === 'finished' || room.phase === 'tiebreaker' ? computeTiedGroups(leaderboard) : [],
    currentQuestion: currentQ
      ? {
          id: currentQ.id,
          axis: currentQ.axis,
          focusLayer: currentQ.focusLayer,
          statement: currentQ.statement,
          ...(room.phase === 'reveal'
            ? {
                isTrue: currentQ.isTrue,
                explanation: currentQ.explanation,
                sourceLabel: currentQ.sourceLabel,
              }
            : {}),
        }
      : null,
    tiebreaker:
      room.phase === 'tiebreaker'
        ? {
            questionIndex: room.tiebreakerQuestionIdx,
            totalTiebreakers: TIEBREAKER_QUESTIONS.length,
            prompt: currentTiebreaker.prompt,
            unit: currentTiebreaker.unit,
            step: currentTiebreaker.step,
            targetTeamIds: room.tiebreakerTargetIds,
            revealed: room.tiebreakerRevealed,
            winners: room.tiebreakerWinners,
            submittedTeamIds: Object.keys(room.tiebreakerGuesses),
            guesses: room.tiebreakerRevealed
              ? room.tiebreakerGuesses
              : Object.fromEntries(
                  Object.entries(room.tiebreakerGuesses).filter(
                    ([teamId]) => teamId === myTeam?.id || meta.isHost
                  )
                ),
            ...(room.tiebreakerRevealed
              ? {
                  correctValue: currentTiebreaker.correctValue,
                  explanation: currentTiebreaker.explanation,
                  sourceLabel: currentTiebreaker.sourceLabel,
                }
              : {}),
          }
        : null,
  };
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

function clearRoomTimer(room: RoomRecord) {
  if (room.roundTimer) {
    clearTimeout(room.roundTimer);
    room.roundTimer = null;
  }
}

function evaluateAndRevealRound(room: RoomRecord) {
  if (room.phase !== 'question') return;
  clearRoomTimer(room);

  const activeQs = getActiveQuestions(room);
  const currentQ = activeQs[room.roundIndex];
  if (!currentQ) return;

  const votes = room.answersByRound[currentQ.id] ?? {};
  const totalWindowMs = Math.max(1000, room.roundDeadlineMs - room.roundStartedAtMs);

  room.teams.forEach((team) => {
    const vote = votes[team.id];
    if (vote === undefined) {
      team.lastRoundDelta = 0;
      team.lastRoundCorrect = null;
      return;
    }

    team.answeredCount += 1;
    if (vote.choice === currentQ.isTrue) {
      let earned = 10;
      if (room.settings.scoringMode === 'kahoot') {
        const remainingMs = Math.max(0, room.roundDeadlineMs - vote.answeredAtMs);
        const speedRatio = Math.min(1, Math.max(0, remainingMs / totalWindowMs));
        earned = 100 + Math.round(50 * speedRatio);
      }
      team.score += earned;
      team.correctCount += 1;
      team.lastRoundDelta = earned;
      team.lastRoundCorrect = true;
    } else {
      team.lastRoundDelta = 0;
      team.lastRoundCorrect = false;
    }
  });

  room.phase = 'reveal';
  broadcastRoom(room);
}

function startQuestionRound(room: RoomRecord, index: number) {
  clearRoomTimer(room);
  const activeQs = getActiveQuestions(room);
  if (index >= activeQs.length) {
    room.phase = 'finished';
    broadcastRoom(room);
    return;
  }

  room.roundIndex = index;
  room.phase = 'question';
  room.roundStartedAtMs = Date.now();
  room.roundDeadlineMs = room.roundStartedAtMs + room.settings.roundSeconds * 1000;
  room.teams.forEach((team) => {
    team.lastRoundDelta = 0;
    team.lastRoundCorrect = null;
  });

  room.roundTimer = setTimeout(() => {
    evaluateAndRevealRound(room);
  }, room.settings.roundSeconds * 1000 + 250);

  broadcastRoom(room);
}

function safeSendError(ws: WebSocket, message: string) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'room:error', message }));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // REST API for creating or inspecting rooms
  app.post('/api/rooms', (req, res) => {
    const code = generateRoomCode();
    const hostSecret = crypto.randomBytes(16).toString('hex');
    const hostClientId =
      typeof req.body?.clientId === 'string' && req.body.clientId.trim()
        ? req.body.clientId.trim()
        : crypto.randomBytes(8).toString('hex');

    const teams = createInitialTeams();
    // Equipe 6 (Brena e Wanderleia) is always the room master
    const hostTeam = teams.find((t) => t.isHostTeam);
    if (hostTeam) {
      hostTeam.claimedByClientId = hostClientId;
    }

    const room: RoomRecord = {
      code,
      hostSecret,
      createdAt: Date.now(),
      phase: 'lobby',
      settings: {
        questionCount: 16,
        roundSeconds: 30,
        scoringMode: 'kahoot',
        hostParticipates: false,
      },
      teams,
      roundIndex: 0,
      roundStartedAtMs: 0,
      roundDeadlineMs: 0,
      roundTimer: null,
      answersByRound: {},
      tiebreakerTargetIds: [],
      tiebreakerQuestionIdx: 0,
      tiebreakerGuesses: {},
      tiebreakerRevealed: false,
      tiebreakerWinners: [],
    };

    rooms.set(code, room);
    roomSockets.set(code, new Set());

    res.status(201).json({
      roomCode: code,
      hostSecret,
      state: buildClientPayload(room, {
        roomCode: code,
        clientId: hostClientId,
        isHost: true,
      }),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code ?? '').trim();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada. Confira o código com o Mestre da Sala.' });
      return;
    }
    res.json({
      roomCode: room.code,
      phase: room.phase,
      teamsInOrder: computeSortedLeaderboard(room, '', false).sort((a, b) => a.order - b.order),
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

        // Remove from previous room if switching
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

        // If this client already owns a team, mark connected
        room.teams.forEach((team) => {
          if (team.claimedByClientId === clientId) {
            team.connected = true;
          }
        });

        broadcastRoom(room);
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

      if (type === 'player:select_team') {
        const teamId = String(msg.teamId ?? '');
        const targetTeam = room.teams.find((t) => t.id === teamId);
        if (!targetTeam) {
          safeSendError(ws, 'Equipe inválida.');
          return;
        }

        if (targetTeam.isHostTeam && !meta.isHost) {
          safeSendError(
            ws,
            'A Equipe 6 (Brena e Wanderleia) é reservada ao Mestre da Sala.'
          );
          return;
        }

        if (
          targetTeam.claimedByClientId &&
          targetTeam.claimedByClientId !== meta.clientId &&
          targetTeam.connected
        ) {
          safeSendError(ws, `${targetTeam.name} já está conectada em outro dispositivo.`);
          return;
        }

        // Release any non-host team previously held by this client
        room.teams.forEach((t) => {
          if (t.claimedByClientId === meta.clientId && t.id !== teamId && !t.isHostTeam) {
            t.claimedByClientId = null;
            t.connected = false;
          }
        });

        targetTeam.claimedByClientId = meta.clientId;
        targetTeam.connected = true;
        broadcastRoom(room);
        return;
      }

      if (type === 'player:leave_team') {
        room.teams.forEach((t) => {
          if (t.claimedByClientId === meta.clientId && !t.isHostTeam) {
            t.claimedByClientId = null;
            t.connected = false;
          }
        });
        broadcastRoom(room);
        return;
      }

      if (type === 'player:submit_answer') {
        if (room.phase !== 'question') return;
        const activeQs = getActiveQuestions(room);
        const currentQ = activeQs[room.roundIndex];
        if (!currentQ) return;

        const myTeam = room.teams.find((t) => t.claimedByClientId === meta.clientId);
        if (!myTeam) {
          safeSendError(ws, 'Selecione sua equipe antes de responder.');
          return;
        }

        if (myTeam.isHostTeam && !room.settings.hostParticipates) {
          safeSendError(ws, 'O Mestre da Sala está configurado apenas para apresentar.');
          return;
        }

        if (typeof msg.choice !== 'boolean') return;

        if (!room.answersByRound[currentQ.id]) {
          room.answersByRound[currentQ.id] = {};
        }

        // Lock first valid answer in this round (idempotent)
        if (room.answersByRound[currentQ.id][myTeam.id] !== undefined) {
          return;
        }

        room.answersByRound[currentQ.id][myTeam.id] = {
          choice: msg.choice,
          answeredAtMs: Date.now(),
        };

        // Check if all connected eligible teams have answered -> auto reveal!
        const eligibleConnected = room.teams.filter(
          (t) =>
            t.claimedByClientId &&
            t.connected &&
            (room.settings.hostParticipates || !t.isHostTeam)
        );
        const allAnswered =
          eligibleConnected.length > 0 &&
          eligibleConnected.every((t) => room.answersByRound[currentQ.id][t.id] !== undefined);

        if (allAnswered) {
          evaluateAndRevealRound(room);
        } else {
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'player:submit_tiebreaker') {
        if (room.phase !== 'tiebreaker' || room.tiebreakerRevealed) return;
        const myTeam = room.teams.find((t) => t.claimedByClientId === meta.clientId);
        if (!myTeam || !room.tiebreakerTargetIds.includes(myTeam.id)) return;

        const num = Number(msg.value);
        if (Number.isNaN(num)) return;

        room.tiebreakerGuesses[myTeam.id] = num;
        broadcastRoom(room);
        return;
      }

      // HOST-ONLY COMMANDS (Strictly restricted to Equipe 6 / hostSecret)
      if (!meta.isHost) {
        safeSendError(
          ws,
          'Apenas o Mestre da Sala (Equipe 6 · Brena e Wanderleia) pode controlar a partida.'
        );
        return;
      }

      if (type === 'host:update_settings') {
        if (room.phase !== 'lobby') return;
        const s = msg.settings as Partial<RoomSettings> | undefined;
        if (s) {
          if (s.questionCount === 8 || s.questionCount === 16) {
            room.settings.questionCount = s.questionCount;
          }
          if (s.roundSeconds === 20 || s.roundSeconds === 30 || s.roundSeconds === 45) {
            room.settings.roundSeconds = s.roundSeconds;
          }
          if (s.scoringMode === 'kahoot' || s.scoringMode === 'fixed10') {
            room.settings.scoringMode = s.scoringMode;
          }
          if (typeof s.hostParticipates === 'boolean') {
            room.settings.hostParticipates = s.hostParticipates;
          }
        }
        broadcastRoom(room);
        return;
      }

      if (type === 'host:rename_team') {
        if (room.phase !== 'lobby') return;
        const teamId = String(msg.teamId ?? '');
        const nextName = String(msg.name ?? '').trim().slice(0, 40);
        const target = room.teams.find((t) => t.id === teamId);
        if (target && nextName) {
          target.name = nextName;
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'host:free_team') {
        const teamId = String(msg.teamId ?? '');
        const target = room.teams.find((t) => t.id === teamId);
        if (target && !target.isHostTeam) {
          target.claimedByClientId = null;
          target.connected = false;
          broadcastRoom(room);
        }
        return;
      }

      if (type === 'host:start_game') {
        if (room.phase !== 'lobby') return;
        room.answersByRound = {};
        room.tiebreakerQuestionIdx = 0;
        room.tiebreakerGuesses = {};
        room.tiebreakerRevealed = false;
        room.tiebreakerWinners = [];
        room.teams.forEach((t) => {
          t.score = 0;
          t.correctCount = 0;
          t.answeredCount = 0;
          t.tiebreakerBonus = 0;
          t.lastRoundDelta = 0;
          t.lastRoundCorrect = null;
        });
        startQuestionRound(room, 0);
        return;
      }

      if (type === 'host:reveal_round') {
        evaluateAndRevealRound(room);
        return;
      }

      if (type === 'host:next_round') {
        if (room.phase !== 'reveal') return;
        startQuestionRound(room, room.roundIndex + 1);
        return;
      }

      if (type === 'host:start_tiebreaker') {
        const targetIds = Array.isArray(msg.targetTeamIds)
          ? msg.targetTeamIds.map((id) => String(id))
          : [];
        if (targetIds.length < 2) return;
        room.tiebreakerTargetIds = targetIds;
        room.tiebreakerGuesses = {};
        room.tiebreakerRevealed = false;
        room.tiebreakerWinners = [];
        room.phase = 'tiebreaker';
        broadcastRoom(room);
        return;
      }

      if (type === 'host:submit_tiebreaker_for_team') {
        if (room.phase !== 'tiebreaker' || room.tiebreakerRevealed) return;
        const teamId = String(msg.teamId ?? '');
        const num = Number(msg.value);
        if (!room.tiebreakerTargetIds.includes(teamId) || Number.isNaN(num)) return;
        room.tiebreakerGuesses[teamId] = num;
        broadcastRoom(room);
        return;
      }

      if (type === 'host:reveal_tiebreaker') {
        if (room.phase !== 'tiebreaker' || room.tiebreakerRevealed) return;
        const currentTb =
          TIEBREAKER_QUESTIONS[room.tiebreakerQuestionIdx % TIEBREAKER_QUESTIONS.length];
        let minDiff = Infinity;
        const diffs: Record<string, number> = {};

        room.tiebreakerTargetIds.forEach((id) => {
          const val = room.tiebreakerGuesses[id];
          if (val === undefined) return;
          const diff = Math.abs(val - currentTb.correctValue);
          diffs[id] = diff;
          if (diff < minDiff) {
            minDiff = diff;
          }
        });

        const winners = room.tiebreakerTargetIds.filter(
          (id) => diffs[id] !== undefined && Math.abs(diffs[id] - minDiff) < 1e-9
        );

        winners.forEach((winnerId) => {
          const team = room.teams.find((t) => t.id === winnerId);
          if (team) {
            team.score += 1;
            team.tiebreakerBonus += 1;
          }
        });

        room.tiebreakerWinners = winners;
        room.tiebreakerRevealed = true;
        broadcastRoom(room);
        return;
      }

      if (type === 'host:finish_tiebreaker') {
        room.tiebreakerQuestionIdx = (room.tiebreakerQuestionIdx + 1) % TIEBREAKER_QUESTIONS.length;
        room.phase = 'finished';
        broadcastRoom(room);
        return;
      }

      if (type === 'host:reset_room') {
        clearRoomTimer(room);
        room.phase = 'lobby';
        room.roundIndex = 0;
        room.answersByRound = {};
        room.tiebreakerTargetIds = [];
        room.tiebreakerGuesses = {};
        room.tiebreakerRevealed = false;
        room.tiebreakerWinners = [];
        room.teams.forEach((t) => {
          t.score = 0;
          t.correctCount = 0;
          t.answeredCount = 0;
          t.tiebreakerBonus = 0;
          t.lastRoundDelta = 0;
          t.lastRoundCorrect = null;
        });
        broadcastRoom(room);
      }
    });

    ws.on('close', () => {
      const meta = socketMetaMap.get(ws);
      if (!meta || !meta.roomCode) return;
      roomSockets.get(meta.roomCode)?.delete(ws);

      const room = rooms.get(meta.roomCode);
      if (!room) return;

      // Mark disconnected only if no other open socket uses the same clientId in this room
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

  // Mount Vite dev middleware OR production static files
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(import.meta.dirname, 'dist');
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
