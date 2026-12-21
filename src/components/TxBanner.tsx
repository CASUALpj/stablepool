import React from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, Loader2, X } from 'lucide-react';

export type TxStatus =
  | { state: 'idle' }
  | { state: 'pending'; message: string; txHash?: string }
  | { state: 'success'; message: string; txHash?: string }
  | { state: 'error'; message: string };

interface TxBannerProps {
  status: TxStatus;
  explorerUrl: string;
  onDismiss: () => void;
}

export const TxBanner: React.FC<TxBannerProps> = ({ status, explorerUrl, onDismiss }) => {
  if (status.state === 'idle') return null;

  const styles =
    status.state === 'success'
      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
      : status.state === 'error'
      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]'
      : 'bg-[#FFFFFF] border-[#CFCBFF] text-[#141414]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start justify-between gap-4 px-4 py-3 border rounded-lg text-sm ${styles}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {status.state === 'pending' && (
          <Loader2 className="w-4 h-4 mt-0.5 shrink-0 animate-spin text-[#3B38F5]" />
        )}
        {status.state === 'success' && (
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#15803D]" />
        )}
        {status.state === 'error' && (
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#DC2626]" />
        )}
        <div className="min-w-0">
          <p className="font-medium break-words">{status.message}</p>
          {status.state !== 'error' && status.txHash && (
            <a
              href={`${explorerUrl}/tx/${status.txHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 mt-1 font-mono text-xs underline underline-offset-2 text-[#3B38F5] hover:text-[#2D2AD4]"
            >
              <span>View transaction on explorer</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="p-1 opacity-70 hover:opacity-100 transition-opacity shrink-0 cursor-pointer"
        aria-label="Dismiss message"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
