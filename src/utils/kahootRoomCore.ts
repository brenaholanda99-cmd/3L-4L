import {
  TIEBREAKER_QUESTIONS,
  TRUE_FALSE_QUESTIONS,
} from '../data/logisticsData.ts';

export type RoomPhase = 'lobby' | 'question' | 'reveal' | 'tiebreaker' | 'finished';
export type ScoringMode = 'kahoot' | 'fixed10';

export interface TeamSlot {
  id: string;
  order: number;
  name: string;
  isHostTeam: boolean;
  claimedByClientId: string | null;
  connected: boolean;
  lastSeenMs: number;
  score: number;
  correctCount: number;
  answeredCount: number;
  tiebreakerBonus: number;
  lastRoundDelta: number;
  lastRoundCorrect: boolean | null;
}

export interface RoomSettings {
  questionCount: 8 | 16;
  roundSeconds: 20 | 30 | 45;
  scoringMode: ScoringMode;
  hostParticipates: boolean;
}

export interface RoomAnswerRecord {
  choice: boolean;
  answeredAtMs: number;
}

export interface RoomRecord {
  code: string;
  hostSecret: string;
  createdAt: number;
  phase: RoomPhase;
  settings: RoomSettings;
  teams: TeamSlot[];
  roundIndex: number;
  roundStartedAtMs: number;
  roundDeadlineMs: number;
  roundTimer: ReturnType<typeof setTimeout> | null;
  answersByRound: Record<string, Record<string, RoomAnswerRecord>>;
  tiebreakerTargetIds: string[];
  tiebreakerQuestionIdx: number;
  tiebreakerGuesses: Record<string, number>;
  tiebreakerRevealed: boolean;
  tiebreakerWinners: string[];
}

