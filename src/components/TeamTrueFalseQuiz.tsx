import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Play,
  RotateCcw,
  Scale,
  Settings2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  QUIZ_AXES,
  TIEBREAKER_QUESTIONS,
  TRUE_FALSE_QUESTIONS,
  type TrueFalseQuestion,
} from '../data/logisticsData';
import { playFeedbackSound, triggerAnswerFeedback } from '../utils/feedbackEffects';
import { getDefaultQuizUrl, QrCodeSetupCard } from './QrCodeAccess';
import { TopThreePodium } from './TopThreePodium';

interface TeamConfig {
  id: string;
  name: string;
  isUserTeam: boolean;
}

type TeamPlayStyle = 'simultaneous' | 'turns';

const POINTS_PER_CORRECT = 10;
const TIEBREAKER_BONUS = 1;

const INITIAL_TEAMS: TeamConfig[] = [
  { id: 't1', name: 'Erisvando e Vanessa', isUserTeam: true },
  { id: 't2', name: 'Vitória e Isabelly', isUserTeam: false },
  { id: 't3', name: 'Fafá e João Carlos', isUserTeam: false },
  { id: 't4', name: 'Cecília e Nemésio', isUserTeam: false },
  { id: 't5', name: 'Jairo e Shailla', isUserTeam: false },
  { id: 't6', name: 'Brena e Wanderleia', isUserTeam: false },
  { id: 't7', name: 'Bruna e Layane', isUserTeam: false },
  { id: 't8', name: 'Sinara e Leandro', isUserTeam: false },
];

type RoundAnswers = Record<string, Record<string, boolean>>;

interface TeamTrueFalseQuizProps {
  qrUrl?: string;
  onOpenQrModal?: () => void;
}

