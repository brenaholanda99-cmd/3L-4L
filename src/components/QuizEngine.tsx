import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  HelpCircle,
  QrCode,
  RotateCcw,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import {
  QUIZ_AXES,
  QUIZ_QUESTIONS,
  type QuizAxisId,
  type QuizQuestion,
} from '../data/logisticsData';
import { triggerAnswerFeedback } from '../utils/feedbackEffects';
import { getDefaultQuizUrl, QrCodeModal } from './QrCodeAccess';
import { KahootMultiplayerQuiz } from './KahootMultiplayerQuiz';
import { TeamTrueFalseQuiz } from './TeamTrueFalseQuiz';

export type QuizMode = 'live_kahoot' | 'teams_vf' | 'individual';

interface QuizEngineProps {
  quizMode: QuizMode;
  onChangeQuizMode: (mode: QuizMode) => void;
  selectedAxis: QuizAxisId | 'all';
  onSelectAxis: (axis: QuizAxisId | 'all') => void;
  resetToken: number;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  isQuizFocused?: boolean;
  onQuizFocusChange?: (focused: boolean) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const TIMER_SECONDS = 45;

export function QuizEngine({
  quizMode,
  onChangeQuizMode,
  selectedAxis,
  onSelectAxis,
  resetToken,
  soundEnabled = true,
  onToggleSound,
  isQuizFocused = false,
  onQuizFocusChange,
}: QuizEngineProps) {
  const [retryIds, setRetryIds] = useState<string[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [showHint, setShowHint] = useState(false);
  const [timedMode, setTimedMode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(TIMER_SECONDS);
  const [isCompleted, setIsCompleted] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'correct'>('all');
  const [qrOpen, setQrOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>(() => getDefaultQuizUrl());
  const [individualRankingOpen, setIndividualRankingOpen] = useState(false);
  const [hasActiveMatchInMode, setHasActiveMatchInMode] = useState(false);

  const handleModeActiveChange = useCallback(
    (active: boolean) => {
      setHasActiveMatchInMode(active);
      onQuizFocusChange?.(active);
    },
    [onQuizFocusChange]
  );

  useEffect(() => {
    if (quizMode === 'individual') {
      setHasActiveMatchInMode(false);
    }
  }, [quizMode]);

  const activeQuestions: QuizQuestion[] = useMemo(() => {
    if (retryIds && retryIds.length > 0) {
      return QUIZ_QUESTIONS.filter((q) => retryIds.includes(q.id));
    }
    if (selectedAxis === 'all') {
      return QUIZ_QUESTIONS;
    }
    return QUIZ_QUESTIONS.filter((q) => q.axis === selectedAxis);
  }, [selectedAxis, retryIds]);

  const currentQuestion = activeQuestions[currentIndex] ?? activeQuestions[0];

  const resetQuizState = useCallback((preserveRetry = false) => {
    if (!preserveRetry) {
      setRetryIds(null);
    }
    setCurrentIndex(0);
    setAnswers({});
    setShowHint(false);
    setSecondsLeft(TIMER_SECONDS);
    setIsCompleted(false);
    setReviewFilter('all');
  }, []);

  // Trigger full reset when header CTA or axis changes
  useEffect(() => {
    resetQuizState(false);
  }, [selectedAxis, resetToken, resetQuizState]);

  const handleSelectOption = useCallback(
    (optionIndex: number) => {
      if (!currentQuestion || isCompleted) return;
      if (answers[currentQuestion.id] !== undefined) return;
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: optionIndex,
      }));
      triggerAnswerFeedback(optionIndex === currentQuestion.correctIndex);
    },
    [currentQuestion, isCompleted, answers]
  );

  const handleNext = useCallback(() => {
    setShowHint(false);
    setSecondsLeft(TIMER_SECONDS);
    if (currentIndex + 1 < activeQuestions.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setIsCompleted(true);
    }
  }, [currentIndex, activeQuestions.length]);

  const handlePrev = useCallback(() => {
    setShowHint(false);
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex]);

  // Optional per-question countdown timer
  useEffect(() => {
    if (!timedMode || isCompleted || !currentQuestion) return;
    if (answers[currentQuestion.id] !== undefined) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setAnswers((prevAnswers) => {
            if (prevAnswers[currentQuestion.id] !== undefined) return prevAnswers;
            triggerAnswerFeedback(false);
            return { ...prevAnswers, [currentQuestion.id]: -1 };
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [timedMode, isCompleted, currentQuestion, answers]);

  // Keyboard shortcuts (1-4 or A-D to answer, Enter/ArrowRight to advance)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (quizMode !== 'individual' || isCompleted || !currentQuestion) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toLowerCase();
      const keyMap: Record<string, number> = {
        '1': 0,
        a: 0,
        '2': 1,
        b: 1,
        '3': 2,
        c: 2,
        '4': 3,
        d: 3,
      };

      if (key in keyMap && answers[currentQuestion.id] === undefined) {
        handleSelectOption(keyMap[key]);
      } else if (
        (key === 'enter' || key === 'arrowright') &&
        answers[currentQuestion.id] !== undefined
      ) {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quizMode, isCompleted, currentQuestion, answers, handleSelectOption, handleNext]);

  const answeredCount = activeQuestions.filter((q) => answers[q.id] !== undefined).length;
  const correctCount = activeQuestions.filter((q) => answers[q.id] === q.correctIndex).length;
  const wrongQuestions = activeQuestions.filter(
    (q) => answers[q.id] !== undefined && answers[q.id] !== q.correctIndex
  );
  const accuracyPct =
    answeredCount > 0 ? Math.round((correctCount / activeQuestions.length) * 100) : 0;

  const axisBreakdown = useMemo(() => {
    return QUIZ_AXES.map((axis) => {
      const axisQs = activeQuestions.filter((q) => q.axis === axis.id);
      const axisCorrect = axisQs.filter((q) => answers[q.id] === q.correctIndex).length;
      const pct = axisQs.length > 0 ? Math.round((axisCorrect / axisQs.length) * 100) : 0;
      return {
        ...axis,
        total: axisQs.length,
        correct: axisCorrect,
        pct,
      };
    }).filter((item) => item.total > 0);
  }, [activeQuestions, answers]);

  const handleRetryWrong = () => {
    if (wrongQuestions.length === 0) return;
    setRetryIds(wrongQuestions.map((q) => q.id));
    setCurrentIndex(0);
    setAnswers({});
    setShowHint(false);
    setSecondsLeft(TIMER_SECONDS);
    setIsCompleted(false);
    setReviewFilter('all');
  };

  const getMasteryVerdict = (pct: number) => {
    if (pct >= 88) {
      return {
        title: 'Domínio sólido de gestão e legislação logística',
        description:
          'Você diferenciou com precisão os papéis 3PL e 4PL, a Lei 13.429/2017, o Tema 725 do STF e os indicadores do ILOS/ABOL.',
      };
    }
    if (pct >= 65) {
      return {
        title: 'Boa base conceitual com pontos de ajuste',
        description:
          'A estrutura central entre terceirização e quarteirização está clara. Vale revisar as questões erradas sobre jurisprudência ou dados setoriais.',
      };
    }
    return {
      title: 'Revisão recomendada nos fundamentos e dados',
      description:
        'Explore novamente o Simulador 1PL–5PL e o painel de fontes abaixo para fixar as diferenças jurídicas e operacionais antes de refazer.',
    };
  };

  const selectedAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const hasAnswered = selectedAnswer !== undefined;
  const isCorrect = hasAnswered && selectedAnswer === currentQuestion?.correctIndex;
  const currentAxisInfo = QUIZ_AXES.find((a) => a.id === currentQuestion?.axis);

  return (
    <section
      id="quiz"
      className={`mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 ${
        isQuizFocused ? 'py-6 sm:py-8' : 'py-14'
      }`}
      aria-labelledby="quiz-heading"
    >
      {!isQuizFocused && hasActiveMatchInMode && onQuizFocusChange && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 px-5 py-3.5 dark:border-sky-800 dark:bg-sky-950/35">
          <p className="text-xs font-medium text-sky-900 dark:text-sky-100">
            Há uma partida em andamento. Volte ao modo focado para destacar a pergunta, opções e ranking.
          </p>
          <button
            type="button"
            onClick={() => onQuizFocusChange(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <span>Focar no quiz</span>
          </button>
        </div>
      )}

      {/* Header & Track Selector (Hidden in Focus Mode so screen focuses on question & options) */}
      {!isQuizFocused && (
        <div
          data-reveal=""
          className="mb-8 flex flex-col gap-5 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between dark:border-slate-800"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
              Avaliação Interativa · Conteúdo Programático + Fontes Verificadas
            </p>
            <h2
              id="quiz-heading"
              className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
              style={{ textWrap: 'balance' }}
            >
              Quiz de Terceirização e Quarteirização na Logística
            </h2>
          </div>

        {/* Mode & Timer Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Formato do quiz"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={quizMode === 'live_kahoot'}
              onClick={() => onChangeQuizMode('live_kahoot')}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                quizMode === 'live_kahoot'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Sala ao Vivo (Kahoot)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={quizMode === 'teams_vf'}
              onClick={() => onChangeQuizMode('teams_vf')}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                quizMode === 'teams_vf'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Modo Local (1 Tela)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={quizMode === 'individual'}
              onClick={() => onChangeQuizMode('individual')}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                quizMode === 'individual'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Múltipla Escolha
            </button>
          </div>

          {quizMode === 'individual' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setTimedMode((prev) => !prev);
                  setSecondsLeft(TIMER_SECONDS);
                }}
                aria-pressed={timedMode}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                  timedMode
                    ? 'border-sky-600 bg-sky-50 text-sky-800 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{timedMode ? 'Cronômetro ativo (45s)' : 'Ativar cronômetro (45s)'}</span>
              </button>

              <button
                type="button"
                onClick={() => resetQuizState(false)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reiniciar</span>
              </button>
            </>
          )}

          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              <span>{soundEnabled ? 'Som ligado' : 'Som desligado'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <QrCode className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <span>QR Code de acesso</span>
          </button>

          {(typeof window === 'undefined' || window.location.protocol.startsWith('http')) && (
            <a
              href={`${import.meta.env.BASE_URL}quiz-terceirizacao-quarteirizacao.html`}
              download="quiz-terceirizacao-quarteirizacao.html"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:bg-sky-600 dark:hover:bg-sky-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Baixar HTML</span>
            </a>
          )}
        </div>
      </div>
      )}

      {quizMode === 'live_kahoot' ? (
        <KahootMultiplayerQuiz onActiveGameChange={handleModeActiveChange} />
      ) : quizMode === 'teams_vf' ? (
        <TeamTrueFalseQuiz
          qrUrl={qrUrl}
          onOpenQrModal={() => setQrOpen(true)}
          onActiveGameChange={handleModeActiveChange}
        />
      ) : (
        <>
          {/* Thematic Filter Tabs */}
          {!isQuizFocused && (
            <div
              data-reveal=""
              className="mb-8 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => onSelectAxis('all')}
                className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                  selectedAxis === 'all' && !retryIds
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Quiz Completo ({QUIZ_QUESTIONS.length})
              </button>
              {QUIZ_AXES.map((axis) => {
                const count = QUIZ_QUESTIONS.filter((q) => q.axis === axis.id).length;
                const active = selectedAxis === axis.id && !retryIds;
                return (
                  <button
                    key={axis.id}
                    type="button"
                    onClick={() => onSelectAxis(axis.id)}
                    className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {axis.shortTitle} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {/* Main Quiz Stage or Results View */}
          {!isCompleted && currentQuestion ? (
            <div className="mx-auto max-w-4xl">
              {/* Question Stage */}
              <div
                data-reveal=""
                className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Quiet Inline Metadata Row + Progresso Icon */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      Questão {String(currentIndex + 1).padStart(2, '0')} de{' '}
                      {String(activeQuestions.length).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{currentAxisInfo?.title}</span>
                    <span aria-hidden="true">·</span>
                    <span>{currentQuestion.focusLayer}</span>
                    <span aria-hidden="true">·</span>
                    <span>Nível {currentQuestion.difficulty}</span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {timedMode && (
                      <div
                        className={`flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums ${
                          secondsLeft <= 10 && !hasAnswered
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{hasAnswered ? 'Respondida' : `${secondsLeft}s`}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setIndividualRankingOpen(true)}
                      aria-label="Abrir desempenho e mapa de questões"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-400 hover:bg-sky-50/60 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-sky-500 dark:hover:bg-slate-700"
                    >
                      <Trophy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span className="font-mono tabular-nums">
                        {correctCount}/{answeredCount || 0}
                      </span>
                    </button>

                    {onQuizFocusChange && (
                      <button
                        type="button"
                        onClick={() => onQuizFocusChange(!isQuizFocused)}
                        className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {isQuizFocused ? 'Ver página' : 'Tela focada'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Question Prompt */}
                <h3
                  className="mt-6 text-xl font-semibold leading-snug text-slate-900 sm:text-2xl dark:text-slate-50"
                  style={{ textWrap: 'balance' }}
                >
                  {currentQuestion.prompt}
                </h3>

                {/* Answer Options */}
                <div className="mt-6 space-y-3" role="radiogroup" aria-label="Alternativas da questão">
                  {currentQuestion.options.map((option, idx) => {
                    const isSelected = selectedAnswer === idx;
                    const isRightOption = currentQuestion.correctIndex === idx;

                    let containerStyle =
                      'border-slate-200 bg-white hover:border-sky-300 hover:bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-sky-600 dark:hover:bg-slate-800/70';
                    let badgeStyle =
                      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200';

                    if (hasAnswered) {
                      if (isRightOption) {
                        containerStyle =
                          'border-emerald-500 bg-emerald-50/60 dark:border-emerald-500/70 dark:bg-emerald-950/40';
                        badgeStyle = 'bg-emerald-600 text-white';
                      } else if (isSelected && !isRightOption) {
                        containerStyle =
                          'border-red-500 bg-red-50/60 dark:border-red-500/70 dark:bg-red-950/40';
                        badgeStyle = 'bg-red-600 text-white';
                      } else {
                        containerStyle =
                          'border-slate-200 bg-slate-50/40 opacity-75 dark:border-slate-800 dark:bg-slate-900/50';
                        badgeStyle =
                          'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400';
                      }
                    }

                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={hasAnswered}
                        onClick={() => handleSelectOption(idx)}
                        className={`flex w-full min-h-[56px] items-start gap-3.5 rounded-xl border p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${containerStyle}`}
                      >
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold transition-colors ${badgeStyle}`}
                        >
                          {OPTION_LETTERS[idx]}
                        </span>
                        <span className="flex-1 text-sm leading-relaxed text-slate-800 sm:text-[15px] dark:text-slate-100">
                          {option}
                        </span>
                        {hasAnswered && isRightOption && (
                          <CheckCircle2
                            className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                            aria-label="Alternativa correta"
                          />
                        )}
                        {hasAnswered && isSelected && !isRightOption && (
                          <XCircle
                            className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400"
                            aria-label="Alternativa incorreta"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Immediate Dual-Coded Feedback & Verified Source */}
                {hasAnswered && (
                  <div
                    data-reveal=""
                    className={`mt-6 rounded-xl border p-5 ${
                      isCorrect
                        ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30'
                        : 'border-red-200 bg-red-50/50 dark:border-red-800 dark:bg-red-950/30'
                    }`}
                    role="status"
                    aria-live="polite"
                  >
                    <div className="flex items-center gap-2">
                      {isCorrect ? (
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
                      <span
                        className={`text-sm font-semibold ${
                          isCorrect
                            ? 'text-emerald-800 dark:text-emerald-200'
                            : 'text-red-800 dark:text-red-200'
                        }`}
                      >
                        {selectedAnswer === -1
                          ? `Tempo esgotado · Gabarito: Alternativa ${OPTION_LETTERS[currentQuestion.correctIndex]}`
                          : isCorrect
                            ? 'Resposta correta'
                            : `Resposta incorreta · Gabarito: Alternativa ${OPTION_LETTERS[currentQuestion.correctIndex]}`}
                      </span>
                    </div>

                    <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      {currentQuestion.explanation}
                    </p>

                    <div className="mt-3 border-t border-slate-200/70 pt-3 text-xs text-slate-600 dark:border-slate-700/70 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Fonte: {currentQuestion.sourceLabel}
                      </span>
                      <span aria-hidden="true"> — </span>
                      <span>{currentQuestion.sourceDetail}</span>
                    </div>
                  </div>
                )}

                {/* Navigation Footer */}
                <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={currentIndex === 0}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Anterior</span>
                  </button>

                  <div className="flex items-center gap-3">
                    {!hasAnswered && (
                      <button
                        type="button"
                        onClick={() => setShowHint((prev) => !prev)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <HelpCircle className="h-4 w-4" aria-hidden="true" />
                        <span>{showHint ? 'Ocultar dica' : 'Ver dica'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleNext}
                      disabled={!hasAnswered}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                    >
                      <span>
                        {currentIndex + 1 === activeQuestions.length
                          ? 'Ver resultado final'
                          : 'Próxima questão'}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {showHint && !hasAnswered && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                    <strong className="font-semibold text-slate-900 dark:text-slate-50">
                      Dica conceitual:{' '}
                    </strong>
                    {currentQuestion.hint}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Diagnostic Results View */
            <div
              data-reveal=""
              className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="grid grid-cols-1 gap-8 border-b border-slate-200 pb-8 lg:grid-cols-12 lg:items-center dark:border-slate-800">
                <div className="lg:col-span-7">
                  <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
                    Diagnóstico de Desempenho
                  </p>
                  <h3 className="mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl dark:text-slate-50">
                    {getMasteryVerdict(accuracyPct).title}
                  </h3>
                  <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {getMasteryVerdict(accuracyPct).description}
                  </p>

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => resetQuizState(false)}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Refazer quiz completo</span>
                    </button>

                    {wrongQuestions.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRetryWrong}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                      >
                        <Target className="h-4 w-4" aria-hidden="true" />
                        <span>Praticar apenas as {wrongQuestions.length} erradas</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 lg:col-span-5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/70">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Pontuação</span>
                    <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                      {correctCount}/{activeQuestions.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/70">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Acurácia</span>
                    <p className="mt-1 font-mono text-2xl font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                      {accuracyPct}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/70">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Para revisar</span>
                    <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                      {wrongQuestions.length}
                    </p>
                  </div>
                </div>
              </div>

              {/* Breakdown by Knowledge Axis */}
              <div className="mt-8">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Desempenho por eixo temático
                </h4>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {axisBreakdown.map((item) => (
                    <div
                      key={item.id}
                      data-reveal=""
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {item.shortTitle}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {item.correct}/{item.total} ({item.pct}%)
                        </span>
                      </div>
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            item.pct >= 75
                              ? 'bg-emerald-600'
                              : item.pct >= 50
                                ? 'bg-sky-600'
                                : 'bg-amber-600'
                          }`}
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Question-by-Question Review */}
              <div className="mt-10 border-t border-slate-200 pt-8 dark:border-slate-800">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <BookOpen
                      className="h-4 w-4 text-slate-700 dark:text-slate-300"
                      aria-hidden="true"
                    />
                    <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Gabarito comentado e fontes
                    </h4>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-800">
                    {(
                      [
                        { id: 'all', label: 'Todas' },
                        { id: 'wrong', label: `Erradas (${wrongQuestions.length})` },
                        { id: 'correct', label: `Corretas (${correctCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setReviewFilter(tab.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          reviewFilter === tab.id
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-6 divide-y divide-slate-200 dark:divide-slate-800">
                  {activeQuestions
                    .filter((q) => {
                      const ok = answers[q.id] === q.correctIndex;
                      if (reviewFilter === 'wrong') return !ok;
                      if (reviewFilter === 'correct') return ok;
                      return true;
                    })
                    .map((q, idx) => {
                      const userChoice = answers[q.id];
                      const ok = userChoice === q.correctIndex;

                      return (
                        <article key={q.id} className="py-5 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                              #{String(idx + 1).padStart(2, '0')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                ok
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-700 dark:text-red-400'
                              }`}
                            >
                              {ok ? (
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {ok ? 'Correta' : 'Incorreta'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {q.sourceLabel}
                            </span>
                          </div>

                          <h5 className="mt-2 text-sm font-semibold text-slate-900 sm:text-base dark:text-slate-100">
                            {q.prompt}
                          </h5>

                          <div className="mt-2.5 space-y-1 text-xs sm:text-sm">
                            {!ok && (
                              <p className="text-red-700 dark:text-red-400">
                                <span className="font-semibold">Sua resposta: </span>
                                {userChoice !== undefined && userChoice >= 0
                                  ? `${OPTION_LETTERS[userChoice]}) ${q.options[userChoice]}`
                                  : 'Tempo esgotado (não respondida)'}
                              </p>
                            )}
                            <p className="text-emerald-800 dark:text-emerald-300">
                              <span className="font-semibold">Gabarito: </span>
                              {OPTION_LETTERS[q.correctIndex]}) {q.options[q.correctIndex]}
                            </p>
                          </div>

                          <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
                            {q.explanation}
                          </p>
                        </article>
                      );
                    })}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Individual Mode Progress & Question Navigator Modal */}
      {individualRankingOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-label="Desempenho e navegação rápida"
          onClick={() => setIndividualRankingOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Painel da avaliação
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIndividualRankingOpen(false)}
                aria-label="Fechar painel"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
                <span className="text-xs text-slate-500 dark:text-slate-400">Acertos atuais</span>
                <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                  {correctCount}
                  <span className="text-sm font-normal text-slate-400">
                    /{answeredCount || 0}
                  </span>
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
                <span className="text-xs text-slate-500 dark:text-slate-400">Aproveitamento</span>
                <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                  {answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0}%
                </p>
              </div>
            </div>

            <div className="mt-5">
              <p className="mb-2.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                Navegação rápida ({answeredCount}/{activeQuestions.length} respondidas)
              </p>
              <div className="grid grid-cols-4 gap-2">
                {activeQuestions.map((q, idx) => {
                  const ans = answers[q.id];
                  const isCurrent = idx === currentIndex;
                  const qCorrect = ans !== undefined && ans === q.correctIndex;
                  const qWrong = ans !== undefined && ans !== q.correctIndex;

                  let btnClass =
                    'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700';
                  if (qCorrect) {
                    btnClass =
                      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
                  } else if (qWrong) {
                    btnClass =
                      'border-red-200 bg-red-50 text-red-800 dark:border-red-700 dark:bg-red-950/60 dark:text-red-300';
                  }
                  if (isCurrent) {
                    btnClass +=
                      ' ring-2 ring-sky-600 ring-offset-1 dark:ring-offset-slate-900 font-bold';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setShowHint(false);
                        setCurrentIndex(idx);
                        setIndividualRankingOpen(false);
                      }}
                      className={`flex h-10 items-center justify-center rounded-lg border font-mono text-xs transition-all tabular-nums ${btnClass}`}
                      aria-label={`Ir para questão ${idx + 1}`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      <QrCodeModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        url={qrUrl}
        onChangeUrl={setQrUrl}
        onResetUrl={() => setQrUrl(getDefaultQuizUrl())}
      />
    </section>
  );
}