export interface PublicTeamView {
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

export interface ClientViewerMeta {
  clientId: string;
  isHost: boolean;
}

export interface RoomStatePayload {
  type: 'room:state';
  serverTimeMs: number;
  roomCode: string;
  isHost: boolean;
  myTeamId: string | null;
  phase: RoomPhase;
  settings: RoomSettings;
  roundIndex: number;
  totalRounds: number;
  roundStartedAtMs: number;
  roundDeadlineMs: number;
  answeredEligibleCount: number;
  eligibleTeamCount: number;
  teamsInOrder: PublicTeamView[];
  leaderboard: PublicTeamView[];
  tiedGroups: Array<{
    rank: number;
    score: number;
    teamIds: string[];
    teamNames: string[];
  }>;
  currentQuestion: {
    id: string;
    axis: string;
    focusLayer: string;
    statement: string;
    isTrue?: boolean;
    explanation?: string;
    sourceLabel?: string;
  } | null;
  tiebreaker: {
    questionIndex: number;
    totalTiebreakers: number;
    prompt: string;
    unit: string;
    step: number;
    targetTeamIds: string[];
    revealed: boolean;
    winners: string[];
    submittedTeamIds: string[];
    guesses: Record<string, number>;
    correctValue?: number;
    explanation?: string;
    sourceLabel?: string;
  } | null;
}

export const DEFAULT_TEAMS: Array<{
  id: string;
  order: number;
  name: string;
  isHostTeam: boolean;
}> = [
  { id: 't1', order: 1, name: 'Erisvando e Vanessa', isHostTeam: false },
  { id: 't2', order: 2, name: 'Vitória e Isabelly', isHostTeam: false },
  { id: 't3', order: 3, name: 'Fafá e João Carlos', isHostTeam: false },
  { id: 't4', order: 4, name: 'Cecília e Nemésio', isHostTeam: false },
  { id: 't5', order: 5, name: 'Jairo e Shailla', isHostTeam: false },
  { id: 't6', order: 6, name: 'Brena e Wanderleia', isHostTeam: true },
  { id: 't7', order: 7, name: 'Bruna e Layane', isHostTeam: false },
  { id: 't8', order: 8, name: 'Sinara e Leandro', isHostTeam: false },
];

export function createInitialTeams(): TeamSlot[] {
  return DEFAULT_TEAMS.map((t) => ({
    id: t.id,
    order: t.order,
    name: t.name,
    isHostTeam: t.isHostTeam,
    claimedByClientId: null,
    connected: false,
    lastSeenMs: 0,
    score: 0,
    correctCount: 0,
    answeredCount: 0,
    tiebreakerBonus: 0,
    lastRoundDelta: 0,
    lastRoundCorrect: null,
  }));
}

export function createRoomRecord(
  code: string,
  hostSecret: string,
  hostClientId: string
): RoomRecord {
  const teams = createInitialTeams();
  const hostTeam = teams.find((t) => t.isHostTeam);
  if (hostTeam) {
    hostTeam.claimedByClientId = hostClientId;
    hostTeam.connected = true;
    hostTeam.lastSeenMs = Date.now();
  }

  return {
    code,
    hostSecret,
    createdAt: Date.now(),
    phase: 'lobby',
    settings: {
      questionCount: 16,
      roundSeconds: 30,
      scoringMode: 'kahoot',
      hostParticipates: true,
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
}

export function getActiveQuestions(room: RoomRecord) {
  return TRUE_FALSE_QUESTIONS.slice(0, room.settings.questionCount);
}

export function computeSortedLeaderboard(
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

export function computeTiedGroups(leaderboard: PublicTeamView[]) {
  const byScore = new Map<number, PublicTeamView[]>();
  leaderboard.forEach((team) => {
    const existing = byScore.get(team.score) ?? [];
    existing.push(team);
    byScore.set(team.score, existing);
  });

  const groups: Array<{
    rank: number;
    score: number;
    teamIds: string[];
    teamNames: string[];
  }> = [];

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

export function buildClientPayload(
  room: RoomRecord,
  meta: ClientViewerMeta
): RoomStatePayload {
  const activeQs = getActiveQuestions(room);
  const currentQ = activeQs[room.roundIndex];
  const revealChoices = room.phase === 'reveal' || room.phase === 'finished';
  const leaderboard = computeSortedLeaderboard(room, meta.clientId, revealChoices);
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
    tiedGroups:
      room.phase === 'finished' || room.phase === 'tiebreaker'
        ? computeTiedGroups(leaderboard)
        : [],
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

export function clearRoomTimer(room: RoomRecord) {
  if (room.roundTimer) {
    clearTimeout(room.roundTimer);
    room.roundTimer = null;
  }
}

export function evaluateAndRevealRound(
  room: RoomRecord,
  onBroadcast: (room: RoomRecord) => void
) {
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
  onBroadcast(room);
}

export function startQuestionRound(
  room: RoomRecord,
  index: number,
  onBroadcast: (room: RoomRecord) => void
) {
  clearRoomTimer(room);
  const activeQs = getActiveQuestions(room);
  if (index >= activeQs.length) {
    room.phase = 'finished';
    onBroadcast(room);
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
    evaluateAndRevealRound(room, onBroadcast);
  }, room.settings.roundSeconds * 1000 + 250);

  onBroadcast(room);
}

export function processRoomAction(
  room: RoomRecord,
  meta: ClientViewerMeta,
  msg: Record<string, unknown>,
  onBroadcast: (room: RoomRecord) => void
): { ok: true } | { ok: false; error: string } {
  const type = String(msg.type ?? '');

  // Keep player's existing team marked online/fresh
  room.teams.forEach((t) => {
    if (t.claimedByClientId === meta.clientId) {
      t.connected = true;
      t.lastSeenMs = Date.now();
    }
  });

  if (type === 'player:select_team') {
    const teamId = String(msg.teamId ?? '');
    const targetTeam = room.teams.find((t) => t.id === teamId);
    if (!targetTeam) {
      return { ok: false, error: 'Equipe inválida.' };
    }

    if (targetTeam.isHostTeam && !meta.isHost) {
      return {
        ok: false,
        error: 'A Equipe 6 (Brena e Wanderleia) é reservada ao Mestre da Sala.',
      };
    }

    if (
      targetTeam.claimedByClientId &&
      targetTeam.claimedByClientId !== meta.clientId &&
      targetTeam.connected
    ) {
      return {
        ok: false,
        error: `${targetTeam.name} já está conectada em outro dispositivo.`,
      };
    }

    room.teams.forEach((t) => {
      if (t.claimedByClientId === meta.clientId && t.id !== teamId && !t.isHostTeam) {
        t.claimedByClientId = null;
        t.connected = false;
        t.lastSeenMs = 0;
      }
    });

    targetTeam.claimedByClientId = meta.clientId;
    targetTeam.connected = true;
    targetTeam.lastSeenMs = Date.now();
    onBroadcast(room);
    return { ok: true };
  }

  if (type === 'player:leave_team') {
    room.teams.forEach((t) => {
      if (t.claimedByClientId === meta.clientId && !t.isHostTeam) {
        t.claimedByClientId = null;
        t.connected = false;
        t.lastSeenMs = 0;
      }
    });
    onBroadcast(room);
    return { ok: true };
  }

  if (type === 'player:submit_answer') {
    if (room.phase !== 'question') return { ok: true };
    const activeQs = getActiveQuestions(room);
    const currentQ = activeQs[room.roundIndex];
    if (!currentQ) return { ok: true };

    const myTeam = room.teams.find((t) => t.claimedByClientId === meta.clientId);
    if (!myTeam) {
      return { ok: false, error: 'Selecione sua equipe antes de responder.' };
    }

    if (myTeam.isHostTeam && !room.settings.hostParticipates) {
      return {
        ok: false,
        error: 'O Mestre da Sala está configurado apenas para apresentar.',
      };
    }

    if (typeof msg.choice !== 'boolean') return { ok: true };

    if (!room.answersByRound[currentQ.id]) {
      room.answersByRound[currentQ.id] = {};
    }

    if (room.answersByRound[currentQ.id][myTeam.id] !== undefined) {
      return { ok: true };
    }

    room.answersByRound[currentQ.id][myTeam.id] = {
      choice: msg.choice,
      answeredAtMs: Date.now(),
    };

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
      evaluateAndRevealRound(room, onBroadcast);
    } else {
      onBroadcast(room);
    }
    return { ok: true };
  }

  if (type === 'player:submit_tiebreaker') {
    if (room.phase !== 'tiebreaker' || room.tiebreakerRevealed) return { ok: true };
    const myTeam = room.teams.find((t) => t.claimedByClientId === meta.clientId);
    if (!myTeam || !room.tiebreakerTargetIds.includes(myTeam.id)) return { ok: true };

    const num = Number(msg.value);
    if (Number.isNaN(num)) return { ok: true };

    room.tiebreakerGuesses[myTeam.id] = num;
    onBroadcast(room);
    return { ok: true };
  }

  // HOST-ONLY COMMANDS
  if (!meta.isHost) {
    return {
      ok: false,
      error: 'Apenas o Mestre da Sala (Equipe 6 · Brena e Wanderleia) pode controlar a partida.',
    };
  }

  if (type === 'host:update_settings') {
    if (room.phase !== 'lobby') return { ok: true };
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
    onBroadcast(room);
    return { ok: true };
  }

  if (type === 'host:rename_team') {
    if (room.phase !== 'lobby') return { ok: true };
    const teamId = String(msg.teamId ?? '');
    const nextName = String(msg.name ?? '').trim().slice(0, 40);
    const target = room.teams.find((t) => t.id === teamId);
    if (target && nextName) {
      target.name = nextName;
      onBroadcast(room);
    }
    return { ok: true };
  }

  if (type === 'host:free_team') {
    const teamId = String(msg.teamId ?? '');
    const target = room.teams.find((t) => t.id === teamId);
    if (target && !target.isHostTeam) {
      target.claimedByClientId = null;
      target.connected = false;
      target.lastSeenMs = 0;
      onBroadcast(room);
    }
    return { ok: true };
  }

  if (type === 'host:start_game') {
    if (room.phase !== 'lobby') return { ok: true };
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
    startQuestionRound(room, 0, onBroadcast);
    return { ok: true };
  }

  if (type === 'host:reveal_round') {
    if (room.phase !== 'question') return { ok: true };
    const activeQs = getActiveQuestions(room);
    const currentQ = activeQs[room.roundIndex];
    const votes = currentQ ? room.answersByRound[currentQ.id] ?? {} : {};
    const eligibleConnected = room.teams.filter(
      (t) =>
        t.claimedByClientId &&
        t.connected &&
        (room.settings.hostParticipates || !t.isHostTeam)
    );
    const allAnswered =
      eligibleConnected.length > 0 &&
      eligibleConnected.every((t) => votes[t.id] !== undefined);
    const timeExpired = Date.now() >= room.roundDeadlineMs;

    if (!allAnswered && !timeExpired) {
      return {
        ok: false,
        error:
          'O gabarito só é exibido quando todos terminarem de responder ou quando o tempo acabar.',
      };
    }

    evaluateAndRevealRound(room, onBroadcast);
    return { ok: true };
  }

  if (type === 'host:next_round') {
    if (room.phase !== 'reveal') return { ok: true };
    startQuestionRound(room, room.roundIndex + 1, onBroadcast);
    return { ok: true };
  }

  if (type === 'host:start_tiebreaker') {
    const targetIds = Array.isArray(msg.targetTeamIds)
      ? msg.targetTeamIds.map((id) => String(id))
      : [];
    if (targetIds.length < 2) return { ok: true };
    room.tiebreakerTargetIds = targetIds;
    room.tiebreakerGuesses = {};
    room.tiebreakerRevealed = false;
    room.tiebreakerWinners = [];
    room.phase = 'tiebreaker';
    onBroadcast(room);
    return { ok: true };
  }

  if (type === 'host:submit_tiebreaker_for_team') {
    if (room.phase !== 'tiebreaker' || room.tiebreakerRevealed) return { ok: true };
    const teamId = String(msg.teamId ?? '');
    const num = Number(msg.value);
    if (!room.tiebreakerTargetIds.includes(teamId) || Number.isNaN(num)) return { ok: true };
    room.tiebreakerGuesses[teamId] = num;
    onBroadcast(room);
    return { ok: true };
  }

  if (type === 'host:reveal_tiebreaker') {
    if (room.phase !== 'tiebreaker' || room.tiebreakerRevealed) return { ok: true };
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
    onBroadcast(room);
    return { ok: true };
  }

  if (type === 'host:finish_tiebreaker') {
    room.tiebreakerQuestionIdx = (room.tiebreakerQuestionIdx + 1) % TIEBREAKER_QUESTIONS.length;
    room.phase = 'finished';
    onBroadcast(room);
    return { ok: true };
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
    onBroadcast(room);
    return { ok: true };
  }

  return { ok: false, error: 'Ação desconhecida.' };
}
