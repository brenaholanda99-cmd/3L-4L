import { Crown, Medal, Trophy } from 'lucide-react';

export interface PodiumEntry {
  id: string;
  rank: number;
  name: string;
  score: number;
  correctCount?: number;
  highlightSelf?: boolean;
  subtitle?: string;
}

interface TopThreePodiumProps {
  entries: PodiumEntry[];
  title?: string;
  subtitle?: string;
}

export function TopThreePodium({
  entries,
  title = 'Pódio dos Vencedores — Top 3',
  subtitle = 'Classificação visual das três melhores pontuações da partida',
}: TopThreePodiumProps) {
  if (entries.length === 0) return null;

  const first = entries[0] ?? null;
  const second = entries[1] ?? null;
  const third = entries[2] ?? null;

  // Classic podium display order: 2nd (left), 1st (center tallest), 3rd (right)
  const slots: Array<{
    position: 1 | 2 | 3;
    entry: PodiumEntry | null;
    pedestalHeight: string;
    cardStyle: string;
    badgeStyle: string;
    scoreStyle: string;
  }> = [
    {
      position: 2,
      entry: second,
      pedestalHeight: 'h-20 sm:h-24',
      cardStyle:
        'border-slate-300 bg-slate-50/90 dark:border-slate-700 dark:bg-slate-800/80',
      badgeStyle:
        'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
      scoreStyle: 'text-slate-700 dark:text-slate-200',
    },
    {
      position: 1,
      entry: first,
      pedestalHeight: 'h-28 sm:h-36',
      cardStyle:
        'border-amber-400 bg-amber-50/80 dark:border-amber-500/70 dark:bg-amber-950/35',
      badgeStyle:
        'bg-amber-400 text-amber-950 dark:bg-amber-500 dark:text-amber-950',
      scoreStyle: 'text-amber-800 dark:text-amber-300',
    },
    {
      position: 3,
      entry: third,
      pedestalHeight: 'h-16 sm:h-20',
      cardStyle:
        'border-orange-300 bg-orange-50/70 dark:border-orange-600/50 dark:bg-orange-950/25',
      badgeStyle:
        'bg-orange-200 text-orange-900 dark:bg-orange-800/80 dark:text-orange-100',
      scoreStyle: 'text-orange-800 dark:text-orange-300',
    },
  ];

  return (
    <div
      data-reveal=""
      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900/70"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div>
            <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
            <p className="text-xs text-slate-600 dark:text-slate-400">{subtitle}</p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 items-end gap-2.5 sm:gap-4">
        {slots.map((slot) => {
          const item = slot.entry;
          const displayRank = item?.rank ?? slot.position;

          return (
            <div
              key={slot.position}
              data-reveal=""
              className="flex flex-col items-center text-center min-w-0"
            >
              <div className="mb-2.5 w-full px-1">
                {item ? (
                  <>
                    <div className="flex items-center justify-center gap-1">
                      {slot.position === 1 ? (
                        <Crown
                          className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <Medal
                          className={`h-4 w-4 shrink-0 ${
                            slot.position === 2
                              ? 'text-slate-500 dark:text-slate-400'
                              : 'text-orange-600 dark:text-orange-400'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="truncate text-xs font-semibold text-slate-900 sm:text-sm dark:text-slate-100">
                        {item.name}
                      </span>
                    </div>

                    <p
                      className={`mt-1 font-mono text-xs font-bold tabular-nums sm:text-sm ${slot.scoreStyle}`}
                    >
                      {item.score} pts
                    </p>

                    {(item.highlightSelf || item.subtitle) && (
                      <p className="mt-0.5 truncate text-[11px] font-medium text-sky-700 dark:text-sky-400">
                        {item.highlightSelf ? 'Sua equipe' : item.subtitle}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-600">—</p>
                )}
              </div>

              <div
                className={`flex w-full flex-col items-center justify-center rounded-t-xl border border-b-0 px-2 transition-colors ${slot.pedestalHeight} ${slot.cardStyle}`}
              >
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg font-mono text-sm font-bold tabular-nums sm:h-9 sm:w-9 sm:text-base ${slot.badgeStyle}`}
                >
                  {displayRank}º
                </span>
                {item && typeof item.correctCount === 'number' && (
                  <span className="mt-1.5 hidden font-mono text-[11px] text-slate-600 sm:inline dark:text-slate-400 tabular-nums">
                    {item.correctCount} {item.correctCount === 1 ? 'acerto' : 'acertos'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
