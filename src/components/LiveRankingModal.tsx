import { useEffect } from 'react';
import { Crown, Radio, Trophy, X } from 'lucide-react';

export interface RankingEntry {
  id: string;
  rank: number;
  name: string;
  score: number;
  correctCount?: number;
  subtitle?: string;
  isSelf?: boolean;
  isHostTeam?: boolean;
  isOnline?: boolean;
  isParticipating?: boolean;
  roundDelta?: number;
}

interface LiveRankingModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  entries: RankingEntry[];
  showRoundDelta?: boolean;
}

export function LiveRankingModal({
  isOpen,
  onClose,
  title = 'Ranking dos participantes',
  subtitle = 'Classificação em tempo real com a maior pontuação no topo',
  entries,
  showRoundDelta = false,
}: LiveRankingModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const participating = entries.filter((item) => item.isParticipating !== false);
  const waiting = entries.filter((item) => item.isParticipating === false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ranking-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
              <Trophy className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="ranking-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {title}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ranking"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-4">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {participating.length}{' '}
              {participating.length === 1 ? 'participante ativo' : 'participantes ativos'}
            </span>
            <span className="font-mono tabular-nums">Pontuação</span>
          </div>

          {participating.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
              Nenhuma equipe entrou na partida ainda.
            </div>
          ) : (
            <ol className="space-y-2">
              {participating.map((team, idx) => {
                const isLeader = team.rank === 1 && team.score > 0;
                const displayRank = team.rank > 0 ? team.rank : idx + 1;

                return (
                  <li
                    key={team.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                      team.isSelf
                        ? 'border-sky-400 bg-sky-50/70 dark:border-sky-600 dark:bg-sky-950/40'
                        : isLeader
                          ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-700 dark:bg-emerald-950/35'
                          : 'border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${
                          displayRank === 1
                            ? 'bg-amber-400 text-amber-950 dark:bg-amber-500 dark:text-amber-950'
                            : displayRank === 2
                              ? 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100'
                              : displayRank === 3
                                ? 'bg-orange-200 text-orange-900 dark:bg-orange-800/80 dark:text-orange-100'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {displayRank}º
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {team.isHostTeam && (
                            <Crown
                              className="h-3.5 w-3.5 shrink-0 text-sky-700 dark:text-sky-400"
                              aria-hidden="true"
                            />
                          )}
                          <p className="truncate text-xs font-semibold text-slate-900 sm:text-sm dark:text-slate-100">
                            {team.name}
                          </p>
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {team.subtitle && <span>{team.subtitle}</span>}
                          {team.isSelf && (
                            <>
                              {team.subtitle && <span aria-hidden="true">·</span>}
                              <span className="font-semibold text-sky-700 dark:text-sky-400">
                                Sua equipe
                              </span>
                            </>
                          )}
                          {typeof team.correctCount === 'number' && (
                            <>
                              {(team.subtitle || team.isSelf) && <span aria-hidden="true">·</span>}
                              <span className="font-mono tabular-nums">
                                {team.correctCount}{' '}
                                {team.correctCount === 1 ? 'acerto' : 'acertos'}
                              </span>
                            </>
                          )}
                          {team.isOnline && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                <Radio className="h-3 w-3" aria-hidden="true" />
                                <span>Online</span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {team.score}{' '}
                        <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          pts
                        </span>
                      </p>
                      {showRoundDelta && (team.roundDelta ?? 0) > 0 && (
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          +{team.roundDelta}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {waiting.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="mb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Aguardando entrada ({waiting.length})
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {waiting.map((team) => (
                  <div
                    key={team.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-400"
                  >
                    <span className="truncate">{team.name}</span>
                    <span className="shrink-0 text-[11px]">Não entrou</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
