import { useState } from 'react';
import { ArrowDown, ArrowRight, Network } from 'lucide-react';
import { SupplyChainSimulator } from './components/SupplyChainSimulator';
import { QuizEngine, type QuizMode } from './components/QuizEngine';
import { DataAndSourcesLedger } from './components/DataAndSourcesLedger';
import { VERIFIED_STATS, type QuizAxisId } from './data/logisticsData';
import heroImage from './assets/images/logistics_supply_chain_1796489379420.jpg';

const HERO_IMAGE_SRC = heroImage;

export default function App() {
  const [quizMode, setQuizMode] = useState<QuizMode>(() =>
    typeof window !== 'undefined' && !window.location.protocol.startsWith('http')
      ? 'teams_vf'
      : 'live_kahoot'
  );
  const [selectedAxis, setSelectedAxis] = useState<QuizAxisId | 'all'>('all');
  const [resetToken, setResetToken] = useState(0);
  const [imageFailed, setImageFailed] = useState(
    () => typeof window !== 'undefined' && window.location.protocol === 'file:'
  );

  const scrollToQuiz = (mode: QuizMode, axis: QuizAxisId | 'all' = 'all') => {
    setQuizMode(mode);
    setSelectedAxis(axis);
    setResetToken((prev) => prev + 1);
    const el = document.getElementById('quiz');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#visao-geral"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Cadeia Logística
          </a>

          {/* Zone 2: 4 single-line nav links */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#visao-geral"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Visão Geral
            </a>
            <a
              href="#simulador"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Simulador 1PL–5PL
            </a>
            <a
              href="#quiz"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Quiz
            </a>
            <a
              href="#dados"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Dados & Fontes
            </a>
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => scrollToQuiz('live_kahoot', 'all')}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              Sala ao Vivo (Kahoot)
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split + 4-Column Verified KPI Strip */}
        <section
          id="visao-geral"
          className="border-b border-slate-200 bg-white"
          aria-labelledby="hero-heading"
        >
          <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
              {/* Hero Copy (6 cols) */}
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="text-xs font-medium tracking-wide text-sky-700">
                  Terceirização (3PL) & Quarteirização (4PL) na Logística
                </p>
                <h1
                  id="hero-heading"
                  className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]"
                  style={{ textWrap: 'balance' }}
                >
                  Domine os modelos logísticos, a legislação brasileira e os custos reais do setor
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                  Explore o simulador interativo de cadeias 1PL a 5PL e responda a 16 questões
                  comentadas baseadas na apresentação{' '}
                  <span className="font-medium text-slate-800">
                    Terceirização e Quarteirização na Logística
                  </span>{' '}
                  e em levantamentos do ILOS, ABOL, CNI, DIEESE e STF.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => scrollToQuiz('live_kahoot', 'all')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                  >
                    <span>Abrir sala multiplayer (8 equipes)</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <a
                    href="#simulador"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <span>Explorar simulador 1PL–5PL</span>
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Hero Visual (6 cols) */}
              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  {!imageFailed ? (
                    <img
                      src={HERO_IMAGE_SRC}
                      alt="Ilustração isométrica técnica de uma rede logística multimodal integrada por uma torre de controle central"
                      referrerPolicy="no-referrer"
                      onError={() => setImageFailed(true)}
                      className="h-full w-full object-cover lg:h-full"
                    />
                  ) : (
                    <div className="flex h-full min-h-[260px] flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-sky-50 p-8 text-center">
                      <Network className="h-12 w-12 text-sky-700" aria-hidden="true" />
                      <p className="mt-3 text-sm font-semibold text-slate-900">
                        Arquitetura Multimodal 3PL & 4PL
                      </p>
                      <p className="mt-1 max-w-xs text-xs text-slate-600">
                        Torre de controle estratégica coordenando armazéns, rodovias, ferrovias e
                        portos.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Full-Width 4-Column Verified KPI Strip */}
            <div className="mt-10 grid grid-cols-1 gap-4 border-t border-slate-200 pt-8 sm:grid-cols-2 lg:grid-cols-4">
              {VERIFIED_STATS.map((stat) => (
                <div key={stat.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {stat.metric}
                    </span>
                    <span className="text-xs font-medium text-sky-700">{stat.source}</span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-slate-800">{stat.label}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{stat.context}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Two-Zone 1PL-5PL Simulator */}
        <SupplyChainSimulator onStartTrackQuiz={(axis) => scrollToQuiz('individual', axis)} />

        {/* Divider */}
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="h-px bg-slate-200" />
        </div>

        {/* Interactive Quiz Workspace */}
        <QuizEngine
          quizMode={quizMode}
          onChangeQuizMode={setQuizMode}
          selectedAxis={selectedAxis}
          onSelectAxis={setSelectedAxis}
          resetToken={resetToken}
        />

        {/* Divider */}
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="h-px bg-slate-200" />
        </div>

        {/* Real-world Data & Legal Milestones Ledger */}
        <DataAndSourcesLedger />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>
            Cadeia Logística · Material de estudo sobre Terceirização e Quarteirização na Logística
          </span>
          <span>Fontes: ILOS, ABOL, CNI, DIEESE, Lei nº 13.429/2017 e STF (Tema 725)</span>
        </div>
      </footer>
    </div>
  );
}
