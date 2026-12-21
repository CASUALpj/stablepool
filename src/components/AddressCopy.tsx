import React, { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { shortenAddress } from '../lib/contracts';

interface AddressCopyProps {
  address: string;
  explorerUrl?: string;
  short?: boolean;
  className?: string;
}

export const AddressCopy: React.FC<AddressCopyProps> = ({
  address,
  explorerUrl,
  short = true,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[13px] tabular-nums ${className}`}>
      <span className="truncate max-w-[200px]" title={address}>
        {short ? shortenAddress(address) : address}
      </span>
      <button
        type="button"
        onClick={handleCopy}
        className="p-1 text-[#858178] hover:text-[#141414] transition-colors rounded shrink-0 cursor-pointer"
        aria-label={`Copy address ${address}`}
        title={copied ? 'Copied' : 'Copy address'}
      >
        {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
      </button>
      {explorerUrl && (
        <a
          href={`${explorerUrl}/address/${address}`}
          target="_blank"
          rel="noopener noreferrer"
          className="p-1 text-[#858178] hover:text-[#3B38F5] transition-colors rounded shrink-0"
          aria-label="Open on Inkchain explorer"
          title="View on Explorer"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      )}
    </span>
  );
};
