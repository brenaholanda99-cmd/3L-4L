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
  ExternalLink,
  LogOut,
  Maximize2,
  Minimize2,
  Monitor,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Scale,
  Settings2,
  Trophy,
  Users,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { QUIZ_AXES } from '../data/logisticsData';
import { playFeedbackSound, triggerAnswerFeedback } from '../utils/feedbackEffects';
import type { RoomStatePayload } from '../utils/kahootRoomCore';
import {
  connectP2PGuestRoom,
  startP2PHostRoom,
  type P2PRoomController,
} from '../utils/p2pRoomEngine';
import { LiveRankingModal, type RankingEntry } from './LiveRankingModal';
import { TopThreePodium } from './TopThreePodium';

type TransportKind = 'server' | 'p2p';

interface KahootMultiplayerQuizProps {
  onActiveGameChange?: (isActive: boolean) => void;
}

function getOrCreateTabClientId(): string {
  if (typeof window === 'undefined') return 'ssr-client';
  const key = 'logistica_kahoot_tab_client_id';
  try {
    let id = window.sessionStorage.getItem(key);
    if (!id) {
      id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function saveTabHostSecret(roomCode: string, hostSecret: string) {
  try {
    window.sessionStorage.setItem(`kahoot_host_${roomCode}`, hostSecret);
  } catch {
    // Ignore storage errors
  }
}

function getTabHostSecret(roomCode: string): string {
  try {
    return window.sessionStorage.getItem(`kahoot_host_${roomCode}`) ?? '';
  } catch {
    return '';
  }
}

function getRoomJoinUrl(roomCode: string, transport: TransportKind): string {
  if (typeof window === 'undefined' || !window.location.protocol.startsWith('http')) {
    return `https://ais-pre-ry4h4c2nzcdruz6rmm6set-52358408411.us-east5.run.app/?sala=${roomCode}${transport === 'p2p' ? '&p2p=1' : ''}#quiz`;
  }
  const url = new URL(window.location.href);
  url.searchParams.set('sala', roomCode);
  if (transport === 'p2p') {
    url.searchParams.set('p2p', '1');
  } else {
    url.searchParams.delete('p2p');
  }
  url.hash = 'quiz';
  return url.toString();
}

function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function generateRandomSecret(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
}

export function KahootMultiplayerQuiz({ onActiveGameChange }: KahootMultiplayerQuizProps = {}) {
  const isPrivateDevPreview =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  const [clientId] = useState<string>(() => getOrCreateTabClientId());
  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [transportKind, setTransportKind] = useState<TransportKind>('server');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [wsConnected, setWsConnected] = useState(false);
  const [httpSyncActive, setHttpSyncActive] = useState(false);
  const [p2pConnected, setP2pConnected] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [projectorMode, setProjectorMode] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tiebreakerInput, setTiebreakerInput] = useState('');
  const [hostTiebreakerInputs, setHostTiebreakerInputs] = useState<Record<string, string>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const p2pRef = useRef<P2PRoomController | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const activeRoomRef = useRef<{
    code: string;
    hostSecret: string;
    transport: TransportKind;
  } | null>(null);
  const clockOffsetRef = useRef<number>(0);
  const lastFeedbackKeyRef = useRef<string>('');
  const autoRevealSentRoundRef = useRef<number | null>(null);

  const cleanupNetwork = useCallback(() => {
    activeRoomRef.current = null;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (wsRef.current) {
      const oldWs = wsRef.current;
      wsRef.current = null;
      oldWs.onopen = null;
      oldWs.onmessage = null;
      oldWs.onclose = null;
      oldWs.onerror = null;
      oldWs.close();
    }
    if (p2pRef.current) {
      p2pRef.current.close();
      p2pRef.current = null;
    }
    setWsConnected(false);
    setHttpSyncActive(false);
    setP2pConnected(false);
  }, []);

  const applyIncomingState = useCallback((next: RoomStatePayload) => {
    clockOffsetRef.current = next.serverTimeMs - Date.now();
    setRoomState(next);
    setErrorMsg('');
    setIsJoining(false);
  }, []);

  const isActiveMatch = Boolean(
    roomState &&
      (roomState.phase === 'question' ||
        roomState.phase === 'reveal' ||
        roomState.phase === 'tiebreaker' ||
        roomState.phase === 'finished')
  );

  useEffect(() => {
    onActiveGameChange?.(isActiveMatch);
  }, [isActiveMatch, onActiveGameChange]);

  useEffect(() => {
    return () => {
      onActiveGameChange?.(false);
    };
  }, [onActiveGameChange]);

  // Play sound + edge flash once per reveal or podium transition
  useEffect(() => {
    if (!roomState) {
      lastFeedbackKeyRef.current = '';
      return;
    }

    if (roomState.phase === 'lobby') {
      lastFeedbackKeyRef.current = '';
      setRankingOpen(false);
      return;
    }

    if (roomState.phase === 'reveal') {
      const key = `${roomState.roomCode}:reveal:${roomState.roundIndex}`;
      if (lastFeedbackKeyRef.current !== key) {
        lastFeedbackKeyRef.current = key;
        const myTeamEntry =
          roomState.teamsInOrder.find((t) => t.id === roomState.myTeamId) ?? null;
        const canParticipate =
          Boolean(myTeamEntry) && (!myTeamEntry?.isHostTeam || roomState.settings.hostParticipates);
        if (canParticipate && myTeamEntry) {
          triggerAnswerFeedback(myTeamEntry.lastRoundCorrect === true);
        } else {
          const anyCorrect = roomState.teamsInOrder.some((t) => t.lastRoundCorrect === true);
          triggerAnswerFeedback(anyCorrect);
        }
      }
      return;
    }

    if (roomState.phase === 'finished') {
      const key = `${roomState.roomCode}:finished`;
      if (lastFeedbackKeyRef.current !== key) {
        lastFeedbackKeyRef.current = key;
        playFeedbackSound('podium');
      }
    }
  }, [roomState]);

  // Send action via WebSocket OR automatic HTTP POST fallback (or P2P controller)
  const sendAction = useCallback(
    async (payload: Record<string, unknown>) => {
      const active = activeRoomRef.current;
      if (!active) return;

      if (active.transport === 'p2p') {
        p2pRef.current?.sendAction(payload);
        return;
      }

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(payload));
        return;
      }

      // HTTP POST fallback when WebSocket is unavailable or mid-reconnect
      try {
        const res = await fetch(`/api/rooms/${active.code}/action`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(active.hostSecret ? { 'x-host-secret': active.hostSecret } : {}),
          },
          body: JSON.stringify({
            clientId,
            hostSecret: active.hostSecret,
            action: payload,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          state?: RoomStatePayload;
          error?: string;
        };
        if (data.state) {
          applyIncomingState(data.state);
        }
        if (!res.ok && data.error) {
          setErrorMsg(data.error);
        } else if (res.ok) {
          setHttpSyncActive(true);
        }
      } catch {
        setErrorMsg('Falha temporária de conexão ao enviar comando.');
      }
    },
    [applyIncomingState, clientId]
  );

  // HTTP state polling loop (runs whenever transport='server' and WebSocket is not open)
  const syncRoomStateViaHttp = useCallback(async () => {
    const active = activeRoomRef.current;
    if (!active || active.transport !== 'server') return;

    try {
      const qs = new URLSearchParams({ clientId });
      const res = await fetch(`/api/rooms/${active.code}/state?${qs.toString()}`, {
        headers: active.hostSecret ? { 'x-host-secret': active.hostSecret } : {},
      });
      if (!res.ok) {
        if (res.status === 404) {
          setErrorMsg('Sala não encontrada ou encerrada no servidor.');
          setIsJoining(false);
        }
        return;
      }
      const data = (await res.json()) as { state?: RoomStatePayload };
      if (data.state) {
        setHttpSyncActive(true);
        applyIncomingState(data.state);
      }
    } catch {
      // Silent retry on next poll tick
    }
  }, [applyIncomingState, clientId]);

  const connectToServerRoom = useCallback(
    (roomCode: string, hostSecret = '') => {
      cleanupNetwork();
      setTransportKind('server');
      activeRoomRef.current = { code: roomCode, hostSecret, transport: 'server' };

      void syncRoomStateViaHttp();

      pollTimerRef.current = window.setInterval(() => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          void syncRoomStateViaHttp();
        }
      }, 900);

      const openSocket = () => {
        const currentActive = activeRoomRef.current;
        if (!currentActive || currentActive.code !== roomCode || currentActive.transport !== 'server') {
          return;
        }

        if (wsRef.current) {
          const prev = wsRef.current;
          wsRef.current = null;
          prev.onopen = null;
          prev.onmessage = null;
          prev.onclose = null;
          prev.onerror = null;
          prev.close();
        }

        const ws = new WebSocket(getWebSocketUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          if (wsRef.current !== ws) return;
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
          if (wsRef.current !== ws) return;
          try {
            const data = JSON.parse(String(event.data)) as
              | RoomStatePayload
              | { type: 'room:error'; message: string }
              | { type: 'room:pong'; serverTimeMs: number };

            if (data.type === 'room:error') {
              setErrorMsg(data.message);
              setIsJoining(false);
              return;
            }

            if (data.type === 'room:state') {
              applyIncomingState(data);
            }
          } catch {
            // Ignore malformed frame
          }
        };

        ws.onclose = () => {
          if (wsRef.current !== ws) return;
          wsRef.current = null;
          setWsConnected(false);
          if (activeRoomRef.current?.code === roomCode) {
            reconnectTimerRef.current = window.setTimeout(() => {
              openSocket();
            }, 2500);
          }
        };

        ws.onerror = () => {
          if (wsRef.current !== ws) return;
          setWsConnected(false);
        };
      };

      openSocket();
    },
    [applyIncomingState, cleanupNetwork, clientId, syncRoomStateViaHttp]
  );

  const connectToP2PRoom = useCallback(
    (roomCode: string, role: 'host' | 'guest', hostSecret = '') => {
      cleanupNetwork();
      setTransportKind('p2p');
      activeRoomRef.current = { code: roomCode, hostSecret, transport: 'p2p' };

      if (role === 'host') {
        p2pRef.current = startP2PHostRoom(roomCode, clientId, hostSecret, {
          onState: applyIncomingState,
          onConnectionChange: setP2pConnected,
          onError: setErrorMsg,
        });
      } else {
        p2pRef.current = connectP2PGuestRoom(roomCode, clientId, {
          onState: applyIncomingState,
          onConnectionChange: setP2pConnected,
          onError: (msg) => {
            setErrorMsg(msg);
            setIsJoining(false);
          },
        });
      }
    },
    [applyIncomingState, cleanupNetwork, clientId]
  );

  // Auto-join from QR Code ?sala=XXXXXX on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeFromUrl = params.get('sala')?.trim();
    const forceP2p = params.get('p2p') === '1' || !window.location.protocol.startsWith('http');

    if (codeFromUrl && /^\d{6}$/.test(codeFromUrl)) {
      setJoinCodeInput(codeFromUrl);
      const savedHostSecret = getTabHostSecret(codeFromUrl);
      setIsJoining(true);

      if (forceP2p) {
        if (savedHostSecret) {
          connectToP2PRoom(codeFromUrl, 'host', savedHostSecret);
        } else {
          connectToP2PRoom(codeFromUrl, 'guest');
        }
      } else {
        fetch(`/api/rooms/${codeFromUrl}`)
          .then((res) => {
            if (res.ok) {
              connectToServerRoom(codeFromUrl, savedHostSecret);
            } else if (res.status === 405 || res.status === 404) {
              if (res.headers.get('x-powered-by')?.toLowerCase().includes('express')) {
                setErrorMsg(
                  'Sala não encontrada. Confira o código com a Equipe 6 (Mestre da Sala).'
                );
                setIsJoining(false);
              } else {
                connectToP2PRoom(
                  codeFromUrl,
                  savedHostSecret ? 'host' : 'guest',
                  savedHostSecret
                );
              }
            } else {
              connectToP2PRoom(
                codeFromUrl,
                savedHostSecret ? 'host' : 'guest',
                savedHostSecret
              );
            }
          })
          .catch(() => {
            connectToP2PRoom(codeFromUrl, savedHostSecret ? 'host' : 'guest', savedHostSecret);
          });
      }

      const quizEl = document.getElementById('quiz');
      if (quizEl) {
        quizEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    return () => {
      cleanupNetwork();
    };
  }, [cleanupNetwork, connectToP2PRoom, connectToServerRoom]);

  // Generate QR Code whenever roomState.roomCode or transport changes
  const joinUrl = useMemo(
    () => (roomState?.roomCode ? getRoomJoinUrl(roomState.roomCode, transportKind) : ''),
    [roomState?.roomCode, transportKind]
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

  // Live synced round countdown + host fallback if timer expires while tab was throttled
  useEffect(() => {
    if (!roomState || roomState.phase !== 'question') {
      setSecondsLeft(0);
      autoRevealSentRoundRef.current = null;
      return;
    }

    const updateTick = () => {
      const serverNow = Date.now() + clockOffsetRef.current;
      const remaining = Math.max(0, Math.ceil((roomState.roundDeadlineMs - serverNow) / 1000));
      setSecondsLeft(remaining);

      if (
        roomState.isHost &&
        serverNow >= roomState.roundDeadlineMs + 500 &&
        autoRevealSentRoundRef.current !== roomState.roundIndex
      ) {
        autoRevealSentRoundRef.current = roomState.roundIndex;
        void sendAction({ type: 'host:reveal_round' });
      }
    };

    updateTick();
    const timer = window.setInterval(updateTick, 250);
    return () => window.clearInterval(timer);
  }, [roomState, sendAction]);

  const handleCreateRoom = async () => {
    setIsCreating(true);
    setErrorMsg('');

    const canUseHttpServer =
      typeof window !== 'undefined' && window.location.protocol.startsWith('http');

    if (canUseHttpServer) {
      try {
        const res = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clientId }),
        });

        const contentType = res.headers.get('content-type') ?? '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json()) as {
            roomCode: string;
            hostSecret: string;
            state: RoomStatePayload;
          };

          saveTabHostSecret(data.roomCode, data.hostSecret);
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('sala', data.roomCode);
          nextUrl.searchParams.delete('p2p');
          nextUrl.hash = 'quiz';
          window.history.replaceState({}, '', nextUrl.toString());

          applyIncomingState(data.state);
          connectToServerRoom(data.roomCode, data.hostSecret);
          setIsCreating(false);
          return;
        }
      } catch {
        // Fall through to P2P mode on static hosting
      }
    }

    // Fallback for static hosting (GitHub Pages) or file://
    const roomCode = generateSixDigitCode();
    const hostSecret = generateRandomSecret();
    saveTabHostSecret(roomCode, hostSecret);
    if (window.location.protocol.startsWith('http')) {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('sala', roomCode);
      nextUrl.searchParams.set('p2p', '1');
      nextUrl.hash = 'quiz';
      window.history.replaceState({}, '', nextUrl.toString());
    }
    connectToP2PRoom(roomCode, 'host', hostSecret);
    setIsCreating(false);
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
    const savedHostSecret = getTabHostSecret(code);

    if (window.location.protocol.startsWith('http')) {
      try {
        const res = await fetch(`/api/rooms/${code}`);
        const contentType = res.headers.get('content-type') ?? '';
        if (res.ok && contentType.includes('application/json')) {
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('sala', code);
          nextUrl.searchParams.delete('p2p');
          nextUrl.hash = 'quiz';
          window.history.replaceState({}, '', nextUrl.toString());

          connectToServerRoom(code, savedHostSecret);
          return;
        }
        if (res.status === 404 && contentType.includes('application/json')) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          setErrorMsg(errData.error ?? 'Sala não encontrada.');
          setIsJoining(false);
          return;
        }
      } catch {
        // Static host fallback below
      }
    }

    if (window.location.protocol.startsWith('http')) {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('sala', code);
      nextUrl.searchParams.set('p2p', '1');
      nextUrl.hash = 'quiz';
      window.history.replaceState({}, '', nextUrl.toString());
    }
    connectToP2PRoom(code, savedHostSecret ? 'host' : 'guest', savedHostSecret);
  };

  const enterProjectorMode = useCallback(() => {
    if (!roomState?.isHost) return;
    setQrZoomOpen(false);
    setProjectorMode(true);
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        void document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // Ignore fullscreen permission restrictions inside iframes
    }
  }, [roomState?.isHost]);

  const exitProjectorMode = useCallback(() => {
    setProjectorMode(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  useEffect(() => {
    if (!roomState?.isHost && projectorMode) {
      setProjectorMode(false);
    }
  }, [roomState?.isHost, projectorMode]);

  useEffect(() => {
    if (!projectorMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !rankingOpen && !qrZoomOpen) {
        exitProjectorMode();
      }
    };
    const onFullscreenChange = () => {
      // Keep projector overlay usable even if user exits native fullscreen via browser bar
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [projectorMode, rankingOpen, qrZoomOpen, exitProjectorMode]);

  const handleLeaveRoom = () => {
    exitProjectorMode();
    cleanupNetwork();
    if (window.location.protocol.startsWith('http')) {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.delete('sala');
      nextUrl.searchParams.delete('p2p');
      window.history.replaceState({}, '', nextUrl.toString());
    }
    setRoomState(null);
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

  // ENTRY SCREEN
  if (!roomState) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Host Panel: Equipe 6 */}
        <div
          data-reveal=""
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
              <Crown className="h-4 w-4" aria-hidden="true" />
              <span>Mestre da Sala · Equipe 06 (Brena e Wanderleia)</span>
            </div>
            <h3 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-50">
              Hospedar sala multiplayer via QR Code
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Crie uma sala ao vivo no estilo Kahoot. As demais equipes escaneiam o QR Code pelo
              celular, escolhem sua dupla em tempo real e aguardam o comando do{' '}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                Mestre da Sala (Equipe 6 · Brena e Wanderleia)
              </strong>{' '}
              para iniciar e avançar cada rodada.
            </p>

            <ul className="mt-5 space-y-2 text-xs text-slate-600 sm:text-sm dark:text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  O Mestre da Sala (Equipe 6) inicia a partida, também responde junto e o gabarito
                  só abre após todos responderem ou o tempo acabar
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>Escolha de equipe sincronizada em tempo real entre todos os dispositivos</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>Placar ao vivo ordenado automaticamente com o maior pontuador no topo</span>
              </li>
            </ul>
          </div>

          <div className="mt-7 border-t border-slate-100 pt-5 dark:border-slate-800">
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
        <div
          data-reveal=""
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-slate-600 dark:text-slate-300">
              <Users className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>Participante · Entrar com Código</span>
            </div>
            <h3 className="mt-2 text-xl font-semibold text-slate-900 dark:text-slate-50">
              Entrar em uma sala aberta
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Escaneie o QR Code projetado pela Equipe 6 ou digite abaixo o PIN de 6 dígitos para
              escolher sua equipe e responder em tempo real.
            </p>

            <form onSubmit={handleJoinByCode} className="mt-6 space-y-3">
              <div>
                <label
                  htmlFor="room-pin-input"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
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
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-lg font-semibold tracking-[0.2em] text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-950"
                />
              </div>

              <button
                type="submit"
                disabled={isJoining || joinCodeInput.length !== 6}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-700 dark:disabled:bg-slate-800"
              >
                <span>{isJoining ? 'Conectando...' : 'Entrar na sala'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const isRealtimeHealthy =
    transportKind === 'server' ? wsConnected || httpSyncActive : p2pConnected;
  const connectionLabel =
    transportKind === 'server'
      ? wsConnected
        ? 'Conectado em tempo real (WebSocket)'
        : httpSyncActive
          ? 'Conectado em tempo real (HTTPS)'
          : 'Reconectando ao servidor...'
      : p2pConnected
        ? 'Sala P2P conectada em tempo real'
        : 'Aguardando rede P2P / navegador';

  const myTeam = roomState.teamsInOrder.find((t) => t.id === roomState.myTeamId) ?? null;
  const currentAxisInfo = QUIZ_AXES.find((a) => a.id === roomState.currentQuestion?.axis);
  const myCanAnswer =
    Boolean(myTeam) && (!myTeam?.isHostTeam || roomState.settings.hostParticipates);

  const isTeamParticipating = (team: RoomStatePayload['leaderboard'][number]) =>
    team.claimed ||
    team.connected ||
    team.score > 0 ||
    team.answeredCount > 0 ||
    (team.isHostTeam && roomState.settings.hostParticipates);

  const participatingTeamsRaw = roomState.leaderboard.filter(isTeamParticipating);
  const waitingTeamsRaw = roomState.leaderboard.filter((t) => !isTeamParticipating(t));

  const rankingModalEntries: RankingEntry[] = [
    ...participatingTeamsRaw.map((team, idx) => {
      let denseRank = 1;
      if (idx > 0) {
        for (let k = idx - 1; k >= 0; k -= 1) {
          if (participatingTeamsRaw[k].score === team.score) {
            denseRank = k + 1;
          } else {
            denseRank = idx + 1;
            break;
          }
        }
      }
      return {
        id: team.id,
        rank: denseRank,
        name: team.name,
        score: team.score,
        correctCount: team.correctCount,
        subtitle: team.isHostTeam ? 'Equipe 6 · Mestre' : `Equipe ${team.order}`,
        isSelf: team.claimedByMe,
        isHostTeam: team.isHostTeam,
        isOnline: team.connected,
        isParticipating: true,
        roundDelta: team.lastRoundDelta,
      };
    }),
    ...waitingTeamsRaw.map((team) => ({
      id: team.id,
      rank: 0,
      name: team.name,
      score: team.score,
      correctCount: team.correctCount,
      subtitle: team.isHostTeam ? 'Equipe 6 · Mestre' : `Equipe ${team.order}`,
      isSelf: team.claimedByMe,
      isHostTeam: team.isHostTeam,
      isOnline: team.connected,
      isParticipating: false,
      roundDelta: team.lastRoundDelta,
    })),
  ];

  const podiumTeams =
    participatingTeamsRaw.length > 0 ? participatingTeamsRaw : roomState.leaderboard;

  const renderRankingButton = () => (
    <button
      type="button"
      onClick={() => setRankingOpen(true)}
      aria-label={`Abrir ranking de todos os ${participatingTeamsRaw.length} participantes`}
      className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-400 hover:bg-sky-50/60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-sky-500 dark:hover:bg-slate-700"
    >
      <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      <span>Ranking</span>
      <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
        ({participatingTeamsRaw.length})
      </span>
    </button>
  );

  // Reusable Live Leaderboard Component (used in Final Classification)
  const renderLiveLeaderboard = (title = 'Placar em tempo real') => (
    <aside
      data-reveal=""
      className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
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
                  ? 'border-sky-400 bg-sky-50/70 dark:border-sky-600 dark:bg-sky-950/40'
                  : isLeader
                    ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-700 dark:bg-emerald-950/35'
                    : 'border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`font-mono text-xs font-bold tabular-nums w-6 shrink-0 ${
                    isLeader
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {team.rank}º
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {team.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {team.isHostTeam ? 'Equipe 6 · Mestre' : `Equipe ${team.order}`}
                    {team.claimedByMe ? ' · Você' : ''}
                    {team.connected ? ' · Online' : team.claimed ? ' · Offline' : ''}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right font-mono tabular-nums">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {team.score}{' '}
                  <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    pts
                  </span>
                </p>
                {roomState.phase === 'reveal' && team.lastRoundDelta > 0 && (
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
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
    <div className={isActiveMatch ? 'mx-auto max-w-4xl space-y-4' : 'space-y-6'}>
      {/* Persistent Room Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
            {isRealtimeHealthy ? (
              <Wifi className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            )}
            <span className={isActiveMatch ? 'hidden sm:inline' : ''}>{connectionLabel}</span>
          </span>
          <span aria-hidden="true" className={isActiveMatch ? 'hidden sm:inline text-slate-400' : 'text-slate-400'}>
            ·
          </span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            Sala {roomState.roomCode}
          </span>
          <span aria-hidden="true" className="text-slate-400">
            ·
          </span>
          <span className="font-medium text-sky-700 dark:text-sky-400">
            {roomState.isHost
              ? 'Mestre (Equipe 6)'
              : myTeam
                ? myTeam.name
                : 'Escolha sua equipe'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isActiveMatch && renderRankingButton()}
          {roomState.isHost && (
            <button
              type="button"
              onClick={projectorMode ? exitProjectorMode : enterProjectorMode}
              aria-pressed={projectorMode}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/60"
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Modo Projetor</span>
            </button>
          )}
          {roomState.isHost && roomState.phase === 'lobby' && (
            <button
              type="button"
              onClick={() => void sendAction({ type: 'host:start_game' })}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Iniciar Quiz</span>
            </button>
          )}
          {roomState.isHost && roomState.phase !== 'lobby' && (
            <button
              type="button"
              onClick={() => void sendAction({ type: 'host:reset_room' })}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lobby</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {isPrivateDevPreview && roomState.isHost && roomState.phase === 'lobby' && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/35 dark:text-amber-200">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">Aviso do ambiente de preview privado (ais-dev):</p>
            <p className="mt-0.5 leading-relaxed text-amber-800 dark:text-amber-200/90">
              Para outras pessoas entrarem pelo celular via QR Code sem exigir sua conta Google,
              publique/compartilhe o app no botão Compartilhar do AI Studio ou abra pelo seu link
              público (GitHub Pages). Para testar agora mesmo no seu navegador, clique em{' '}
              <strong className="font-semibold">Testar em nova aba</strong> no card do QR Code.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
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

      {/* PHASE 1: LOBBY */}
      {roomState.phase === 'lobby' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: 8 Teams Real-Time Selection (7 cols) */}
          <div
            data-reveal=""
            className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Escolha de equipes em tempo real
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {roomState.isHost
                    ? 'Acompanhe as equipes conectando pelo QR Code. Você (Equipe 6) inicia a partida quando estiver tudo pronto.'
                    : 'Toque na sua dupla para reservar o lugar antes de o Mestre da Sala iniciar.'}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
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
                        ? 'border-sky-500 bg-sky-50/70 dark:border-sky-500 dark:bg-sky-950/40'
                        : team.isHostTeam
                          ? 'border-sky-300 bg-sky-50/30 dark:border-sky-700 dark:bg-sky-950/25'
                          : team.connected
                            ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-700 dark:bg-emerald-950/30'
                            : 'border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                          Equipe {String(team.order).padStart(2, '0')}
                          {team.isHostTeam ? ' · Mestre da Sala' : ''}
                          {team.claimedByMe ? ' · Sua equipe' : ''}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {team.name}
                        </p>
                      </div>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${
                          team.connected
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : team.isHostTeam
                              ? 'text-sky-700 dark:text-sky-400'
                              : 'text-slate-400 dark:text-slate-500'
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

                    {!roomState.isHost && !team.isHostTeam && (
                      <button
                        type="button"
                        disabled={!canSelect}
                        onClick={() =>
                          void sendAction({
                            type: team.claimedByMe ? 'player:leave_team' : 'player:select_team',
                            teamId: team.id,
                          })
                        }
                        className={`min-h-[38px] w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          team.claimedByMe
                            ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                            : isTakenByOther
                              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
                              : 'border-slate-300 bg-white text-slate-800 hover:border-sky-500 hover:bg-sky-50/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-sky-500 dark:hover:bg-slate-800'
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
                        onClick={() => void sendAction({ type: 'host:free_team', teamId: team.id })}
                        className="min-h-[34px] w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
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
            <div
              data-reveal=""
              className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <span className="text-xs font-medium text-sky-700 dark:text-sky-400">
                    Hospedagem via QR Code
                  </span>
                  <h4 className="mt-0.5 font-mono text-2xl font-bold tracking-wider text-slate-900 tabular-nums dark:text-slate-50">
                    PIN {roomState.roomCode}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setQrZoomOpen(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ampliar</span>
                </button>
              </div>

              <div className="mt-5 flex flex-col items-center">
                <div className="flex h-48 w-48 items-center justify-center rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700">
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

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyRoomLink}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedLink ? (
                      <>
                        <Check
                          className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <span>Link copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copiar link da sala</span>
                      </>
                    )}
                  </button>

                  {joinUrl.startsWith('http') && (
                    <a
                      href={joinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Testar em nova aba</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Host-Only Match Settings & Start Button */}
            <div
              data-reveal=""
              className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              {roomState.isHost ? (
                <>
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <Settings2
                      className="h-4 w-4 text-sky-700 dark:text-sky-400"
                      aria-hidden="true"
                    />
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Controles do Mestre (Equipe 6 · Brena e Wanderleia)
                    </h4>
                  </div>

                  <div className="mt-4 space-y-4 text-xs">
                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Afirmações
                      </span>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        {([8, 16] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() =>
                              void sendAction({
                                type: 'host:update_settings',
                                settings: { questionCount: cnt },
                              })
                            }
                            className={`min-h-[38px] rounded-lg border font-semibold tabular-nums ${
                              roomState.settings.questionCount === cnt
                                ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-200'
                                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {cnt} afirmações
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Tempo por rodada
                      </span>
                      <div className="mt-1.5 grid grid-cols-3 gap-2">
                        {([20, 30, 45] as const).map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              void sendAction({
                                type: 'host:update_settings',
                                settings: { roundSeconds: sec },
                              })
                            }
                            className={`min-h-[38px] rounded-lg border font-mono font-semibold tabular-nums ${
                              roomState.settings.roundSeconds === sec
                                ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-200'
                                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Sistema de pontuação
                      </span>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void sendAction({
                              type: 'host:update_settings',
                              settings: { scoringMode: 'kahoot' },
                            })
                          }
                          className={`min-h-[38px] rounded-lg border px-2 font-semibold ${
                            roomState.settings.scoringMode === 'kahoot'
                              ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-200'
                              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          Kahoot (100 + rapidez)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void sendAction({
                              type: 'host:update_settings',
                              settings: { scoringMode: 'fixed10' },
                            })
                          }
                          className={`min-h-[38px] rounded-lg border px-2 font-semibold ${
                            roomState.settings.scoringMode === 'fixed10'
                              ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-200'
                              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          Fixo (10 pts)
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void sendAction({
                          type: 'host:update_settings',
                          settings: { hostParticipates: !roomState.settings.hostParticipates },
                        })
                      }
                      className={`flex min-h-[40px] w-full items-center justify-between rounded-lg border px-3 py-2 font-semibold ${
                        roomState.settings.hostParticipates
                          ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span>Equipe 6 também responde e pontua</span>
                      <span>
                        {roomState.settings.hostParticipates ? 'Sim' : 'Não (só modera)'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void sendAction({ type: 'host:start_game' })}
                    className="mt-6 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>Iniciar Quiz (Mestre da Sala)</span>
                  </button>
                </>
              ) : (
                <div className="text-center py-2">
                  <Crown
                    className="mx-auto h-7 w-7 text-sky-700 dark:text-sky-400"
                    aria-hidden="true"
                  />
                  <h4 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Aguardando o Mestre da Sala iniciar
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Apenas a{' '}
                    <strong className="font-semibold text-slate-900 dark:text-slate-100">
                      Equipe 6 (Brena e Wanderleia)
                    </strong>{' '}
                    pode iniciar a partida. Assim que ela começar, a primeira afirmação aparecerá
                    automaticamente aqui.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2 & 3: QUESTION & REVEAL (FULL FOCUS ON QUESTION + OPTIONS) */}
      {(roomState.phase === 'question' || roomState.phase === 'reveal') &&
        roomState.currentQuestion && (
          <div
            data-reveal=""
            className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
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
                    secondsLeft <= 7
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-sky-700 dark:text-sky-400'
                  }`}
                >
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  <span>{secondsLeft}s</span>
                </div>
              )}
            </div>

            {/* Countdown Bar */}
            {roomState.phase === 'question' && (
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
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
              className="mt-6 text-xl font-semibold leading-snug text-slate-900 sm:text-2xl lg:text-[1.75rem] dark:text-slate-50"
              style={{ textWrap: 'balance' }}
            >
              &ldquo;{roomState.currentQuestion.statement}&rdquo;
            </h3>

            {/* Late Joiner Team Picker if someone scanned QR mid-game */}
            {!roomState.isHost && !myTeam && (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-700/80 dark:bg-amber-950/35">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Escolha uma equipe disponível para responder agora:
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {roomState.teamsInOrder
                    .filter((t) => !t.isHostTeam && (!t.claimed || !t.connected))
                    .map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          void sendAction({ type: 'player:select_team', teamId: t.id })
                        }
                        className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-left text-xs font-semibold text-slate-800 hover:border-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-sky-500"
                      >
                        {t.name}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* Answer Options: Interactive for participating players, Visual Stage Cards for Host moderator */}
            {myCanAnswer ? (
              <div className="mt-7">
                {roomState.phase === 'question' ? (
                  myTeam?.hasAnsweredCurrent ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {[true, false].map((optVal) => {
                          const selectedThis = myTeam.currentChoice === optVal;
                          return (
                            <div
                              key={String(optVal)}
                              className={`flex min-h-[76px] items-center justify-center gap-3 rounded-xl border p-4 text-base font-bold transition-colors ${
                                selectedThis
                                  ? 'border-sky-500 bg-sky-50/80 text-sky-900 dark:border-sky-500 dark:bg-sky-950/50 dark:text-sky-100'
                                  : 'border-slate-200 bg-slate-50/50 text-slate-400 opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                              }`}
                            >
                              {optVal ? (
                                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                              )}
                              <span>{optVal ? 'Verdadeiro' : 'Falso'}</span>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-center text-xs text-slate-600 dark:text-slate-300">
                        Resposta salva! Aguardando todas as equipes terminarem de responder ou o
                        tempo acabar...
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() =>
                          void sendAction({ type: 'player:submit_answer', choice: true })
                        }
                        className="flex min-h-[92px] items-center justify-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50/70 p-5 text-lg font-bold text-emerald-900 transition-colors hover:bg-emerald-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-emerald-700 dark:bg-emerald-950/45 dark:text-emerald-200 dark:hover:bg-emerald-600 dark:hover:text-white"
                      >
                        <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                        <span>Verdadeiro</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void sendAction({ type: 'player:submit_answer', choice: false })
                        }
                        className="flex min-h-[92px] items-center justify-center gap-3 rounded-xl border border-red-300 bg-red-50/70 p-5 text-lg font-bold text-red-900 transition-colors hover:bg-red-600 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 dark:border-red-700 dark:bg-red-950/45 dark:text-red-200 dark:hover:bg-red-600 dark:hover:text-white"
                      >
                        <XCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
                        <span>Falso</span>
                      </button>
                    </div>
                  )
                ) : (
                  /* Player's Round Result Feedback */
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {[true, false].map((optVal) => {
                        const isRightOpt = roomState.currentQuestion?.isTrue === optVal;
                        const isChosen = myTeam?.currentChoice === optVal;
                        return (
                          <div
                            key={String(optVal)}
                            className={`flex min-h-[64px] items-center justify-center gap-2.5 rounded-xl border p-4 text-base font-bold ${
                              isRightOpt
                                ? 'border-emerald-500 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/45 dark:text-emerald-200'
                                : isChosen
                                  ? 'border-red-400 bg-red-50/60 text-red-900 dark:border-red-600 dark:bg-red-950/40 dark:text-red-200'
                                  : 'border-slate-200 bg-slate-50/50 text-slate-400 opacity-65 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                            }`}
                          >
                            {optVal ? (
                              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                            ) : (
                              <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{optVal ? 'Verdadeiro' : 'Falso'}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div
                      className={`rounded-xl border p-4 ${
                        myTeam?.lastRoundCorrect === true
                          ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/40'
                          : myTeam?.lastRoundCorrect === false
                            ? 'border-red-300 bg-red-50/60 dark:border-red-700 dark:bg-red-950/40'
                            : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {myTeam?.lastRoundCorrect === true
                          ? `${myTeam.name} acertou! +${myTeam.lastRoundDelta} pontos`
                          : myTeam?.lastRoundCorrect === false
                            ? `${myTeam.name} errou nesta rodada (+0 pts)`
                            : `${myTeam?.name} não enviou resposta a tempo (+0 pts)`}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                        Posição atual: {myTeam?.rank}º lugar · {myTeam?.score} pts
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Host Projector / Moderator View: Show Answer Options clearly */
              roomState.isHost && (
                <div className="mt-7 space-y-3">
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {[true, false].map((optVal) => {
                      const isRevealed = roomState.phase === 'reveal';
                      const isRightOpt = roomState.currentQuestion?.isTrue === optVal;

                      let cardStyle = optVal
                        ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/30 dark:text-emerald-200'
                        : 'border-red-200 bg-red-50/50 text-red-900 dark:border-red-800/80 dark:bg-red-950/30 dark:text-red-200';

                      if (isRevealed) {
                        cardStyle = isRightOpt
                          ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-100'
                          : 'border-slate-200 bg-slate-50/40 text-slate-400 opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500';
                      }

                      return (
                        <div
                          key={String(optVal)}
                          className={`flex min-h-[84px] items-center justify-center gap-3 rounded-xl border p-5 text-lg font-bold transition-colors ${cardStyle}`}
                        >
                          {optVal ? (
                            <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
                          )}
                          <span>{optVal ? 'Verdadeiro' : 'Falso'}</span>
                        </div>
                      );
                    })}
                  </div>
                  {roomState.phase === 'question' && (
                    <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                      As equipes respondem pelo celular · acompanhe o ranking completo no ícone acima.
                    </p>
                  )}
                </div>
              )
            )}

            {/* Reveal Answer Explanation + Quem acertou */}
            {roomState.phase === 'reveal' && roomState.currentQuestion.isTrue !== undefined && (
              <div
                data-reveal=""
                className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-800/60"
                role="status"
                aria-live="polite"
              >
                <div className="flex items-center gap-2">
                  {roomState.currentQuestion.isTrue ? (
                    <CheckCircle2
                      className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="h-5 w-5 text-red-700 dark:text-red-400"
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Gabarito: {roomState.currentQuestion.isTrue ? 'Verdadeiro' : 'Falso'}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {roomState.currentQuestion.explanation}
                </p>
                <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Fonte: {roomState.currentQuestion.sourceLabel}
                </p>

                {/* Round Winners Breakdown */}
                {(() => {
                  const participants = roomState.teamsInOrder.filter(
                    (t) =>
                      (t.claimed || t.hasAnsweredCurrent) &&
                      (roomState.settings.hostParticipates || !t.isHostTeam)
                  );
                  const winners = participants.filter((t) => t.lastRoundCorrect === true);
                  const missed = participants.filter((t) => t.lastRoundCorrect === false);
                  const noReply = participants.filter((t) => t.lastRoundCorrect === null);

                  return (
                    <div className="mt-4 border-t border-slate-200/80 pt-4 dark:border-slate-700/80">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Quem acertou nesta rodada
                        </h4>
                        <span className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                          {winners.length} {winners.length === 1 ? 'acerto' : 'acertos'}
                          {participants.length > 0 ? ` de ${participants.length}` : ''}
                        </span>
                      </div>

                      {participants.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                          Nenhuma equipe participante respondeu nesta rodada.
                        </p>
                      ) : (
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {winners.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-700 dark:bg-emerald-950/45"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <CheckCircle2
                                  className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                    {t.name}
                                  </p>
                                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                                    Marcou {t.currentChoice ? 'Verdadeiro' : 'Falso'}
                                  </p>
                                </div>
                              </div>
                              <span className="font-mono font-bold text-emerald-700 tabular-nums shrink-0 dark:text-emerald-300">
                                +{t.lastRoundDelta} pts
                              </span>
                            </div>
                          ))}

                          {missed.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/50 px-3 py-2 text-xs dark:border-red-800 dark:bg-red-950/40"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <XCircle
                                  className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                    {t.name}
                                  </p>
                                  <p className="text-[11px] text-red-700 dark:text-red-300">
                                    Marcou {t.currentChoice ? 'Verdadeiro' : 'Falso'}
                                  </p>
                                </div>
                              </div>
                              <span className="font-mono font-semibold text-red-700 tabular-nums shrink-0 dark:text-red-300">
                                0 pts
                              </span>
                            </div>
                          ))}

                          {noReply.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Clock
                                  className="h-4 w-4 shrink-0 text-slate-400"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-700 dark:text-slate-200">
                                    {t.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Sem resposta
                                  </p>
                                </div>
                              </div>
                              <span className="font-mono text-slate-500 tabular-nums shrink-0 dark:text-slate-400">
                                0 pts
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Round Control Footer */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
              <span className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                {roomState.answeredEligibleCount}/{roomState.eligibleTeamCount} participantes
                responderam
              </span>

              {roomState.isHost ? (
                roomState.phase === 'question' ? (
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    O gabarito aparece automaticamente quando todos responderem ou o tempo acabar
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void sendAction({ type: 'host:next_round' })}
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
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {roomState.phase === 'reveal'
                    ? 'Aguardando Equipe 6 avançar para a próxima rodada...'
                    : 'O gabarito aparece após todos responderem ou o tempo acabar'}
                </span>
              )}
            </div>
          </div>
        )}

      {/* PHASE 4: TIEBREAKER */}
      {roomState.phase === 'tiebreaker' && roomState.tiebreaker && (
        <div
          data-reveal=""
          className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-4 text-xs dark:border-slate-800">
            <Scale className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span className="font-semibold text-amber-800 dark:text-amber-300">
              Pergunta de Desempate · Aproximação Numérica
            </span>
          </div>

            <h3
              className="mt-5 text-lg font-semibold leading-snug text-slate-900 sm:text-xl dark:text-slate-50"
              style={{ textWrap: 'balance' }}
            >
              {roomState.tiebreaker.prompt}
            </h3>

            {myTeam &&
              roomState.tiebreaker.targetTeamIds.includes(myTeam.id) &&
              !roomState.tiebreaker.revealed && (
                <div className="mt-5 rounded-xl border border-sky-300 bg-sky-50/60 p-4 dark:border-sky-700 dark:bg-sky-950/35">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Palpite da sua equipe ({myTeam.name}):
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      step={roomState.tiebreaker.step}
                      value={tiebreakerInput}
                      onChange={(e) => setTiebreakerInput(e.target.value)}
                      placeholder="Digite o valor"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                      {roomState.tiebreaker.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(tiebreakerInput.replace(',', '.'));
                        if (!Number.isNaN(val)) {
                          void sendAction({ type: 'player:submit_tiebreaker', value: val });
                        }
                      }}
                      className="min-h-[40px] rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                    >
                      Enviar
                    </button>
                  </div>
                  {roomState.tiebreaker.submittedTeamIds.includes(myTeam.id) && (
                    <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      Palpite registrado! Aguardando o Mestre revelar o valor oficial.
                    </p>
                  )}
                </div>
              )}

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
                        ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-600 dark:bg-emerald-950/35'
                        : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {t.name}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {isWinner
                          ? 'Venceu (+1 pt)'
                          : submitted
                            ? 'Palpite salvo'
                            : 'Aguardando'}
                      </span>
                    </div>

                    {roomState.tiebreaker?.revealed && guess !== undefined && (
                      <p className="mt-2 font-mono text-xs text-slate-700 tabular-nums dark:text-slate-200">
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
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const num = Number((hostTiebreakerInputs[teamId] ?? '').replace(',', '.'));
                            if (!Number.isNaN(num)) {
                              void sendAction({
                                type: 'host:submit_tiebreaker_for_team',
                                teamId,
                                value: num,
                              });
                            }
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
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
              <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-800 dark:bg-emerald-950/35">
                <p className="font-mono text-sm font-semibold text-emerald-900 tabular-nums dark:text-emerald-200">
                  Valor oficial: {roomState.tiebreaker.correctValue} {roomState.tiebreaker.unit}
                </p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                  {roomState.tiebreaker.explanation}
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Fonte: {roomState.tiebreaker.sourceLabel}
                </p>
              </div>
            )}

            {roomState.isHost && (
              <div className="mt-6 flex justify-end border-t border-slate-100 pt-5 dark:border-slate-800">
                {!roomState.tiebreaker.revealed ? (
                  <button
                    type="button"
                    disabled={roomState.tiebreaker.submittedTeamIds.length < 2}
                    onClick={() => void sendAction({ type: 'host:reveal_tiebreaker' })}
                    className="min-h-[42px] rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 dark:bg-sky-600 dark:hover:bg-sky-700 dark:disabled:bg-slate-800"
                  >
                    Revelar valor oficial e desempatar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void sendAction({ type: 'host:finish_tiebreaker' })}
                    className="min-h-[42px] rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    Ver classificação final
                  </button>
                )}
              </div>
            )}
          </div>
      )}

      {/* PHASE 5: FINAL PODIUM */}
      {roomState.phase === 'finished' && (
        <div
          data-reveal=""
          className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900"
        >
          {roomState.tiedGroups.length > 0 && (
            <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700/80 dark:bg-amber-950/35">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Empate detectado no {roomState.tiedGroups[0].rank}º lugar (
                    {roomState.tiedGroups[0].score} pts)
                  </h4>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                    Equipes: {roomState.tiedGroups[0].teamNames.join(', ')}
                  </p>
                </div>
              </div>

              {roomState.isHost && (
                <button
                  type="button"
                  onClick={() =>
                    void sendAction({
                      type: 'host:start_tiebreaker',
                      targetTeamIds: roomState.tiedGroups[0].teamIds,
                    })
                  }
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-amber-600 dark:hover:bg-amber-700"
                >
                  <Scale className="h-4 w-4" aria-hidden="true" />
                  <span>Iniciar desempate</span>
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <div>
              <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
                Resultado Final · Sala {roomState.roomCode}
              </p>
              <h3 className="mt-1.5 text-2xl font-semibold text-slate-900 sm:text-3xl dark:text-slate-50">
                {podiumTeams[0]
                  ? `${podiumTeams[0].name} lidera com ${podiumTeams[0].score} pontos`
                  : 'Partida encerrada'}
              </h3>
            </div>

            {roomState.isHost && (
              <button
                type="button"
                onClick={() => void sendAction({ type: 'host:reset_room' })}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Nova partida com esta sala</span>
              </button>
            )}
          </div>

          <div className="mt-6">
            <TopThreePodium
              entries={podiumTeams.slice(0, 3).map((team) => ({
                id: team.id,
                rank: team.rank,
                name: team.name,
                score: team.score,
                correctCount: team.correctCount,
                highlightSelf: team.claimedByMe,
                subtitle: team.isHostTeam ? 'Equipe 6 · Mestre' : undefined,
              }))}
            />
          </div>

          <div className="mt-6">
            {renderLiveLeaderboard('Classificação Oficial (1º ao 8º lugar)')}
          </div>
        </div>
      )}

      {/* Host-Only Full-Screen Projector Mode */}
      {projectorMode && roomState.isHost && (
        <div
          className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
          role="dialog"
          aria-modal="true"
          aria-label={`Modo Projetor · Sala ${roomState.roomCode}`}
        >
          {/* Minimal Projector Header */}
          <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-6 py-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
            <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 font-mono text-sm font-bold tracking-wider text-sky-900 tabular-nums dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
                  <Monitor className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  <span>PIN {roomState.roomCode}</span>
                </span>

                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {roomState.phase === 'lobby'
                    ? `${roomState.teamsInOrder.filter((t) => t.connected).length}/8 equipes conectadas`
                    : roomState.phase === 'question' || roomState.phase === 'reveal'
                      ? `Rodada ${String(roomState.roundIndex + 1).padStart(2, '0')} de ${String(roomState.totalRounds).padStart(2, '0')} · ${roomState.answeredEligibleCount}/${roomState.eligibleTeamCount} responderam`
                      : roomState.phase === 'tiebreaker'
                        ? 'Desempate · Aproximação Numérica'
                        : 'Pódio Final'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {isActiveMatch && renderRankingButton()}

                {roomState.phase === 'lobby' && (
                  <button
                    type="button"
                    onClick={() => void sendAction({ type: 'host:start_game' })}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>Iniciar Quiz</span>
                  </button>
                )}

                {roomState.phase === 'reveal' && (
                  <button
                    type="button"
                    onClick={() => void sendAction({ type: 'host:next_round' })}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                  >
                    <span>
                      {roomState.roundIndex + 1 === roomState.totalRounds
                        ? 'Ver pódio final'
                        : 'Próxima afirmação'}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                {roomState.phase === 'finished' && (
                  <button
                    type="button"
                    onClick={() => void sendAction({ type: 'host:reset_room' })}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Nova partida</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={exitProjectorMode}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Minimize2 className="h-4 w-4" aria-hidden="true" />
                  <span>Sair do Projetor</span>
                </button>
              </div>
            </div>
          </header>

          {/* Projector Body */}
          <div className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col justify-center px-6 py-8 sm:px-10">
            {/* PROJECTOR LOBBY */}
            {roomState.phase === 'lobby' && (
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                    Entre pelo celular com o PIN ou QR Code
                  </p>
                  <p className="mt-2 font-mono text-5xl font-bold tracking-[0.2em] text-slate-900 tabular-nums sm:text-6xl dark:text-slate-50">
                    {roomState.roomCode}
                  </p>
                  <div className="mt-6 flex justify-center">
                    {qrDataUrl && (
                      <img
                        src={qrDataUrl}
                        alt={`QR Code ampliado da sala ${roomState.roomCode}`}
                        className="h-72 w-72 rounded-2xl border border-slate-200 bg-white p-3 sm:h-80 sm:w-80 dark:border-slate-700"
                      />
                    )}
                  </div>
                  <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
                    {roomState.settings.questionCount} afirmações · {roomState.settings.roundSeconds}s por rodada
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                    <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                      Equipes na sala
                    </h3>
                    <span className="font-mono text-base font-bold text-sky-700 tabular-nums dark:text-sky-400">
                      {roomState.teamsInOrder.filter((t) => t.connected).length}/8 conectadas
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    {roomState.teamsInOrder.map((team) => (
                      <div
                        key={team.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 ${
                          team.connected
                            ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/35'
                            : team.isHostTeam
                              ? 'border-sky-300 bg-sky-50/60 dark:border-sky-700 dark:bg-sky-950/30'
                              : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            Equipe {String(team.order).padStart(2, '0')}
                          </p>
                          <p className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                            {team.name}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-bold ${
                            team.connected
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : team.isHostTeam
                                ? 'text-sky-700 dark:text-sky-400'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {team.connected ? 'Pronta' : team.isHostTeam ? 'Mestre' : 'Aguardando'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* PROJECTOR QUESTION & REVEAL */}
            {(roomState.phase === 'question' || roomState.phase === 'reveal') &&
              roomState.currentQuestion && (
                <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-300">
                      <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                        Rodada {String(roomState.roundIndex + 1).padStart(2, '0')} /{' '}
                        {String(roomState.totalRounds).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{currentAxisInfo?.title}</span>
                      <span aria-hidden="true">·</span>
                      <span>{roomState.currentQuestion.focusLayer}</span>
                    </div>

                    {roomState.phase === 'question' && (
                      <div
                        className={`flex items-center gap-2 font-mono text-3xl font-bold tabular-nums sm:text-4xl ${
                          secondsLeft <= 7
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-sky-700 dark:text-sky-400'
                        }`}
                      >
                        <Clock className="h-7 w-7" aria-hidden="true" />
                        <span>{secondsLeft}s</span>
                      </div>
                    )}
                  </div>

                  {roomState.phase === 'question' && (
                    <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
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
                    className="mt-8 text-2xl font-semibold leading-snug text-slate-900 sm:text-4xl lg:text-[2.5rem] lg:leading-[1.22] dark:text-slate-50"
                    style={{ textWrap: 'balance' }}
                  >
                    &ldquo;{roomState.currentQuestion.statement}&rdquo;
                  </h3>

                  {/* Large Options Stage */}
                  <div className="mt-9 grid grid-cols-1 gap-5 sm:grid-cols-2">
                    {[true, false].map((optVal) => {
                      const isRevealed = roomState.phase === 'reveal';
                      const isRightOpt = roomState.currentQuestion?.isTrue === optVal;
                      const canClickHere =
                        roomState.phase === 'question' &&
                        myCanAnswer &&
                        !myTeam?.hasAnsweredCurrent;

                      const countForOption = roomState.teamsInOrder.filter(
                        (t) =>
                          (t.claimed || t.hasAnsweredCurrent) &&
                          (roomState.settings.hostParticipates || !t.isHostTeam) &&
                          t.currentChoice === optVal
                      ).length;

                      let boxClass = optVal
                        ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100'
                        : 'border-red-300 bg-red-50/70 text-red-950 dark:border-red-700 dark:bg-red-950/40 dark:text-red-100';

                      if (isRevealed) {
                        boxClass = isRightOpt
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/40 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-50'
                          : 'border-slate-200 bg-slate-50/50 text-slate-400 opacity-55 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500';
                      }

                      if (canClickHere) {
                        return (
                          <button
                            key={String(optVal)}
                            type="button"
                            onClick={() =>
                              void sendAction({ type: 'player:submit_answer', choice: optVal })
                            }
                            className={`flex min-h-[120px] items-center justify-center gap-4 rounded-2xl border p-6 text-2xl font-bold transition-colors sm:text-3xl ${
                              optVal
                                ? 'border-emerald-300 bg-emerald-50/75 text-emerald-950 hover:bg-emerald-600 hover:text-white dark:border-emerald-700 dark:bg-emerald-950/45 dark:text-emerald-100 dark:hover:bg-emerald-600'
                                : 'border-red-300 bg-red-50/75 text-red-950 hover:bg-red-600 hover:text-white dark:border-red-700 dark:bg-red-950/45 dark:text-red-100 dark:hover:bg-red-600'
                            }`}
                          >
                            {optVal ? (
                              <CheckCircle2 className="h-8 w-8 shrink-0" aria-hidden="true" />
                            ) : (
                              <XCircle className="h-8 w-8 shrink-0" aria-hidden="true" />
                            )}
                            <span>{optVal ? 'Verdadeiro' : 'Falso'}</span>
                          </button>
                        );
                      }

                      return (
                        <div
                          key={String(optVal)}
                          className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border p-6 text-2xl font-bold transition-colors sm:text-3xl ${boxClass}`}
                        >
                          <div className="flex items-center gap-3.5">
                            {optVal ? (
                              <CheckCircle2 className="h-8 w-8 shrink-0" aria-hidden="true" />
                            ) : (
                              <XCircle className="h-8 w-8 shrink-0" aria-hidden="true" />
                            )}
                            <span>{optVal ? 'Verdadeiro' : 'Falso'}</span>
                          </div>
                          {isRevealed && (
                            <span className="font-mono text-sm font-semibold opacity-80 tabular-nums">
                              {countForOption}{' '}
                              {countForOption === 1 ? 'equipe marcou' : 'equipes marcaram'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {roomState.phase === 'question' && (
                    <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5 text-sm dark:border-slate-800">
                      <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                        {roomState.answeredEligibleCount}/{roomState.eligibleTeamCount} equipes
                        responderam
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {myCanAnswer && myTeam?.hasAnsweredCurrent
                          ? 'Resposta da Equipe 6 registrada (oculta até o gabarito) · aguardando demais equipes...'
                          : 'O gabarito abre automaticamente quando todos responderem ou o tempo acabar'}
                      </span>
                    </div>
                  )}

                  {roomState.phase === 'reveal' && (
                    <div className="mt-8 space-y-5 border-t border-slate-100 pt-6 dark:border-slate-800">
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-800/60">
                        <p className="text-base font-bold text-slate-900 sm:text-lg dark:text-slate-50">
                          Gabarito:{' '}
                          {roomState.currentQuestion.isTrue ? 'Verdadeiro' : 'Falso'}
                        </p>
                        <p className="mt-2 text-base leading-relaxed text-slate-700 sm:text-lg dark:text-slate-200">
                          {roomState.currentQuestion.explanation}
                        </p>
                        <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                          Fonte: {roomState.currentQuestion.sourceLabel}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-wrap gap-2">
                          {roomState.teamsInOrder
                            .filter(
                              (t) =>
                                (t.claimed || t.hasAnsweredCurrent) &&
                                (roomState.settings.hostParticipates || !t.isHostTeam)
                            )
                            .map((t) => (
                              <span
                                key={t.id}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                                  t.lastRoundCorrect === true
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200'
                                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                <span>{t.name}</span>
                                <span className="font-mono tabular-nums">
                                  {t.lastRoundDelta > 0 ? `+${t.lastRoundDelta}` : '0'}
                                </span>
                              </span>
                            ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => void sendAction({ type: 'host:next_round' })}
                          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                        >
                          <span>
                            {roomState.roundIndex + 1 === roomState.totalRounds
                              ? 'Ver pódio final'
                              : 'Próxima afirmação'}
                          </span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* PROJECTOR TIEBREAKER */}
            {roomState.phase === 'tiebreaker' && roomState.tiebreaker && (
              <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-4 text-sm font-semibold text-amber-800 dark:border-slate-800 dark:text-amber-300">
                  <Scale className="h-5 w-5" aria-hidden="true" />
                  <span>Pergunta de Desempate · Aproximação Numérica</span>
                </div>
                <h3
                  className="mt-6 text-2xl font-semibold leading-snug text-slate-900 sm:text-3xl dark:text-slate-50"
                  style={{ textWrap: 'balance' }}
                >
                  {roomState.tiebreaker.prompt}
                </h3>

                <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                        className={`rounded-2xl border p-5 ${
                          isWinner
                            ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-600 dark:bg-emerald-950/35'
                            : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                            {t.name}
                          </span>
                          <span className="font-mono text-sm font-semibold text-slate-600 dark:text-slate-300">
                            {isWinner
                              ? 'Venceu (+1 pt)'
                              : submitted
                                ? 'Palpite salvo'
                                : 'Aguardando'}
                          </span>
                        </div>
                        {roomState.tiebreaker?.revealed && guess !== undefined && (
                          <p className="mt-2 font-mono text-base font-bold text-slate-800 tabular-nums dark:text-slate-100">
                            Palpite: {guess} {roomState.tiebreaker.unit}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {roomState.tiebreaker.revealed && (
                  <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 dark:border-emerald-800 dark:bg-emerald-950/35">
                    <p className="font-mono text-lg font-bold text-emerald-900 tabular-nums dark:text-emerald-200">
                      Valor oficial: {roomState.tiebreaker.correctValue} {roomState.tiebreaker.unit}
                    </p>
                    <p className="mt-2 text-base text-slate-700 dark:text-slate-200">
                      {roomState.tiebreaker.explanation}
                    </p>
                  </div>
                )}

                <div className="mt-7 flex justify-end border-t border-slate-100 pt-5 dark:border-slate-800">
                  {!roomState.tiebreaker.revealed ? (
                    <button
                      type="button"
                      disabled={roomState.tiebreaker.submittedTeamIds.length < 2}
                      onClick={() => void sendAction({ type: 'host:reveal_tiebreaker' })}
                      className="min-h-[46px] rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 dark:bg-sky-600 dark:hover:bg-sky-700 dark:disabled:bg-slate-800"
                    >
                      Revelar valor oficial e desempatar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void sendAction({ type: 'host:finish_tiebreaker' })}
                      className="min-h-[46px] rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-sky-700"
                    >
                      Ver classificação final
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* PROJECTOR FINAL PODIUM */}
            {roomState.phase === 'finished' && (
              <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-semibold text-sky-700 dark:text-sky-400">
                      Resultado Final · Sala {roomState.roomCode}
                    </p>
                    <h3 className="mt-1 text-3xl font-bold text-slate-900 sm:text-4xl dark:text-slate-50">
                      {podiumTeams[0]
                        ? `${podiumTeams[0].name} venceu com ${podiumTeams[0].score} pontos`
                        : 'Partida encerrada'}
                    </h3>
                  </div>

                  {roomState.tiedGroups.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        void sendAction({
                          type: 'host:start_tiebreaker',
                          targetTeamIds: roomState.tiedGroups[0].teamIds,
                        })
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 whitespace-nowrap shrink-0"
                    >
                      <Scale className="h-4 w-4" aria-hidden="true" />
                      <span>Iniciar desempate</span>
                    </button>
                  )}
                </div>

                <div className="mt-8">
                  <TopThreePodium
                    entries={podiumTeams.slice(0, 3).map((team) => ({
                      id: team.id,
                      rank: team.rank,
                      name: team.name,
                      score: team.score,
                      correctCount: team.correctCount,
                      highlightSelf: team.claimedByMe,
                      subtitle: team.isHostTeam ? 'Equipe 6 · Mestre' : undefined,
                    }))}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Ranking Modal of All Participants */}
      <LiveRankingModal
        isOpen={rankingOpen}
        onClose={() => setRankingOpen(false)}
        title={`Ranking · Sala ${roomState.roomCode}`}
        subtitle="Classificação em tempo real dos participantes (maior pontuação no topo)"
        entries={rankingModalEntries}
        showRoundDelta={roomState.phase === 'reveal'}
      />

      {/* Full-Screen QR Zoom Modal */}
      {qrZoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-label={`QR Code e PIN ampliados da sala ${roomState.roomCode}`}
          onClick={() => setQrZoomOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl sm:p-8 dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <span className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                Projetor · Entrada na Sala ao Vivo
              </span>
              <button
                type="button"
                onClick={() => setQrZoomOpen(false)}
                aria-label="Fechar QR Code"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50/70 px-5 py-4 dark:border-sky-800 dark:bg-sky-950/40">
              <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                PIN da sala
              </p>
              <p className="mt-1 font-mono text-4xl font-bold leading-tight tracking-[0.18em] text-slate-900 tabular-nums sm:text-5xl dark:text-slate-50">
                {roomState.roomCode}
              </p>
            </div>

            <div className="mt-5 flex justify-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR Code da sala ${roomState.roomCode}`}
                  className="h-72 w-72 rounded-xl border border-slate-200 bg-white p-3 sm:h-80 sm:w-80 dark:border-slate-700"
                />
              )}
            </div>
            <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
              Escaneie o QR Code ou digite o PIN ampliado acima para entrar ao vivo.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
