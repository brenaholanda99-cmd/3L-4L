import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Cpu,
  AlertTriangle,
  Network,
  Package,
  Truck,
  UserCheck,
} from 'lucide-react';
import { PL_MODELS, type PlTierId, type QuizAxisId } from '../data/logisticsData';

interface SupplyChainSimulatorProps {
  onStartTrackQuiz: (axis: QuizAxisId | 'all') => void;
}

export function SupplyChainSimulator({ onStartTrackQuiz }: SupplyChainSimulatorProps) {
  const [selectedTier, setSelectedTier] = useState<PlTierId>('4PL');
  const activeModel = PL_MODELS.find((m) => m.id === selectedTier) ?? PL_MODELS[3];

  const getActorIcon = (index: number, tier: PlTierId) => {
    if (index === 0) return Building2;
    if (tier === '4PL' && index === 1) return Network;
    if (tier === '5PL' && index === 1) return Cpu;
    if (index === 1) return Truck;
    if (index === 2 && (tier === '3PL' || tier === '4PL' || tier === '5PL')) return Package;
    return UserCheck;
  };

  return (
    <section
      id="simulador"
      className="spotlight-section mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:px-8"
      aria-labelledby="simulador-heading"
    >
      <div
        data-reveal=""
        className="spotlight-dim mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
            Simulador de Arquitetura Logística · Níveis 1PL a 5PL
          </p>
          <h2
            id="simulador-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
            style={{ textWrap: 'balance' }}
          >
            Visualize onde termina a terceirização (3PL) e onde começa a quarteirização (4PL)
          </h2>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Alterne entre os cinco estágios de delegação logística para comparar quem detém os ativos, quem
          controla a operação e qual o perfil de risco contratual.
        </p>
      </div>

      {/* Interactive Tier Selector Bar */}
      <div
        role="tablist"
        aria-label="Modelos de operação logística"
        data-reveal=""
        className="spotlight-group mb-6 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1.5 sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-900"
      >
        {PL_MODELS.map((model) => {
          const isActive = model.id === selectedTier;
          return (
            <button
              key={model.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedTier(model.id)}
              className={`spotlight-item flex min-h-[44px] items-center justify-center rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                isActive
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
              }`}
            >
              <span className="font-mono">{model.id}</span>
              <span className="ml-1.5 hidden lg:inline truncate">
                {model.id === '1PL'
                  ? 'Própria'
                  : model.id === '2PL'
                    ? 'Pontual'
                    : model.id === '3PL'
                      ? 'Terceirizada'
                      : model.id === '4PL'
                        ? 'Quarteirizada'
                        : 'Rede Digital'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Two-Zone Educational Sandbox Layout */}
      <div className="spotlight-cards grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left/Top Zone: Interactive Visual Stage (7 cols) */}
        <div
          data-reveal=""
          className="spotlight-card flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400">
                  {activeModel.id} · {activeModel.roleTag}
                </span>
                <h3 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-50">
                  {activeModel.title}
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {activeModel.flowSteps.length} elos na cadeia
              </span>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {activeModel.summary}
            </p>

            {/* Interactive Flow Diagram */}
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="mb-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Fluxo de decisão, coordenação e entrega física</span>
                <span className="font-mono">
                  {selectedTier === '4PL'
                    ? 'Torre de Controle Central'
                    : selectedTier === '3PL'
                      ? 'Execução Física Terceirizada'
                      : selectedTier === '5PL'
                        ? 'Orquestração Algorítmica'
                        : 'Fluxo Operacional'}
                </span>
              </div>

              <div className="spotlight-group flex flex-col gap-3">
                {activeModel.flowSteps.map((step, index) => {
                  const IconComponent = getActorIcon(index, selectedTier);
                  const isHighlighted = Boolean(step.highlight);

                  return (
                    <div
                      key={`${activeModel.id}-${step.actor}`}
                      className="spotlight-item flex flex-col gap-2"
                    >
                      <div
                        className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3.5 transition-colors duration-150 ${
                          isHighlighted
                            ? 'border-sky-300 bg-sky-50/70 dark:border-sky-700/80 dark:bg-sky-950/40'
                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                              isHighlighted
                                ? 'bg-sky-600 text-white'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <IconComponent className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate dark:text-slate-100">
                              {step.actor}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">{step.role}</p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 font-mono text-xs font-medium ${
                            isHighlighted
                              ? 'text-sky-700 dark:text-sky-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {isHighlighted ? 'Núcleo do modelo' : `Elo 0${index + 1}`}
                        </span>
                      </div>

                      {index < activeModel.flowSteps.length - 1 && (
                        <div className="flex items-center gap-2 pl-7 text-xs text-slate-400 dark:text-slate-500">
                          <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {selectedTier === '4PL' && index === 1
                              ? 'Coordena, audita SLAs e roteiriza'
                              : selectedTier === '4PL' && index === 0
                                ? 'Contrato único + KPIs estratégicos'
                                : 'Fluxo de carga e informação'}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <strong className="font-semibold text-slate-900 dark:text-slate-100">Caso típico: </strong>
              {activeModel.example}
            </p>
            <button
              type="button"
              onClick={() =>
                onStartTrackQuiz(
                  selectedTier === '3PL' || selectedTier === '4PL' ? 'operacao' : 'fundamentos'
                )
              }
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:bg-sky-600 dark:hover:bg-sky-700"
            >
              <span>Testar este tema no quiz</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right Zone: Control & Concept Deck (5 cols) */}
        <div
          data-reveal=""
          className="spotlight-card flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Matriz de governança e riscos ({activeModel.id})
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Parâmetros comparativos usados na apresentação e na legislação brasileira.
            </p>

            <dl className="spotlight-group mt-5 divide-y divide-slate-100 border-y border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
              <div className="spotlight-item py-3">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Propriedade dos ativos
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                  {activeModel.assetOwnership}
                </dd>
              </div>
              <div className="spotlight-item py-3">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Exigência de Capex
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                  {activeModel.capexLevel}
                </dd>
              </div>
              <div className="spotlight-item py-3">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Controle operacional
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                  {activeModel.operationalControl}
                </dd>
              </div>
              <div className="spotlight-item py-3">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Perfil jurídico-trabalhista
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                  {activeModel.legalRiskProfile}
                </dd>
              </div>
            </dl>

            <div className="spotlight-group mt-5 grid grid-cols-1 gap-4">
              <div className="spotlight-item">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Principais ganhos</span>
                </h4>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeModel.advantages.map((adv) => (
                    <li key={adv} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400"
                        aria-hidden="true"
                      />
                      <span>{adv}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="spotlight-item">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Pontos de atenção</span>
                </h4>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeModel.risks.map((risk) => (
                    <li key={risk} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-600 dark:bg-amber-400"
                        aria-hidden="true"
                      />
                      <span>{risk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-slate-100">Indicado para: </span>
            {activeModel.idealFor}
          </div>
        </div>
      </div>
    </section>
  );
}
