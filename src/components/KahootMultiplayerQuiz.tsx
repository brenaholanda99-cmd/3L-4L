import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  LogOut,
  Maximize2,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Scale,
  Settings2,
  Users,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { QUIZ_AXES } from '../data/logisticsData';

type RoomPhase = 'lobby' | 'question' | 'reveal' | 'tiebreaker' | 'finished';
type ScoringMode = 'kahoot' | 'fixed10';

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

interface RoomSettings {
  questionCount: 8 | 16;
  roundSeconds: 20 | 30 | 45;
  scoringMode: ScoringMode;
  hostParticipates: boolean;
}

interface TiedGroup {
  rank: number;
  score: number;
  teamIds: string[];
  teamNames: string[];
}

interface RoomStatePayload {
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
  tiedGroups: TiedGroup[];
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

function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'ssr-client';
  const key = 'logistica_kahoot_client_id';
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

function getRoomJoinUrl(roomCode: string): string {
  if (typeof window === 'undefined' || !window.location.protocol.startsWith('http')) {
    return `https://ais-pre-ry4h4c2nzcdruz6rmm6set-52358408411.us-east5.run.app/?sala=${roomCode}#quiz`;
  }
  return `${window.location.origin}${window.location.pathname}?sala=${roomCode}#quiz`;
}

function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function KahootMultiplayerQuiz() {
  const isOfflineFile =
    typeof window !== 'undefined' && !window.location.protocol.startsWith('http');

  const [clientId] = useState<string>(() => getOrCreateClientId());
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [wsConnected, setWsConnected] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tiebreakerInput, setTiebreakerInput] = useState('');
  const [hostTiebreakerInputs, setHostTiebreakerInputs] = useState<Record<string, string>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeRoomRef = useRef<{ code: string; hostSecret: string } | null>(null);
  const clockOffsetRef = useRef<number>(0);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const connectToRoomSocket = useCallback(
    (roomCode: string, hostSecret = '') => {
      if (isOfflineFile) return;

      activeRoomRef.current = { code: roomCode, hostSecret };
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }

      const ws = new WebSocket(getWebSocketUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setIsJoining(false);
        setErrorMsg('');
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode,
            clientId,
            hostSecret,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as
            | RoomStatePayload
            | { type: 'room:error'; message: string };

          if (data.type === 'room:error') {
            setErrorMsg(data.message);
            setIsJoining(false);
            return;
          }

          if (data.type === 'room:state') {
            clockOffsetRef.current = data.serverTimeMs - Date.now();
            setRoomState(data);
            setErrorMsg('');
            setIsJoining(false);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (activeRoomRef.current) {
          const target = activeRoomRef.current;
          reconnectTimerRef.current = window.setTimeout(() => {
            if (activeRoomRef.current?.code === target.code) {
              connectToRoomSocket(target.code, target.hostSecret);
            }
          }, 1800);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    },
    [clientId, isOfflineFile]
  );

  // Auto-join from QR Code ?sala=XXXXXX on mount
  useEffect(() => {
    if (isOfflineFile) return;
    const params = new URLSearchParams(window.location.search);
    const codeFromUrl = params.get('sala')?.trim();
    if (codeFromUrl && /^\d{6}$/.test(codeFromUrl)) {
      setJoinCodeInput(codeFromUrl);
      const savedHostSecret = window.localStorage.getItem(`kahoot_host_${codeFromUrl}`) ?? '';
      setIsJoining(true);
      connectToRoomSocket(codeFromUrl, savedHostSecret);
      const quizEl = document.getElementById('quiz');
      if (quizEl) {
        quizEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    return () => {
      activeRoomRef.current = null;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connectToRoomSocket, isOfflineFile]);

  // Generate QR Code whenever roomState.roomCode changes
  const joinUrl = useMemo(
    () => (roomState?.roomCode ? getRoomJoinUrl(roomState.roomCode) : ''),
    [roomState?.roomCode]
  );

  useEffect(() => {
    if (!joinUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [joinUrl]);

  // Live synced round countdown
  useEffect(() => {
    if (!roomState || roomState.phase !== 'question') {
      setSecondsLeft(0);
      return;
    }

    const updateTick = () => {
      const serverNow = Date.now() + clockOffsetRef.current;
      const remaining = Math.max(0, Math.ceil((roomState.roundDeadlineMs - serverNow) / 1000));
      setSecondsLeft(remaining);
    };

    updateTick();
    const timer = window.setInterval(updateTick, 250);
    return () => window.clearInterval(timer);
  }, [roomState]);

  const handleCreateRoom = async () => {
    if (isOfflineFile) return;
    setIsCreating(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId }),
      });
      if (!res.ok) {
        throw new Error('Não foi possível criar a sala no servidor.');
      }
      const data = (await res.json()) as {
        roomCode: string;
        hostSecret: string;
        state: RoomStatePayload;
      };

      window.localStorage.setItem(`kahoot_host_${data.roomCode}`, data.hostSecret);
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('sala', data.roomCode);
      nextUrl.hash = 'quiz';
      window.history.replaceState({}, '', nextUrl.toString());

      setRoomState(data.state);
      connectToRoomSocket(data.roomCode, data.hostSecret);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao conectar com o servidor multiplayer.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCodeInput.replace(/\D/g, '').slice(0, 6);
    if (code.length !== 6) {
      setErrorMsg('Digite o código de 6 dígitos da sala.');
      return;
    }

    setIsJoining(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/rooms/${code}`);
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(errData.error ?? 'Sala não encontrada.');
        setIsJoining(false);
        return;
      }

      const savedHostSecret = window.localStorage.getItem(`kahoot_host_${code}`) ?? '';
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('sala', code);
      nextUrl.hash = 'quiz';
      window.history.replaceState({}, '', nextUrl.toString());

      connectToRoomSocket(code, savedHostSecret);
    } catch {
      setErrorMsg('Não foi possível conectar ao servidor da sala.');
      setIsJoining(false);
    }
  };

  const handleLeaveRoom = () => {
    activeRoomRef.current = null;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete('sala');
    window.history.replaceState({}, '', nextUrl.toString());
    setRoomState(null);
    setWsConnected(false);
    setErrorMsg('');
  };

  const handleCopyRoomLink = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  if (isOfflineFile) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Modo Sala ao Vivo requer conexão com o servidor
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Você está abrindo o arquivo HTML localmente no computador. Para hospedar uma sala via
              QR Code estilo Kahoot em tempo real, abra o aplicativo pela URL online ou use a aba{' '}
              <strong className="font-semibold text-slate-900">Modo Local (1 Tela)</strong> acima.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ENTRY SCREEN (Create Host Room as Equipe 6 OR Join Room via Code)
  if (!roomState) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Host Panel: Equipe 6 (Brena e Wanderleia) */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-sky-700">
              <Crown className="h-4 w-4" aria-hidden="true" />
              <span>Mestre da Sala · Equipe 06 (Brena e Wanderleia)</span>
            </div>
            <h3 className="mt-2 text-2xl font-semibold text-slate-900">
              Hospedar sala multiplayer via QR Code
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              Crie uma sala ao vivo no estilo Kahoot. As demais equipes escaneiam o QR Code pelo
              celular, escolhem sua dupla em tempo real e aguardam o comando do{' '}
              <strong className="font-semibold text-slate-900">
                Mestre da Sala (Equipe 6 · Brena e Wanderleia)
              </strong>{' '}
              para iniciar e avançar cada rodada.
            </p>

            <ul className="mt-5 space-y-2 text-xs text-slate-600 sm:text-sm">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>Apenas o Mestre da Sala (Equipe 6) pode iniciar a partida e revelar gabaritos</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>Escolha de equipe sincronizada em tempo real entre todos os celulares</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>Placar ao vivo ordenado automaticamente com o maior pontuador no topo</span>
              </li>
            </ul>
          </div>

          <div className="mt-7 border-t border-slate-100 pt-5">
            <button
              type="button"
              disabled={isCreating}
              onClick={handleCreateRoom}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>
                {isCreating ? 'Abrindo sala ao vivo...' : 'Hospedar Sala (Equipe 6 · Mestre)'}
              </span>
            </button>
          </div>
        </div>

        {/* Join Room by PIN */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-slate-600">
              <Users className="h-4 w-4 text-sky-700" aria-hidden="true" />
              <span>Participante · Entrar com Código</span>
            </div>
            <h3 className="mt-2 text-xl font-semibold text-slate-900">Entrar em uma sala aberta</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Escaneie o QR Code projetado pela Equipe 6 ou digite abaixo o PIN de 6 dígitos para
              escolher sua equipe e responder em tempo real.
            </p>

            <form onSubmit={handleJoinByCode} className="mt-6 space-y-3">
              <div>
                <label htmlFor="room-pin-input" className="text-xs font-semibold text-slate-700">
                  PIN da sala (6 dígitos)
                </label>
                <input
                  id="room-pin-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Ex.: 482910"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-lg font-semibold tracking-[0.2em] text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isJoining || joinCodeInput.length !== 6}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0"
              >
                <span>{isJoining ? 'Conectando...' : 'Entrar na sala'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const myTeam = roomState.teamsInOrder.find((t) => t.id === roomState.myTeamId) ?? null;
  const currentAxisInfo = QUIZ_AXES.find((a) => a.id === roomState.currentQuestion?.axis);
  const myCanAnswer =
    Boolean(myTeam) && (!myTeam?.isHostTeam || roomState.settings.hostParticipates);

  // Reusable Live Leaderboard Component (Always sorted with highest score at the top!)
  const renderLiveLeaderboard = (title = 'Placar em tempo real') => (
    <aside className="rounded-2xl border border-slate-200 bg-white p-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-sky-700" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          Maior pontuação no topo
        </span>
      </div>

      <ol className="mt-4 space-y-2">
        {roomState.leaderboard.map((team) => {
          const isLeader = team.rank === 1 && team.score > 0;
          return (
            <li
              key={team.id}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-all duration-200 ${
                team.claimedByMe
                  ? 'border-sky-400 bg-sky-50/70'
                  : isLeader
                    ? 'border-emerald-300 bg-emerald-50/50'
                    : 'border-slate-100 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`font-mono text-xs font-bold tabular-nums w-6 shrink-0 ${
                    isLeader ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {team.rank}º
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">{team.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {team.isHostTeam ? 'Equipe 6 · Mestre' : `Equipe ${team.order}`}
                    {team.claimedByMe ? ' · Você' : ''}
                    {team.connected ? ' · Online' : team.claimed ? ' · Offline' : ''}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right font-mono tabular-nums">
                <p className="text-sm font-bold text-slate-900">
                  {team.score} <span className="text-[11px] font-normal text-slate-500">pts</span>
                </p>
                {roomState.phase === 'reveal' && team.lastRoundDelta > 0 && (
                  <p className="text-[11px] font-semibold text-emerald-700">
                    +{team.lastRoundDelta}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </aside>
  );

  return (
    <div className="space-y-6">
      {/* Persistent Room Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            {wsConnected ? (
              <Wifi className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-600" aria-hidden="true" />
            )}
            <span>{wsConnected ? 'Conectado em tempo real' : 'Reconectando...'}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            Sala {roomState.roomCode}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-sky-700">
            {roomState.isHost
              ? 'Você é o Mestre da Sala (Equipe 6 · Brena e Wanderleia)'
              : myTeam
                ? `Sua equipe: ${myTeam.name}`
                : 'Escolha sua equipe abaixo'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {roomState.isHost && roomState.phase !== 'lobby' && (
            <button
              type="button"
              onClick={() => sendWs({ type: 'host:reset_room' })}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Voltar ao lobby</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sair da sala</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="font-semibold hover:underline"
          >
            Fechar
          </button>
        </div>
      )}

      {/* PHASE 1: LOBBY (QR Code + Real-time 8-team picker + Host-only Start) */}
      {roomState.phase === 'lobby' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: 8 Teams Real-Time Selection (7 cols) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Escolha de equipes em tempo real
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {roomState.isHost
                    ? 'Acompanhe as equipes conectando pelo QR Code. Você (Equipe 6) inicia a partida quando estiver tudo pronto.'
                    : 'Toque na sua dupla para reservar o lugar antes de o Mestre da Sala iniciar.'}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                {roomState.teamsInOrder.filter((t) => t.connected).length}/8 conectadas
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {roomState.teamsInOrder.map((team) => {
                const isTakenByOther = team.claimed && !team.claimedByMe && team.connected;
                const canSelect =
                  !roomState.isHost && !team.isHostTeam && (!isTakenByOther || team.claimedByMe);

                return (
                  <div
                    key={team.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors ${
                      team.claimedByMe
                        ? 'border-sky-500 bg-sky-50/70'
                        : team.isHostTeam
                          ? 'border-sky-300 bg-sky-50/30'
                          : team.connected
                            ? 'border-emerald-300 bg-emerald-50/40'
                            : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                          Equipe {String(team.order).padStart(2, '0')}
                          {team.isHostTeam ? ' · Mestre da Sala' : ''}
                          {team.claimedByMe ? ' · Sua equipe' : ''}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                          {team.name}
                        </p>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${
                          team.connected
                            ? 'text-emerald-700'
                            : team.isHostTeam
                              ? 'text-sky-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {team.connected ? (
                          <>
                            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Online</span>
                          </>
                        ) : team.isHostTeam ? (
                          <>
                            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Mestre</span>
                          </>
                        ) : (
                          <span>Disponível</span>
                        )}
                      </span>
                    </div>

                    {/* Player selection button OR Host kick/release button */}
                    {!roomState.isHost && !team.isHostTeam && (
                      <button
                        type="button"
                        disabled={!canSelect}
                        onClick={() =>
                          sendWs({
                            type: team.claimedByMe ? 'player:leave_team' : 'player:select_team',
                            teamId: team.id,
                          })
                        }
                        className={`min-h-[38px] w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          team.claimedByMe
                            ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                            : isTakenByOther
                              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                              : 'border-slate-300 bg-white text-slate-800 hover:border-sky-500 hover:bg-sky-50/40'
                        }`}
                      >
                        {team.claimedByMe
                          ? 'Selecionada (trocar)'
                          : isTakenByOther
                            ? 'Ocupada em outro celular'
                            : 'Entrar nesta equipe'}
                      </button>
                    )}

                    {roomState.isHost && !team.isHostTeam && team.claimed && (
                      <button
                        type="button"
                        onClick={() => sendWs({ type: 'host:free_team', teamId: team.id })}
                        className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Liberar vaga da equipe
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: QR Code Hosting + Host Controls (5 cols) */}
          <div className="space-y-6 lg:col-span-5">
            {/* QR Code Host Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-medium text-sky-700">Hospedagem via QR Code</span>
                  <h4 className="mt-0.5 font-mono text-2xl font-bold tracking-wider text-slate-900 tabular-nums">
                    PIN {roomState.roomCode}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setQrZoomOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ampliar</span>
                </button>
              </div>

              <div className="mt-5 flex flex-col items-center">
                <div className="flex h-48 w-48 items-center justify-center rounded-xl border border-slate-200 bg-white p-3">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR Code para entrar na sala ${roomState.roomCode}`}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <QrCode className="h-10 w-10 text-slate-400" aria-hidden="true" />
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleCopyRoomLink}
                  className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Link da sala copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copiar link da sala</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Host-Only Match Settings & Start Button */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              {roomState.isHost ? (
                <>
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Settings2 className="h-4 w-4 text-sky-700" aria-hidden="true" />
                    <h4 className="text-sm font-semibold text-slate-900">
                      Controles do Mestre (Equipe 6 · Brena e Wanderleia)
                    </h4>
                  </div>

                  <div className="mt-4 space-y-4 text-xs">
                    <div>
                      <span className="font-semibold text-slate-700">Afirmações</span>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        {([8, 16] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() =>
                              sendWs({
                                type: 'host:update_settings',
                                settings: { questionCount: cnt },
                              })
                            }
                            className={`min-h-[38px] rounded-lg border font-semibold tabular-nums ${
                              roomState.settings.questionCount === cnt
                                ? 'border-sky-600 bg-sky-50 text-sky-900'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            {cnt} afirmações
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="font-semibold text-slate-700">Tempo por rodada</span>
                      <div className="mt-1.5 grid grid-cols-3 gap-2">
                        {([20, 30, 45] as const).map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              sendWs({
                                type: 'host:update_settings',
                                settings: { roundSeconds: sec },
                              })
                            }
                            className={`min-h-[38px] rounded-lg border font-mono font-semibold tabular-nums ${
                              roomState.settings.roundSeconds === sec
                                ? 'border-sky-600 bg-sky-50 text-sky-900'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="font-semibold text-slate-700">Sistema de pontuação</span>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            sendWs({
                              type: 'host:update_settings',
                              settings: { scoringMode: 'kahoot' },
                            })
                          }
                          className={`min-h-[38px] rounded-lg border px-2 font-semibold ${
                            roomState.settings.scoringMode === 'kahoot'
                              ? 'border-sky-600 bg-sky-50 text-sky-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          Kahoot (100 + rapidez)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            sendWs({
                              type: 'host:update_settings',
                              settings: { scoringMode: 'fixed10' },
                            })
                          }
                          className={`min-h-[38px] rounded-lg border px-2 font-semibold ${
                            roomState.settings.scoringMode === 'fixed10'
                              ? 'border-sky-600 bg-sky-50 text-sky-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          Fixo (10 pts)
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        sendWs({
                          type: 'host:update_settings',
                          settings: { hostParticipates: !roomState.settings.hostParticipates },
                        })
                      }
                      className={`flex min-h-[40px] w-full items-center justify-between rounded-lg border px-3 py-2 font-semibold ${
                        roomState.settings.hostParticipates
                          ? 'border-sky-600 bg-sky-50 text-sky-900'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span>Equipe 6 também responde e pontua</span>
                      <span>{roomState.settings.hostParticipates ? 'Sim' : 'Não (só modera)'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'host:start_game' })}
                    className="mt-6 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>Iniciar Partida (Mestre da Sala)</span>
                  </button>
                </>
              ) : (
                <div className="text-center py-2">
                  <Crown className="mx-auto h-7 w-7 text-sky-700" aria-hidden="true" />
                  <h4 className="mt-2.5 text-sm font-semibold text-slate-900">
                    Aguardando o Mestre da Sala iniciar
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    Apenas a <strong className="font-semibold text-slate-900">Equipe 6 (Brena e Wanderleia)</strong>{' '}
                    pode iniciar a partida. Assim que ela começar, a primeira afirmação aparecerá
                    automaticamente aqui.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2 & 3: QUESTION & REVEAL */}
      {(roomState.phase === 'question' || roomState.phase === 'reveal') &&
        roomState.currentQuestion && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Main Question / Answer Stage (7 cols) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    Rodada {String(roomState.roundIndex + 1).padStart(2, '0')} de{' '}
                    {String(roomState.totalRounds).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{currentAxisInfo?.title}</span>
                  <span aria-hidden="true">·</span>
                  <span>{roomState.currentQuestion.focusLayer}</span>
                </div>

                {roomState.phase === 'question' && (
                  <div
                    className={`flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums ${
                      secondsLeft <= 7 ? 'text-red-600' : 'text-sky-700'
                    }`}
                  >
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    <span>{secondsLeft}s</span>
                  </div>
                )}
              </div>

              {/* Countdown Bar */}
              {roomState.phase === 'question' && (
                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full transition-all duration-300 ${
                      secondsLeft <= 7 ? 'bg-red-600' : 'bg-sky-600'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((secondsLeft / roomState.settings.roundSeconds) * 100)
                      )}%`,
                    }}
                  />
                </div>
              )}

              <h3
                className="mt-6 text-lg font-semibold leading-snug text-slate-900 sm:text-xl"
                style={{ textWrap: 'balance' }}
              >
                &ldquo;{roomState.currentQuestion.statement}&rdquo;
              </h3>

              {/* Late Joiner Team Picker if someone scanned QR mid-game */}
              {!roomState.isHost && !myTeam && (
                <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <p className="text-xs font-semibold text-slate-900">
                    Escolha uma equipe disponível para responder agora:
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {roomState.teamsInOrder
                      .filter((t) => !t.isHostTeam && (!t.claimed || !t.connected))
                      .map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => sendWs({ type: 'player:select_team', teamId: t.id })}
                          className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-left text-xs font-semibold text-slate-800 hover:border-sky-500"
                        >
                          {t.name}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {/* Answer Buttons for Eligible Players */}
              {myCanAnswer && (
                <div className="mt-6">
                  {roomState.phase === 'question' ? (
                    myTeam?.hasAnsweredCurrent ? (
                      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-5 text-center">
                        <CheckCircle2
                          className="mx-auto h-7 w-7 text-sky-700"
                          aria-hidden="true"
                        />
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          Resposta registrada:{' '}
                          {myTeam.currentChoice ? 'Verdadeiro' : 'Falso'}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          Aguardando as demais equipes ou o Mestre da Sala revelar o gabarito...
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'player:submit_answer', choice: true })}
                          className="flex min-h-[76px] items-center justify-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 text-base font-bold text-emerald-900 transition-colors hover:bg-emerald-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                          <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                          <span>Verdadeiro</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => sendWs({ type: 'player:submit_answer', choice: false })}
                          className="flex min-h-[76px] items-center justify-center gap-3 rounded-xl border border-red-300 bg-red-50/70 p-4 text-base font-bold text-red-900 transition-colors hover:bg-red-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                        >
                          <XCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
                          <span>Falso</span>
                        </button>
                      </div>
                    )
                  ) : (
                    /* Player's Round Result Feedback */
                    <div
                      className={`rounded-xl border p-4 ${
                        myTeam?.lastRoundCorrect === true
                          ? 'border-emerald-300 bg-emerald-50/70'
                          : myTeam?.lastRoundCorrect === false
                            ? 'border-red-300 bg-red-50/60'
                            : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">
                        {myTeam?.lastRoundCorrect === true
                          ? `${myTeam.name} acertou! +${myTeam.lastRoundDelta} pontos`
                          : myTeam?.lastRoundCorrect === false
                            ? `${myTeam.name} errou nesta rodada (+0 pts)`
                            : `${myTeam?.name} não enviou resposta a tempo (+0 pts)`}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                        Posição atual: {myTeam?.rank}º lugar · {myTeam?.score} pts
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Reveal Answer Explanation */}
              {roomState.phase === 'reveal' && roomState.currentQuestion.isTrue !== undefined && (
                <div
                  className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center gap-2">
                    {roomState.currentQuestion.isTrue ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-700" aria-hidden="true" />
                    )}
                    <span className="text-sm font-semibold text-slate-900">
                      Gabarito: {roomState.currentQuestion.isTrue ? 'Verdadeiro' : 'Falso'}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">
                    {roomState.currentQuestion.explanation}
                  </p>
                  <p className="mt-2 text-xs font-medium text-slate-500">
                    Fonte: {roomState.currentQuestion.sourceLabel}
                  </p>
                </div>
              )}

              {/* Host Round Control Footer */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {roomState.answeredEligibleCount}/{roomState.eligibleTeamCount} equipes conectadas
                  responderam
                </span>

                {roomState.isHost ? (
                  roomState.phase === 'question' ? (
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'host:reveal_round' })}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <span>Revelar gabarito agora</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'host:next_round' })}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                    >
                      <span>
                        {roomState.roundIndex + 1 === roomState.totalRounds
                          ? 'Ver pódio final'
                          : 'Próxima afirmação'}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )
                ) : (
                  <span className="text-xs text-slate-500">
                    {roomState.phase === 'reveal'
                      ? 'Aguardando Equipe 6 avançar para a próxima rodada...'
                      : 'Responda antes do tempo acabar'}
                  </span>
                )}
              </div>
            </div>

            {/* Right: Real-Time Sorted Leaderboard (Highest score on top!) (5 cols) */}
            <div className="lg:col-span-5">
              {renderLiveLeaderboard('Placar ao vivo (maior pontuação no topo)')}
            </div>
          </div>
        )}

      {/* PHASE 4: TIEBREAKER */}
      {roomState.phase === 'tiebreaker' && roomState.tiebreaker && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4 text-xs">
              <Scale className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span className="font-semibold text-amber-800">
                Pergunta de Desempate · Aproximação Numérica
              </span>
            </div>

            <h3
              className="mt-5 text-lg font-semibold leading-snug text-slate-900 sm:text-xl"
              style={{ textWrap: 'balance' }}
            >
              {roomState.tiebreaker.prompt}
            </h3>

            {/* If this device is one of the tied teams, let them submit directly */}
            {myTeam &&
              roomState.tiebreaker.targetTeamIds.includes(myTeam.id) &&
              !roomState.tiebreaker.revealed && (
                <div className="mt-5 rounded-xl border border-sky-300 bg-sky-50/60 p-4">
                  <p className="text-xs font-semibold text-slate-900">
                    Palpite da sua equipe ({myTeam.name}):
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      step={roomState.tiebreaker.step}
                      value={tiebreakerInput}
                      onChange={(e) => setTiebreakerInput(e.target.value)}
                      placeholder="Digite o valor"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900"
                    />
                    <span className="font-mono text-xs text-slate-600">
                      {roomState.tiebreaker.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(tiebreakerInput.replace(',', '.'));
                        if (!Number.isNaN(val)) {
                          sendWs({ type: 'player:submit_tiebreaker', value: val });
                        }
                      }}
                      className="min-h-[40px] rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                    >
                      Enviar
                    </button>
                  </div>
                  {roomState.tiebreaker.submittedTeamIds.includes(myTeam.id) && (
                    <p className="mt-2 text-xs font-medium text-emerald-700">
                      Palpite registrado! Aguardando o Mestre revelar o valor oficial.
                    </p>
                  )}
                </div>
              )}

            {/* Host view: see tied teams' submission status & allow manual entry fallback */}
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {roomState.tiebreaker.targetTeamIds.map((teamId) => {
                const t = roomState.teamsInOrder.find((item) => item.id === teamId);
                if (!t) return null;
                const submitted = roomState.tiebreaker?.submittedTeamIds.includes(teamId);
                const guess = roomState.tiebreaker?.guesses[teamId];
                const isWinner =
                  roomState.tiebreaker?.revealed &&
                  roomState.tiebreaker.winners.includes(teamId);

                return (
                  <div
                    key={teamId}
                    className={`rounded-xl border p-4 ${
                      isWinner
                        ? 'border-emerald-400 bg-emerald-50/70'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{t.name}</span>
                      <span className="font-mono text-xs font-semibold text-slate-600">
                        {isWinner
                          ? 'Venceu (+1 pt)'
                          : submitted
                            ? 'Palpite salvo'
                            : 'Aguardando'}
                      </span>
                    </div>

                    {roomState.tiebreaker?.revealed && guess !== undefined && (
                      <p className="mt-2 font-mono text-xs text-slate-700 tabular-nums">
                        Palpite: {guess} {roomState.tiebreaker.unit}
                      </p>
                    )}

                    {roomState.isHost && !roomState.tiebreaker?.revealed && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <input
                          type="number"
                          step={roomState.tiebreaker?.step}
                          value={
                            hostTiebreakerInputs[teamId] ??
                            (guess !== undefined ? String(guess) : '')
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            setHostTiebreakerInputs((prev) => ({ ...prev, [teamId]: val }));
                          }}
                          placeholder="Digitar p/ equipe"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const num = Number((hostTiebreakerInputs[teamId] ?? '').replace(',', '.'));
                            if (!Number.isNaN(num)) {
                              sendWs({
                                type: 'host:submit_tiebreaker_for_team',
                                teamId,
                                value: num,
                              });
                            }
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          OK
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {roomState.tiebreaker.revealed && (
              <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5">
                <p className="font-mono text-sm font-semibold text-emerald-900 tabular-nums">
                  Valor oficial: {roomState.tiebreaker.correctValue} {roomState.tiebreaker.unit}
                </p>
                <p className="mt-2 text-sm text-slate-700">{roomState.tiebreaker.explanation}</p>
                <p className="mt-2 text-xs text-slate-500">
                  Fonte: {roomState.tiebreaker.sourceLabel}
                </p>
              </div>
            )}

            {roomState.isHost && (
              <div className="mt-6 flex justify-end border-t border-slate-100 pt-5">
                {!roomState.tiebreaker.revealed ? (
                  <button
                    type="button"
                    disabled={roomState.tiebreaker.submittedTeamIds.length < 2}
                    onClick={() => sendWs({ type: 'host:reveal_tiebreaker' })}
                    className="min-h-[42px] rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    Revelar valor oficial e desempatar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'host:finish_tiebreaker' })}
                    className="min-h-[42px] rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    Ver classificação final
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">{renderLiveLeaderboard('Placar atualizado')}</div>
        </div>
      )}

      {/* PHASE 5: FINAL PODIUM */}
      {roomState.phase === 'finished' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          {roomState.tiedGroups.length > 0 && (
            <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Empate detectado no {roomState.tiedGroups[0].rank}º lugar (
                    {roomState.tiedGroups[0].score} pts)
                  </h4>
                  <p className="mt-1 text-xs text-slate-700">
                    Equipes: {roomState.tiedGroups[0].teamNames.join(', ')}
                  </p>
                </div>
              </div>

              {roomState.isHost && (
                <button
                  type="button"
                  onClick={() =>
                    sendWs({
                      type: 'host:start_tiebreaker',
                      targetTeamIds: roomState.tiedGroups[0].teamIds,
                    })
                  }
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Scale className="h-4 w-4" aria-hidden="true" />
                  <span>Iniciar desempate</span>
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium tracking-wide text-sky-700">
                Resultado Final · Sala {roomState.roomCode}
              </p>
              <h3 className="mt-1.5 text-2xl font-semibold text-slate-900 sm:text-3xl">
                {roomState.leaderboard[0]
                  ? `${roomState.leaderboard[0].name} lidera com ${roomState.leaderboard[0].score} pontos`
                  : 'Partida encerrada'}
              </h3>
            </div>

            {roomState.isHost && (
              <button
                type="button"
                onClick={() => sendWs({ type: 'host:reset_room' })}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Nova partida com esta sala</span>
              </button>
            )}
          </div>

          <div className="mt-6">{renderLiveLeaderboard('Classificação Oficial (1º ao 8º lugar)')}</div>
        </div>
      )}

      {/* Full-Screen QR Zoom Modal */}
      {qrZoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setQrZoomOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="font-mono text-sm font-bold text-slate-900">
                Sala {roomState.roomCode}
              </span>
              <button
                type="button"
                onClick={() => setQrZoomOpen(false)}
                aria-label="Fechar QR Code"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-5 flex justify-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR Code da sala ${roomState.roomCode}`}
                  className="h-72 w-72 rounded-xl border border-slate-200 p-2"
                />
              )}
            </div>
            <p className="mt-3 text-xs text-slate-600">
              Escaneie pelo celular para escolher sua equipe e entrar ao vivo.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
