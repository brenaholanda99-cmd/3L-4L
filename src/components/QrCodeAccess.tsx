import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Maximize2, QrCode, RotateCcw, X } from 'lucide-react';

function getDefaultQuizUrl(): string {
  if (typeof window === 'undefined' || !window.location.protocol.startsWith('http')) {
    return 'https://ais-pre-ry4h4c2nzcdruz6rmm6set-52358408411.us-east5.run.app/#quiz';
  }
  return `${window.location.origin}${window.location.pathname}#quiz`;
}

interface QrPreviewBoxProps {
  url: string;
  sizeClass?: string;
}

function QrPreviewBox({ url, sizeClass = 'h-44 w-44' }: QrPreviewBoxProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');

  useEffect(() => {
    let active = true;
    const trimmed = url.trim();
    if (!trimmed) {
      setDataUrl('');
      setQrError('Informe um link válido para gerar o QR Code.');
      return;
    }

    QRCode.toDataURL(trimmed, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((result) => {
        if (!active) return;
        setDataUrl(result);
        setQrError('');
      })
      .catch(() => {
        if (!active) return;
        setDataUrl('');
        setQrError('Não foi possível gerar o QR Code para este endereço.');
      });

    return () => {
      active = false;
    };
  }, [url]);

  return (
    <div
      className={`flex items-center justify-center rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 ${sizeClass}`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR Code de acesso rápido para ${url}`}
          className="h-full w-full object-contain"
        />
      ) : (
        <div className="flex flex-col items-center justify-center px-3 text-center text-xs text-slate-500">
          <QrCode className="h-8 w-8 text-slate-400" aria-hidden="true" />
          <span className="mt-2">{qrError || 'Gerando QR Code...'}</span>
        </div>
      )}
    </div>
  );
}

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  onChangeUrl: (next: string) => void;
  onResetUrl: () => void;
}

export function QrCodeModal({
  isOpen,
  onClose,
  url,
  onChangeUrl,
  onResetUrl,
}: QrCodeModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPng = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    try {
      const pngUrl = await QRCode.toDataURL(trimmed, {
        width: 720,
        margin: 3,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = 'qrcode-quiz-terceirizacao-quarteirizacao.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Ignore download failures silently
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs dark:bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8 dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
              Acesso Rápido em Sala · Celular ou Tablet
            </p>
            <h3
              id="qr-modal-title"
              className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100"
            >
              QR Code do Quiz para as 8 Equipes
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de QR Code"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center">
          <QrPreviewBox url={url} sizeClass="h-64 w-64 sm:h-72 sm:w-72" />
          <p className="mt-3 text-center text-xs text-slate-600 dark:text-slate-400">
            Aponte a câmera do celular para abrir diretamente a área do quiz.
          </p>
        </div>

        {/* Editable link field */}
        <div className="mt-6">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="qr-modal-url"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Link de destino do QR Code
            </label>
            <button
              type="button"
              onClick={onResetUrl}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline dark:text-sky-400"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Usar endereço atual</span>
            </button>
          </div>
          <input
            id="qr-modal-url"
            type="url"
            value={url}
            onChange={(e) => onChangeUrl(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-sky-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950"
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Link copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copiar link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Baixar PNG para slides</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface QrCodeSetupCardProps {
  url: string;
  onOpenProjector: () => void;
}

export function QrCodeSetupCard({ url, onOpenProjector }: QrCodeSetupCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPng = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    try {
      const pngUrl = await QRCode.toDataURL(trimmed, {
        width: 720,
        margin: 3,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = 'qrcode-quiz-terceirizacao-quarteirizacao.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Ignore download failures silently
    }
  };

  return (
    <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-800/50">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <QrPreviewBox url={url} sizeClass="h-32 w-32 shrink-0" />
          <div className="max-w-lg">
            <p className="text-xs font-medium tracking-wide text-sky-700 dark:text-sky-400">
              Acesso instantâneo para as 8 duplas
            </p>
            <h4 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
              QR Code de acesso rápido ao quiz
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Projete o código na tela para que todas as duplas abram o quiz no celular, ou baixe o
              arquivo PNG para inserir diretamente nos slides da apresentação.
            </p>
            <p className="mt-2 truncate font-mono text-[11px] text-slate-500 max-w-md dark:text-slate-400">
              {url}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch shrink-0">
          <button
            type="button"
            onClick={onOpenProjector}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-700"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ampliar na tela</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copiar link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Baixar PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export { getDefaultQuizUrl };