export function TeamTrueFalseQuiz({
  qrUrl = getDefaultQuizUrl(),
  onOpenQrModal = () => {},
}: TeamTrueFalseQuizProps) {
  const [teams, setTeams] = useState<TeamConfig[]>(INITIAL_TEAMS);
  const [playStyle, setPlayStyle] = useState<TeamPlayStyle>('simultaneous');
  const [questionCount, setQuestionCount] = useState<8 | 16>(16);
  const [hideVotesUntilReveal, setHideVotesUntilReveal] = useState(true);
  const [phase, setPhase] = useState<'setup' | 'playing' | 'tiebreaker' | 'finished'>('setup');

  const [currentRoundIdx, setCurrentRoundIdx] = useState(0);
  const [answersByRound, setAnswersByRound] = useState<RoundAnswers>({});
  const [revealedRounds, setRevealedRounds] = useState<Record<string, boolean>>({});
  const [editingTeamVote, setEditingTeamVote] = useState<string | null>(null);

  // Tiebreaker state
  const [tiebreakerBonusPoints, setTiebreakerBonusPoints] = useState<Record<string, number>>({});
  const [tiebreakerQuestionIdx, setTiebreakerQuestionIdx] = useState(0);
  const [tiebreakerGuesses, setTiebreakerGuesses] = useState<Record<string, string>>({});
  const [tiebreakerTargetIds, setTiebreakerTargetIds] = useState<string[]>([]);
  const [tiebreakerRevealed, setTiebreakerRevealed] = useState(false);
  const [tiebreakerWinners, setTiebreakerWinners] = useState<string[]>([]);

  const playedFinishSoundRef = useRef(false);

  const matchQuestions: TrueFalseQuestion[] = useMemo(() => {
    return TRUE_FALSE_QUESTIONS.slice(0, questionCount);
  }, [questionCount]);

  const currentQuestion = matchQuestions[currentRoundIdx] ?? matchQuestions[0];
  const isCurrentRevealed = currentQuestion ? Boolean(revealedRounds[currentQuestion.id]) : false;
  const currentRoundVotes = currentQuestion ? answersByRound[currentQuestion.id] ?? {} : {};

  const activeTurnTeam = teams[currentRoundIdx % teams.length];

  useEffect(() => {
    if (phase === 'finished') {
      if (!playedFinishSoundRef.current) {
        playedFinishSoundRef.current = true;
        playFeedbackSound('podium');
      }
    } else {
      playedFinishSoundRef.current = false;
    }
  }, [phase]);

  const handleRenameTeam = (teamId: string, newName: string) => {
    setTeams((prev) =>
      prev.map((team) => (team.id === teamId ? { ...team, name: newName } : team))
    );
  };

  const handleSetUserTeam = (teamId: string) => {
    setTeams((prev) =>
      prev.map((team) => ({
        ...team,
        isUserTeam: team.id === teamId,
      }))
    );
  };

  const startMatch = () => {
    setTeams((prev) =>
      prev.map((team, idx) => ({
        ...team,
        name: team.name.trim() || (team.isUserTeam ? 'Minha Equipe' : `Equipe ${idx + 1}`),
      }))
    );
    setCurrentRoundIdx(0);
    setAnswersByRound({});
    setRevealedRounds({});
    setEditingTeamVote(null);
    setTiebreakerBonusPoints({});
    setTiebreakerQuestionIdx(0);
    setTiebreakerGuesses({});
    setTiebreakerTargetIds([]);
    setTiebreakerRevealed(false);
    setTiebreakerWinners([]);
    setPhase('playing');
  };

  const resetToSetup = () => {
    setCurrentRoundIdx(0);
    setAnswersByRound({});
    setRevealedRounds({});
    setEditingTeamVote(null);
    setTiebreakerBonusPoints({});
    setTiebreakerQuestionIdx(0);
    setTiebreakerGuesses({});
    setTiebreakerTargetIds([]);
    setTiebreakerRevealed(false);
    setTiebreakerWinners([]);
    setPhase('setup');
  };

  const handleRecordSimultaneousVote = (teamId: string, choice: boolean) => {
    if (!currentQuestion || isCurrentRevealed) return;
    setAnswersByRound((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        ...(prev[currentQuestion.id] ?? {}),
        [teamId]: choice,
      },
    }));
    setEditingTeamVote(null);
  };

  const handleRecordTurnVote = (choice: boolean) => {
    if (!currentQuestion || isCurrentRevealed || !activeTurnTeam) return;
    setAnswersByRound((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        [activeTurnTeam.id]: choice,
      },
    }));
    setRevealedRounds((prev) => ({
      ...prev,
      [currentQuestion.id]: true,
    }));
    triggerAnswerFeedback(choice === currentQuestion.isTrue);
  };

  const handleRevealRound = () => {
    if (!currentQuestion) return;
    setRevealedRounds((prev) => ({
      ...prev,
      [currentQuestion.id]: true,
    }));
    setEditingTeamVote(null);
    const userTeam = teams.find((t) => t.isUserTeam);
    const userVote = userTeam ? currentRoundVotes[userTeam.id] : undefined;
    const isRoundSuccess =
      userVote !== undefined
        ? userVote === currentQuestion.isTrue
        : teams.some((t) => currentRoundVotes[t.id] === currentQuestion.isTrue);
    triggerAnswerFeedback(isRoundSuccess);
  };

  // Compute live scoreboard across all revealed rounds + tiebreaker bonuses
  const leaderboard = useMemo(() => {
    const stats = teams.map((team, originalIndex) => {
      let correctAnswers = 0;
      let answered = 0;

      matchQuestions.forEach((q) => {
        if (!revealedRounds[q.id]) return;
        const vote = answersByRound[q.id]?.[team.id];
        if (vote !== undefined) {
          answered += 1;
          if (vote === q.isTrue) {
            correctAnswers += 1;
          }
        }
      });

      const bonus = tiebreakerBonusPoints[team.id] ?? 0;
      const points = correctAnswers * POINTS_PER_CORRECT + bonus;
      const accuracy = answered > 0 ? Math.round((correctAnswers / answered) * 100) : 0;

      return {
        ...team,
        originalIndex,
        correctAnswers,
        bonus,
        points,
        answered,
        accuracy,
      };
    });

    const sorted = [...stats].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.correctAnswers !== a.correctAnswers) return b.correctAnswers - a.correctAnswers;
      if (a.isUserTeam !== b.isUserTeam) return a.isUserTeam ? -1 : 1;
      return a.originalIndex - b.originalIndex;
    });

    return sorted.map((entry, idx) => {
      let rank = 1;
      if (idx > 0) {
        const prev = sorted[idx - 1];
        if (entry.points === prev.points) {
          for (let k = idx - 1; k >= 0; k--) {
            if (sorted[k].points === entry.points) {
              rank = k + 1;
            } else {
              break;
            }
          }
        } else {
          rank = idx + 1;
        }
      }
      return { ...entry, rank };
    });
  }, [teams, matchQuestions, revealedRounds, answersByRound, tiebreakerBonusPoints]);

  // Detect any tied groups in the current standings
  const tiedGroups = useMemo(() => {
    const groupsByPoints = new Map<number, typeof leaderboard>();
    leaderboard.forEach((team) => {
      const existing = groupsByPoints.get(team.points) ?? [];
      existing.push(team);
      groupsByPoints.set(team.points, existing);
    });

    const ties: { rank: number; points: number; teams: typeof leaderboard }[] = [];
    groupsByPoints.forEach((group, pts) => {
      if (group.length > 1) {
        ties.push({
          rank: group[0].rank,
          points: pts,
          teams: group,
        });
      }
    });

    return ties.sort((a, b) => a.rank - b.rank);
  }, [leaderboard]);

  const startTiebreakerForGroup = (teamIds: string[]) => {
    setTiebreakerTargetIds(teamIds);
    const initialGuesses: Record<string, string> = {};
    teamIds.forEach((id) => {
      initialGuesses[id] = '';
    });
    setTiebreakerGuesses(initialGuesses);
    setTiebreakerRevealed(false);
    setTiebreakerWinners([]);
    setPhase('tiebreaker');
  };

  const handleNextRound = () => {
    setEditingTeamVote(null);
    if (currentRoundIdx + 1 < matchQuestions.length) {
      setCurrentRoundIdx((prev) => prev + 1);
    } else {
      setPhase('finished');
    }
  };

  const currentTiebreakerQuestion =
    TIEBREAKER_QUESTIONS[tiebreakerQuestionIdx % TIEBREAKER_QUESTIONS.length];

  const tiedTeamsInModal = useMemo(
    () => teams.filter((t) => tiebreakerTargetIds.includes(t.id)),
    [teams, tiebreakerTargetIds]
  );

  const allTiebreakerFilled = tiedTeamsInModal.every((team) => {
    const raw = (tiebreakerGuesses[team.id] ?? '').replace(',', '.').trim();
    return raw !== '' && !Number.isNaN(Number(raw));
  });

  const handleEvaluateTiebreaker = () => {
    if (!allTiebreakerFilled || tiebreakerRevealed) return;

    const target = currentTiebreakerQuestion.correctValue;
    let minDiff = Infinity;
    const diffs: Record<string, number> = {};

    tiedTeamsInModal.forEach((team) => {
      const val = Number((tiebreakerGuesses[team.id] ?? '0').replace(',', '.'));
      const diff = Math.abs(val - target);
      diffs[team.id] = diff;
      if (diff < minDiff) {
        minDiff = diff;
      }
    });

    const winners = tiedTeamsInModal
      .filter((team) => Math.abs(diffs[team.id] - minDiff) < 1e-9)
      .map((team) => team.id);

    setTiebreakerBonusPoints((prev) => {
      const updated = { ...prev };
      winners.forEach((winnerId) => {
        updated[winnerId] = (updated[winnerId] ?? 0) + TIEBREAKER_BONUS;
      });
      return updated;
    });

    setTiebreakerWinners(winners);
    setTiebreakerRevealed(true);
    triggerAnswerFeedback(true);
  };

  const handleNextTiebreakerOrFinish = () => {
    setTiebreakerQuestionIdx((prev) => (prev + 1) % TIEBREAKER_QUESTIONS.length);
    setTiebreakerRevealed(false);
    setTiebreakerWinners([]);
    setPhase('finished');
  };

  const userTeamStanding = leaderboard.find((t) => t.isUserTeam) ?? leaderboard[0];
  const topScore = leaderboard[0]?.points ?? 0;
  const champions = leaderboard.filter((t) => t.points === topScore);

  const votedCountThisRound = Object.keys(currentRoundVotes).length;
  const revealedTotal = Object.values(revealedRounds).filter(Boolean).length;
  const currentAxisInfo = QUIZ_AXES.find((a) => a.id === currentQuestion?.axis);

  // SETUP SCREEN
  if (phase === 'setup') {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between dark:border-slate-800">
          <div>
            <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
              Competição em Sala ou Apresentação · 8 Equipes
            </p>
            <h3 className="mt-1.5 text-xl font-semibold text-slate-900 sm:text-2xl dark:text-slate-50">
              Configure as 8 equipes participantes (incluindo a sua)
            </h3>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Cada acerto soma{' '}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                10 pontos
              </strong>
              . Caso haja empate ao final das rodadas, o sistema libera uma{' '}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                pergunta de desempate
              </strong>{' '}
              numérica com dados reais (+1 ponto de critério de desempate).
            </p>
          </div>

          <button
            type="button"
            onClick={startMatch}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Iniciar Quiz</span>
          </button>
        </div>

        {/* 8 Teams Editable Grid */}
        <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Users className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>As 8 equipes da partida</span>
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Clique em &ldquo;Marcar como minha&rdquo; para destacar sua equipe no placar
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {teams.map((team, idx) => (
              <div
                key={team.id}
                className={`rounded-xl border p-3.5 transition-colors ${
                  team.isUserTeam
                    ? 'border-sky-400 bg-sky-50/50 dark:border-sky-600 dark:bg-sky-950/35'
                    : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                    Equipe {String(idx + 1).padStart(2, '0')}
                    {team.isUserTeam ? ' · Sua equipe' : ''}
                  </span>

                  {!team.isUserTeam && (
                    <button
                      type="button"
                      onClick={() => handleSetUserTeam(team.id)}
                      className="text-[11px] font-semibold text-sky-700 hover:underline whitespace-nowrap shrink-0 dark:text-sky-400"
                    >
                      Marcar como minha
                    </button>
                  )}
                </div>

                <label htmlFor={`team-name-${team.id}`} className="sr-only">
                  Nome da equipe {idx + 1}
                </label>
                <input
                  id={`team-name-${team.id}`}
                  type="text"
                  maxLength={40}
                  value={team.name}
                  onChange={(e) => handleRenameTeam(team.id, e.target.value)}
                  placeholder={`Equipe ${idx + 1}`}
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Match Rules */}
        <div className="mt-8 grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 lg:grid-cols-12 dark:border-slate-800">
          <div className="lg:col-span-6">
            <span className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Settings2 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <span>Dinâmica de resposta</span>
            </span>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPlayStyle('simultaneous')}
                className={`flex flex-col rounded-xl border p-3.5 text-left transition-colors ${
                  playStyle === 'simultaneous'
                    ? 'border-sky-600 bg-sky-50/60 dark:border-sky-500 dark:bg-sky-950/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700'
                }`}
              >
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Todas as 8 equipes juntas
                </span>
                <span className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Todas escolhem V ou F na mesma afirmação (+10 pts por acerto).
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPlayStyle('turns')}
                className={`flex flex-col rounded-xl border p-3.5 text-left transition-colors ${
                  playStyle === 'turns'
                    ? 'border-sky-600 bg-sky-50/60 dark:border-sky-500 dark:bg-sky-950/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700'
                }`}
              >
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Revezamento (1 por vez)
                </span>
                <span className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Cada afirmação vai para uma equipe da fila (da Equipe 01 à Equipe 08).
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-3">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Total de afirmações
            </span>
            <div className="mt-2.5 flex gap-2">
              {([8, 16] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setQuestionCount(cnt)}
                  className={`flex-1 min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors tabular-nums ${
                    questionCount === cnt
                      ? 'border-sky-600 bg-sky-50/60 text-sky-900 dark:border-sky-500 dark:bg-sky-950/40 dark:text-sky-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cnt} afirmações
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {playStyle === 'turns'
                ? questionCount === 8
                  ? '1 afirmação exclusiva por equipe (máx. 10 pts).'
                  : '2 afirmações por equipe (máx. 20 pts).'
                : `Pontuação máxima regular: ${questionCount * POINTS_PER_CORRECT} pontos.`}
            </p>
          </div>

          <div className="lg:col-span-3">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Privacidade em tela
            </span>
            <button
              type="button"
              onClick={() => setHideVotesUntilReveal((prev) => !prev)}
              disabled={playStyle === 'turns'}
              className={`mt-2.5 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                hideVotesUntilReveal
                  ? 'border-sky-600 bg-sky-50/60 text-sky-900 dark:border-sky-500 dark:bg-sky-950/40 dark:text-sky-200'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <span>
                {hideVotesUntilReveal ? 'Ocultar palpites até revelar' : 'Mostrar palpites ao vivo'}
              </span>
              {hideVotesUntilReveal ? (
                <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Evita que as próximas equipes copiem a resposta no projetor.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end border-t border-slate-100 pt-5 dark:border-slate-800">
          <button
            type="button"
            onClick={startMatch}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Iniciar Quiz</span>
          </button>
        </div>

        <QrCodeSetupCard url={qrUrl} onOpenProjector={onOpenQrModal} />
      </div>
    );
  }

  // TIEBREAKER SCREEN
  if (phase === 'tiebreaker') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                Rodada de Desempate · Aproximação Numérica
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Desafio {(tiebreakerQuestionIdx % TIEBREAKER_QUESTIONS.length) + 1}/
                {TIEBREAKER_QUESTIONS.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPhase('finished')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-white"
            >
              Voltar ao placar
            </button>
          </div>

          <h3
            className="mt-6 text-lg font-semibold leading-snug text-slate-900 sm:text-xl dark:text-slate-50"
            style={{ textWrap: 'balance' }}
          >
            {currentTiebreakerQuestion.prompt}
          </h3>

          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Cada equipe empatada informa seu palpite numérico ({currentTiebreakerQuestion.unit}). A
            equipe que chegar mais perto do dado oficial ganha{' '}
            <strong className="font-semibold text-slate-800 dark:text-slate-200">
              +{TIEBREAKER_BONUS} ponto
            </strong>{' '}
            para desempatar a posição.
          </p>

          {/* Tied Teams Input Grid */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {tiedTeamsInModal.map((team) => {
              const rawVal = tiebreakerGuesses[team.id] ?? '';
              const numVal = Number(rawVal.replace(',', '.'));
              const diff =
                tiebreakerRevealed && !Number.isNaN(numVal)
                  ? Math.abs(numVal - currentTiebreakerQuestion.correctValue)
                  : null;
              const isWinner = tiebreakerRevealed && tiebreakerWinners.includes(team.id);

              return (
                <div
                  key={team.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    isWinner
                      ? 'border-emerald-400 bg-emerald-50/60 dark:border-emerald-600 dark:bg-emerald-950/35'
                      : team.isUserTeam
                        ? 'border-sky-300 bg-sky-50/40 dark:border-sky-700 dark:bg-sky-950/30'
                        : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {team.name}
                      </p>
                      {team.isUserTeam && (
                        <p className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                          Sua equipe
                        </p>
                      )}
                    </div>

                    {isWinner && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Mais próxima (+{TIEBREAKER_BONUS} pt)</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <label htmlFor={`tb-guess-${team.id}`} className="sr-only">
                      Palpite de {team.name}
                    </label>
                    <input
                      id={`tb-guess-${team.id}`}
                      type="number"
                      step={currentTiebreakerQuestion.step}
                      disabled={tiebreakerRevealed}
                      value={rawVal}
                      onChange={(e) =>
                        setTiebreakerGuesses((prev) => ({
                          ...prev,
                          [team.id]: e.target.value,
                        }))
                      }
                      placeholder="Digite o valor"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800"
                    />
                    <span className="shrink-0 font-mono text-xs font-medium text-slate-600 dark:text-slate-400">
                      {currentTiebreakerQuestion.unit}
                    </span>
                  </div>

                  {diff !== null && (
                    <p className="mt-2 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                      Distância do gabarito: {diff.toFixed(currentTiebreakerQuestion.step < 1 ? 1 : 0)}{' '}
                      {currentTiebreakerQuestion.unit}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {tiebreakerRevealed && (
            <div
              className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 dark:border-emerald-800 dark:bg-emerald-950/30"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span className="font-mono text-sm font-semibold text-emerald-900 tabular-nums dark:text-emerald-200">
                  Valor oficial: {String(currentTiebreakerQuestion.correctValue).replace('.', ',')}{' '}
                  {currentTiebreakerQuestion.unit}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {currentTiebreakerQuestion.explanation}
              </p>
              <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                Fonte: {currentTiebreakerQuestion.sourceLabel}
              </p>
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Equipes disputando o desempate: {tiedTeamsInModal.map((t) => t.name).join(', ')}
            </span>

            {!tiebreakerRevealed ? (
              <button
                type="button"
                disabled={!allTiebreakerFilled}
                onClick={handleEvaluateTiebreaker}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-700 dark:disabled:bg-slate-800"
              >
                <span>Revelar valor oficial e desempatar</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5">
                {tiebreakerWinners.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setTiebreakerQuestionIdx((prev) => (prev + 1) % TIEBREAKER_QUESTIONS.length);
                      const reset: Record<string, string> = {};
                      tiebreakerWinners.forEach((id) => {
                        reset[id] = '';
                      });
                      setTiebreakerTargetIds(tiebreakerWinners);
                      setTiebreakerGuesses(reset);
                      setTiebreakerRevealed(false);
                      setTiebreakerWinners([]);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <span>Novo desempate entre vencedoras</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNextTiebreakerOrFinish}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
                >
                  <span>Atualizar classificação final</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Live Scoreboard Sidebar */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Placar atualizado
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">Desempate</span>
          </div>
          <ol className="mt-4 space-y-2">
            {leaderboard.map((team) => {
              const inTie = tiebreakerTargetIds.includes(team.id);
              return (
                <li
                  key={team.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                    inTie
                      ? 'border-amber-300 bg-amber-50/70 dark:border-amber-600 dark:bg-amber-950/35'
                      : team.isUserTeam
                        ? 'border-sky-300 bg-sky-50/70 dark:border-sky-700 dark:bg-sky-950/35'
                        : 'border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums w-5 shrink-0 dark:text-slate-400">
                      {team.rank}º
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {team.name}
                      </p>
                      {team.isUserTeam && (
                        <p className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                          Sua equipe
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {team.points}
                    </span>
                    <span className="ml-1 text-[11px] text-slate-500 dark:text-slate-400">pts</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    );
  }

  // FINISHED PODIUM SCREEN
  if (phase === 'finished') {
    const podiumEntries = leaderboard.slice(0, 3).map((t) => ({
      id: t.id,
      rank: t.rank,
      name: t.name,
      score: t.points,
      correctCount: t.correctAnswers,
      highlightSelf: t.isUserTeam,
    }));

    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        {/* Tie Alert & One-Click Tiebreaker Trigger */}
        {tiedGroups.length > 0 && (
          <div className="mb-8 rounded-xl border border-amber-300 bg-amber-50/70 p-5 dark:border-amber-700/80 dark:bg-amber-950/35">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tiedGroups[0].rank === 1
                      ? `Empate na liderança (${tiedGroups[0].points} pts)!`
                      : `Empate detectado no ${tiedGroups[0].rank}º lugar (${tiedGroups[0].points} pts)`}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    Equipes empatadas:{' '}
                    <strong className="font-semibold text-slate-900 dark:text-slate-100">
                      {tiedGroups[0].teams.map((t) => t.name).join(', ')}
                    </strong>
                    . Use a pergunta de desempate para definir a colocação oficial.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  startTiebreakerForGroup(tiedGroups[0].teams.map((t) => t.id))
                }
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-amber-600 dark:hover:bg-amber-700"
              >
                <Scale className="h-4 w-4" aria-hidden="true" />
                <span>Responder pergunta de desempate</span>
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 border-b border-slate-200 pb-8 lg:grid-cols-12 lg:items-center dark:border-slate-800">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
              Encerramento · Resultado das 8 Equipes
            </p>
            <h3 className="mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl dark:text-slate-50">
              {champions.length === 1
                ? `${champions[0].name} venceu com ${champions[0].points} pontos`
                : `Empate no 1º lugar (${champions.map((c) => c.name).join(', ')}) com ${topScore} pontos`}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {userTeamStanding && (
                <>
                  Sua equipe (
                  <strong className="font-semibold text-slate-900 dark:text-slate-100">
                    {userTeamStanding.name}
                  </strong>
                  ) terminou em{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {userTeamStanding.rank}º lugar
                  </strong>{' '}
                  com{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {userTeamStanding.points} pontos
                  </strong>{' '}
                  ({userTeamStanding.correctAnswers}{' '}
                  {userTeamStanding.correctAnswers === 1 ? 'acerto' : 'acertos'} ·{' '}
                  {userTeamStanding.accuracy}% de aproveitamento).
                </>
              )}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={startMatch}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Jogar novamente com as mesmas equipes</span>
              </button>
              <button
                type="button"
                onClick={resetToSetup}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                <span>Editar equipes ou formato</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/70">
              <span className="text-xs text-slate-500 dark:text-slate-400">Sua equipe</span>
              <p className="mt-1 truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                {userTeamStanding?.name}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                {userTeamStanding?.rank}º lugar · {userTeamStanding?.points} pts
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/70">
              <span className="text-xs text-slate-500 dark:text-slate-400">Pontuação</span>
              <p className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                {POINTS_PER_CORRECT} pts / acerto
              </p>
              <p className="mt-1 font-mono text-sm font-medium text-slate-600 tabular-nums dark:text-slate-300">
                {matchQuestions.length} afirmações ·{' '}
                {playStyle === 'simultaneous' ? 'Simultâneo' : 'Revezamento'}
              </p>
            </div>
          </div>
        </div>

        {/* Visual Top 3 Podium */}
        <div className="mt-8">
          <TopThreePodium entries={podiumEntries} />
        </div>

        {/* Full 8-Team Classification Table */}
        <div className="mt-8">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Classificação final das 8 equipes
              </h4>
            </div>
            {tiedGroups.length > 1 && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {tiedGroups.length} empates detectados na tabela
              </span>
            )}
          </div>

          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <th className="px-4 py-3">Posição</th>
                  <th className="px-4 py-3">Equipe</th>
                  <th className="px-4 py-3 text-right">Acertos V/F</th>
                  <th className="px-4 py-3 text-right">Desempate</th>
                  <th className="px-4 py-3 text-right">Pontuação Total</th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {leaderboard.map((row) => {
                  const groupForRow = tiedGroups.find((g) => g.points === row.points);
                  return (
                    <tr
                      key={row.id}
                      className={
                        row.isUserTeam
                          ? 'bg-sky-50/70 dark:bg-sky-950/35'
                          : 'bg-white dark:bg-slate-900'
                      }
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {row.rank}º
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.name}
                        </span>
                        {row.isUserTeam && (
                          <span className="ml-2 text-xs font-medium text-sky-700 dark:text-sky-400">
                            · Sua equipe
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums dark:text-slate-300">
                        {row.correctAnswers}/{row.answered} ({row.accuracy}%)
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums dark:text-slate-300">
                        {row.bonus > 0 ? `+${row.bonus}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {row.points} pts
                      </td>
                      <td className="px-4 py-3 text-right">
                        {groupForRow ? (
                          <button
                            type="button"
                            onClick={() =>
                              startTiebreakerForGroup(groupForRow.teams.map((t) => t.id))
                            }
                            className="text-xs font-semibold text-amber-700 hover:underline whitespace-nowrap shrink-0 dark:text-amber-400"
                          >
                            Desempatar
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            Definido
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Statement Gabarito Summary */}
        <div className="mt-8 border-t border-slate-200 pt-8 dark:border-slate-800">
          <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Revisão das {matchQuestions.length} afirmações
          </h4>
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {matchQuestions.map((q, idx) => (
              <article key={q.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                    #{String(idx + 1).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      q.isTrue
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {q.isTrue ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {q.isTrue ? 'Verdadeiro' : 'Falso'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400">{q.sourceLabel}</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {q.statement}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {q.explanation}
                </p>
              </article>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // PLAYING SCREEN
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Main Interactive Round Stage (8 cols) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
        {/* Top Metadata Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              Afirmação {String(currentRoundIdx + 1).padStart(2, '0')} de{' '}
              {String(matchQuestions.length).padStart(2, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{currentAxisInfo?.title}</span>
            <span aria-hidden="true">·</span>
            <span>{currentQuestion.focusLayer}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">
              +{POINTS_PER_CORRECT} pts
            </span>
          </div>

          <button
            type="button"
            onClick={resetToSetup}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-white"
          >
            Alterar equipes
          </button>
        </div>

        {/* Turn Indicator when in turn-based mode */}
        {playStyle === 'turns' && activeTurnTeam && (
          <div
            className={`mt-5 flex items-center justify-between rounded-xl border px-4 py-3 ${
              activeTurnTeam.isUserTeam
                ? 'border-sky-300 bg-sky-50/70 dark:border-sky-700 dark:bg-sky-950/35'
                : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70'
            }`}
          >
            <div className="text-sm">
              <span className="text-slate-600 dark:text-slate-300">Vez de responder: </span>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {activeTurnTeam.name}
              </strong>
              {activeTurnTeam.isUserTeam && (
                <span className="ml-2 text-xs font-semibold text-sky-700 dark:text-sky-400">
                  · Sua equipe
                </span>
              )}
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              Turno {(currentRoundIdx % 8) + 1}/8
            </span>
          </div>
        )}

        {/* Statement Prompt */}
        <h3
          className="mt-6 text-lg font-semibold leading-snug text-slate-900 sm:text-xl dark:text-slate-50"
          style={{ textWrap: 'balance' }}
        >
          &ldquo;{currentQuestion.statement}&rdquo;
        </h3>

        {/* Answer Area */}
        {playStyle === 'simultaneous' ? (
          <div className="mt-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Respostas das 8 equipes ({votedCountThisRound}/8 registradas)
              </span>

              {!isCurrentRevealed && (
                <button
                  type="button"
                  onClick={() => setHideVotesUntilReveal((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-white"
                >
                  {hideVotesUntilReveal ? (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mostrar palpites</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ocultar palpites</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {teams.map((team, idx) => {
                const vote = currentRoundVotes[team.id];
                const hasVoted = vote !== undefined;
                const isEditingThis = editingTeamVote === team.id;
                const isMasked =
                  hideVotesUntilReveal && !isCurrentRevealed && hasVoted && !isEditingThis;
                const teamCorrect = isCurrentRevealed && hasVoted && vote === currentQuestion.isTrue;
                const teamWrong = isCurrentRevealed && hasVoted && vote !== currentQuestion.isTrue;

                let cardClass = team.isUserTeam
                  ? 'border-sky-300 bg-sky-50/40 dark:border-sky-700 dark:bg-sky-950/30'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

                if (teamCorrect) {
                  cardClass =
                    'border-emerald-400 bg-emerald-50/60 dark:border-emerald-700 dark:bg-emerald-950/35';
                } else if (teamWrong) {
                  cardClass =
                    'border-red-300 bg-red-50/50 dark:border-red-800 dark:bg-red-950/35';
                }

                return (
                  <div
                    key={team.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${cardClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {team.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Equipe {String(idx + 1).padStart(2, '0')}
                          {team.isUserTeam ? ' · Sua equipe' : ''}
                        </p>
                      </div>

                      {isCurrentRevealed && (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold ${
                            teamCorrect
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : teamWrong
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {teamCorrect ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              <span>+{POINTS_PER_CORRECT} pts</span>
                            </>
                          ) : teamWrong ? (
                            <>
                              <XCircle className="h-4 w-4" aria-hidden="true" />
                              <span>0 pt</span>
                            </>
                          ) : (
                            <span>Não respondeu</span>
                          )}
                        </span>
                      )}
                    </div>

                    {isMasked ? (
                      <div className="flex min-h-[40px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                          <Lock className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                          <span>Palpite oculto salvo</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingTeamVote(team.id)}
                          className="font-semibold text-sky-700 hover:underline whitespace-nowrap shrink-0 dark:text-sky-400"
                        >
                          Alterar
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isCurrentRevealed}
                          onClick={() => handleRecordSimultaneousVote(team.id, true)}
                          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            vote === true
                              ? isCurrentRevealed
                                ? currentQuestion.isTrue
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-red-600 bg-red-600 text-white'
                                : 'border-sky-600 bg-sky-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Verdadeiro</span>
                        </button>

                        <button
                          type="button"
                          disabled={isCurrentRevealed}
                          onClick={() => handleRecordSimultaneousVote(team.id, false)}
                          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            vote === false
                              ? isCurrentRevealed
                                ? !currentQuestion.isTrue
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-red-600 bg-red-600 text-white'
                                : 'border-sky-600 bg-sky-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Falso</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Turn-based Big Verdadeiro / Falso Buttons */
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { value: true, label: 'Verdadeiro', icon: CheckCircle2 },
              { value: false, label: 'Falso', icon: XCircle },
            ].map((btn) => {
              const IconComp = btn.icon;
              const teamVote = activeTurnTeam ? currentRoundVotes[activeTurnTeam.id] : undefined;
              const isChosen = teamVote === btn.value;
              const isRightValue = currentQuestion.isTrue === btn.value;

              let btnStyle =
                'border-slate-200 bg-white text-slate-800 hover:border-sky-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-sky-500 dark:hover:bg-slate-700';
              if (isCurrentRevealed) {
                if (isRightValue) {
                  btnStyle =
                    'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/45 dark:text-emerald-200';
                } else if (isChosen && !isRightValue) {
                  btnStyle =
                    'border-red-500 bg-red-50 text-red-900 dark:border-red-500 dark:bg-red-950/45 dark:text-red-200';
                } else {
                  btnStyle =
                    'border-slate-200 bg-slate-50 text-slate-400 opacity-75 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500';
                }
              }

              return (
                <button
                  key={btn.label}
                  type="button"
                  disabled={isCurrentRevealed}
                  onClick={() => handleRecordTurnVote(btn.value)}
                  className={`flex min-h-[68px] items-center justify-center gap-3 rounded-xl border p-4 text-base font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${btnStyle}`}
                >
                  <IconComp className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Revealed Answer Explanation + Quem acertou */}
        {isCurrentRevealed && (
          <div
            className={`mt-6 rounded-xl border p-5 ${
              currentQuestion.isTrue
                ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30'
                : 'border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/30'
            }`}
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-2">
              {currentQuestion.isTrue ? (
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <XCircle
                  className="h-5 w-5 shrink-0 text-red-700 dark:text-red-400"
                  aria-hidden="true"
                />
              )}
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gabarito: {currentQuestion.isTrue ? 'Verdadeiro' : 'Falso'}
              </span>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {currentQuestion.explanation}
            </p>
            <p className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-400">
              Fonte: {currentQuestion.sourceLabel}
            </p>

            {(() => {
              const roundWinners = teams.filter(
                (team) => currentRoundVotes[team.id] === currentQuestion.isTrue
              );
              const roundMissed = teams.filter(
                (team) =>
                  currentRoundVotes[team.id] !== undefined &&
                  currentRoundVotes[team.id] !== currentQuestion.isTrue
              );

              return (
                <div className="mt-4 border-t border-slate-200/80 pt-3.5 text-xs dark:border-slate-700/80">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Quem acertou nesta rodada
                    </span>
                    <span className="font-mono text-slate-600 tabular-nums dark:text-slate-300">
                      {roundWinners.length}{' '}
                      {roundWinners.length === 1 ? 'equipe acertou' : 'equipes acertaram'}
                    </span>
                  </div>

                  {roundWinners.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {roundWinners.map((t) => (
                        <span
                          key={t.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200"
                        >
                          <CheckCircle2
                            className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                          <span>{t.name}</span>
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                            +{POINTS_PER_CORRECT}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-slate-600 dark:text-slate-400">
                      Nenhuma equipe acertou esta afirmação.
                    </p>
                  )}

                  {roundMissed.length > 0 && (
                    <p className="mt-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Erraram:{' '}
                      </span>
                      {roundMissed.map((t) => t.name).join(', ')}
                    </p>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* Action Bar */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
          <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {revealedTotal}/{matchQuestions.length} rodadas pontuadas
          </span>

          <div className="flex items-center gap-3">
            {playStyle === 'simultaneous' && !isCurrentRevealed && (
              <button
                type="button"
                disabled={votedCountThisRound === 0}
                onClick={handleRevealRound}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-700 dark:disabled:bg-slate-800"
              >
                <span>Revelar gabarito e pontuar ({votedCountThisRound}/8)</span>
              </button>
            )}

            {isCurrentRevealed && (
              <button
                type="button"
                onClick={handleNextRound}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
              >
                <span>
                  {currentRoundIdx + 1 === matchQuestions.length
                    ? 'Ver classificação final'
                    : 'Próxima afirmação'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Live Scoreboard for all 8 Teams (4 cols) */}
      <aside className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Placar ao vivo (8 equipes)
          </h3>
          <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Rodada {currentRoundIdx + 1}/{matchQuestions.length}
          </span>
        </div>

        <ol className="mt-4 space-y-2">
          {leaderboard.map((team) => (
            <li
              key={team.id}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                team.isUserTeam
                  ? 'border-sky-300 bg-sky-50/70 dark:border-sky-700 dark:bg-sky-950/35'
                  : 'border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums w-5 shrink-0 dark:text-slate-400">
                  {team.rank}º
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {team.name}
                  </p>
                  {team.isUserTeam && (
                    <p className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                      Sua equipe
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0 text-right font-mono tabular-nums">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {team.points}
                </span>
                <span className="ml-1 text-[11px] text-slate-500 dark:text-slate-400">pts</span>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Cada acerto vale{' '}
          <strong className="font-semibold text-slate-700 dark:text-slate-200">
            {POINTS_PER_CORRECT} pontos
          </strong>
          . Em caso de empate ao final, o sistema libera uma pergunta numérica de desempate (+
          {TIEBREAKER_BONUS} pt).
        </div>
      </aside>
    </div>
  );
}
