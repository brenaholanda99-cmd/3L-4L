import { ExternalLink, Scale, FileSpreadsheet, BarChart3, BookOpen } from 'lucide-react';
import {
  ABNT_REFERENCES,
  LEGAL_MILESTONES,
  VERIFIED_STATS,
  WPS_PRESENTATION_TITLE,
  WPS_PRESENTATION_URL,
} from '../data/logisticsData';

export function DataAndSourcesLedger() {
  return (
    <section
      id="dados"
      className="spotlight-section mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:px-8"
      aria-labelledby="dados-heading"
    >
      <div
        data-reveal=""
        className="spotlight-dim mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
            Base Documental & Dados Verídicos
          </p>
          <h2
            id="dados-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
            style={{ textWrap: 'balance' }}
          >
            Indicadores econômicos e marcos legais que fundamentam o quiz
          </h2>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Cada questão foi estruturada a partir do tema da apresentação de referência e cruzada com
          pesquisas públicas brasileiras e decisões vinculantes do STF.
        </p>
      </div>

      <div className="spotlight-cards">
        {/* Comparative Table: 3PL vs 4PL */}
        <div
          data-reveal=""
          className="spotlight-card overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Síntese comparativa: Terceirização (3PL) vs. Quarteirização (4PL)
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            Referência operacional
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                <th className="px-6 py-3.5">Dimensão</th>
                <th className="px-6 py-3.5">Terceirização Tradicional (3PL)</th>
                <th className="px-6 py-3.5">Quarteirização Logística (4PL)</th>
              </tr>
            </thead>
            <tbody className="spotlight-group divide-y divide-slate-100 text-slate-700 dark:divide-slate-800 dark:text-slate-300">
              <tr className="spotlight-item">
                <td className="px-6 py-4 font-semibold text-slate-900 dark:text-slate-100">
                  Papel principal
                </td>
                <td className="px-6 py-4">Execução física de armazenagem, separação e transporte.</td>
                <td className="px-6 py-4">
                  Gestão, planejamento, auditoria e integração estratégica da rede.
                </td>
              </tr>
              <tr className="spotlight-item">
                <td className="px-6 py-4 font-semibold text-slate-900 dark:text-slate-100">
                  Ativos físicos
                </td>
                <td className="px-6 py-4">Detém frotas, centros de distribuição e WMS/TMS próprios.</td>
                <td className="px-6 py-4">Modelo asset-light; foco em Torre de Controle, BI e software.</td>
              </tr>
              <tr className="spotlight-item">
                <td className="px-6 py-4 font-semibold text-slate-900 dark:text-slate-100">
                  Relação contratual
                </td>
                <td className="px-6 py-4">Trilateral (Tomadora, Prestadora 3PL e Trabalhador).</td>
                <td className="px-6 py-4">Ponto único de contato (4PL coordena múltiplos 3PLs e 2PLs).</td>
              </tr>
              <tr className="spotlight-item">
                <td className="px-6 py-4 font-semibold text-slate-900 dark:text-slate-100">
                  Risco predominante
                </td>
                <td className="px-6 py-4">
                  Impacto na marca por falha na ponta e gestão de vários contratos.
                </td>
                <td className="px-6 py-4">
                  Dependência estratégica (lock-in) e fiscalização em cadeia longa.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Legal Timeline + Base Presentation Reference */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Legal Evolution (7 cols) */}
        <div
          data-reveal=""
          className="spotlight-card rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
            <Scale className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Evolução jurídica da terceirização e quarteirização no Brasil
            </h3>
          </div>

          <div className="spotlight-group mt-5 divide-y divide-slate-100 dark:divide-slate-800">
            {LEGAL_MILESTONES.map((milestone) => (
              <div key={milestone.title} className="spotlight-item py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {milestone.title}
                  </h4>
                  <span className="font-mono text-xs font-medium text-sky-700 tabular-nums dark:text-sky-400">
                    {milestone.year}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
                  {milestone.summary}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <strong className="font-medium text-slate-700 dark:text-slate-200">
                    Impacto prático:{' '}
                  </strong>
                  {milestone.impactOnOutsourcing}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Base Presentation & Institutional Sources (5 cols) */}
        <div
          data-reveal=""
          className="spotlight-card flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <FileSpreadsheet className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Apresentação-base e fontes externas
              </h3>
            </div>

            <div className="spotlight-group mt-4 space-y-5">
              <div className="spotlight-item rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Arquivo de referência indicado
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {WPS_PRESENTATION_TITLE}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  O arquivo hospedado no WPS Docs exibe seus slides apenas dentro do visualizador da
                  plataforma. Este quiz cobre integralmente o escopo temático do título (terceirização
                  3PL e quarteirização 4PL na logística) combinado a dados públicos verificados.
                </p>
                <a
                  href={WPS_PRESENTATION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-800 hover:underline dark:text-sky-400 dark:hover:text-sky-300"
                >
                  <span>Abrir apresentação original no WPS</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="spotlight-item">
                <div className="spotlight-group space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Fontes verificadas utilizadas nas questões:
                  </p>
                  {VERIFIED_STATS.map((stat) => (
                    <div
                      key={stat.id}
                      className="spotlight-item flex items-baseline justify-between gap-3 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0 dark:border-slate-800"
                    >
                      <span className="text-slate-700 dark:text-slate-300">{stat.label}</span>
                      <span className="shrink-0 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                        {stat.metric} · {stat.source}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Fontes consultadas: ILOS (Custos Logísticos e o Impacto nas Empresas Brasileiras), ABOL
            (Perfil dos Operadores Logísticos 2026), CNI (Sondagens Especiais), DIEESE (Nota Técnica
            172), Lei nº 13.429/2017 e STF (ADPF 324 / RE 958.252). Lista completa em Referências.
          </p>
        </div>
      </div>

      {/* ABNT References */}
      <div
        id="referencias"
        data-reveal=""
        className="spotlight-card mt-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
          <BookOpen className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Referências</h3>
        </div>
        <ul className="spotlight-group mt-4 space-y-3 text-xs leading-relaxed text-slate-700 sm:text-sm dark:text-slate-300">
          {ABNT_REFERENCES.map((ref) => (
            <li key={ref} className="spotlight-item break-words">
              {ref}
            </li>
          ))}
        </ul>
      </div>
      </div>
    </section>
  );
}
