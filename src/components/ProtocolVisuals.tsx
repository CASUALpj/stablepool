import React from 'react';
import { Layers, Search, Wallet } from 'lucide-react';

interface VisualProps {
  className?: string;
}

const INK = '#141414';
const MUTED = '#858178';
const ACCENT = '#3B38F5';
const LINE = '#D8D4CA';

/** Minimal geometric brand mark representing fixed-rate paired pools */
export const ProtocolMark: React.FC<VisualProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="3" width="22" height="22" rx="6" />
    <path d="M8.5 11.5h11" stroke={ACCENT} strokeWidth="2.1" />
    <path d="M17 9l2.5 2.5L17 14" stroke={ACCENT} strokeWidth="2.1" />
    <path d="M19.5 16.5h-11" strokeWidth="2.1" />
    <path d="M11 14l-2.5 2.5L11 19" strokeWidth="2.1" />
  </svg>
);

/** Clean EIP-1167 Factory -> Minimal Proxy Clones technical diagram */
export const FactoryArchitectureDiagram: React.FC<VisualProps> = ({
  className = 'w-full max-w-[420px] h-auto',
}) => (
  <svg
    viewBox="0 0 420 176"
    fill="none"
    className={className}
    role="img"
    aria-label="Diagram showing one CSstablePool implementation delegating to multiple EIP-1167 minimal proxy pool clones"
  >
    {/* Implementation node */}
    <rect x="20" y="50" width="128" height="76" rx="8" fill="#FFFFFF" stroke={INK} strokeWidth="1.5" />
    <rect x="32" y="62" width="104" height="20" rx="4" fill="#F2F1FF" stroke={ACCENT} strokeWidth="1.2" />
    <text
      x="84"
      y="75.5"
      textAnchor="middle"
      fill={ACCENT}
      fontSize="9.5"
      fontWeight="600"
      fontFamily="IBM Plex Mono, monospace"
    >
      IMPLEMENTATION
    </text>
    <path d="M34 96h76M34 108h52" stroke={LINE} strokeWidth="2" strokeLinecap="round" />

    {/* Connector lines */}
    <path d="M148 88h42" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="4 3" />
    <path d="M190 88V36h44" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="4 3" />
    <path d="M190 88h44" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="4 3" />
    <path d="M190 88v52h44" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="4 3" />
    <circle cx="190" cy="88" r="3" fill={ACCENT} />

    {/* Arrow tips */}
    <path d="M229 32l5 4-5 4M229 84l5 4-5 4M229 136l5 4-5 4" stroke={ACCENT} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />

    {/* Clone A */}
    <rect x="236" y="18" width="164" height="36" rx="6" fill="#FFFFFF" stroke={INK} strokeWidth="1.3" />
    <text x="252" y="34" fill={INK} fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
      Pool Clone A
    </text>
    <text x="252" y="46" fill={MUTED} fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
      main: ETH · fee: 0.30%
    </text>

    {/* Clone B */}
    <rect x="236" y="70" width="164" height="36" rx="6" fill="#FFFFFF" stroke={INK} strokeWidth="1.3" />
    <text x="252" y="86" fill={INK} fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
      Pool Clone B
    </text>
    <text x="252" y="98" fill={MUTED} fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
      main: ERC-20 · proxy
    </text>

    {/* Clone C */}
    <rect x="236" y="122" width="164" height="36" rx="6" fill="#FFFFFF" stroke={LINE} strokeWidth="1.3" strokeDasharray="4 3" />
    <text x="252" y="138" fill={MUTED} fontSize="10" fontWeight="500" fontFamily="IBM Plex Mono, monospace">
      New Clone …
    </text>
    <text x="252" y="150" fill="#A29E95" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
      createPool(mainToken)
    </text>
  </svg>
);

/** Create Pool: Minimal proxy deployment flow diagram */
export const CloneFlowDiagram: React.FC<VisualProps> = ({ className = 'w-full max-w-[300px] h-auto' }) => (
  <svg
    viewBox="0 0 300 132"
    fill="none"
    className={className}
    role="img"
    aria-label="Deployment flow from Factory createPool call to initialized minimal proxy clone"
  >
    <rect x="16" y="34" width="102" height="64" rx="7" fill="#FFFFFF" stroke={INK} strokeWidth="1.4" />
    <text x="67" y="61" textAnchor="middle" fill={INK} fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
      Factory
    </text>
    <text x="67" y="76" textAnchor="middle" fill={MUTED} fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
      createPool()
    </text>

    <path d="M118 66h58" stroke={ACCENT} strokeWidth="1.6" strokeDasharray="4 3" />
    <path d="M170 61l6 5-6 5" stroke={ACCENT} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <text x="147" y="55" textAnchor="middle" fill={ACCENT} fontSize="8" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
      EIP-1167
    </text>

    <rect x="180" y="34" width="104" height="64" rx="7" fill="#FFFFFF" stroke={ACCENT} strokeWidth="1.5" />
    <text x="232" y="61" textAnchor="middle" fill={ACCENT} fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
      New Clone
    </text>
    <text x="232" y="76" textAnchor="middle" fill={MUTED} fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
      initialize()
    </text>
  </svg>
);

/** Liquidity: Reserve floor schematic */
export const ReserveFloorDiagram: React.FC<VisualProps> = ({ className = 'w-full max-w-[300px] h-auto' }) => (
  <svg
    viewBox="0 0 300 132"
    fill="none"
    className={className}
    role="img"
    aria-label="Pool liquidity vault showing swappable depth above the minimum reserve threshold"
  >
    {/* Outer container */}
    <rect x="64" y="18" width="172" height="96" rx="8" fill="#FFFFFF" stroke={INK} strokeWidth="1.4" />
    {/* Swappable liquidity fill */}
    <rect x="72" y="36" width="156" height="44" rx="4" fill="#3B38F5" fillOpacity="0.1" />
    <text x="150" y="62" textAnchor="middle" fill={ACCENT} fontSize="9.5" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
      Swappable Depth
    </text>
    {/* Threshold dashed line */}
    <path d="M52 80h196" stroke={ACCENT} strokeWidth="1.5" strokeDasharray="5 3" />
    {/* Locked floor */}
    <rect x="72" y="84" width="156" height="22" rx="3" fill="#F6F5F1" />
    <text x="150" y="98.5" textAnchor="middle" fill={MUTED} fontSize="8.5" fontWeight="500" fontFamily="IBM Plex Mono, monospace">
      minReserve floor
    </text>
  </svg>
);

/** Admin: Rate guardrails schematic */
export const RateGuardrailDiagram: React.FC<VisualProps> = ({ className = 'w-full max-w-[290px] h-auto' }) => (
  <svg
    viewBox="0 0 290 128"
    fill="none"
    className={className}
    role="img"
    aria-label="Rate update interval and max change percentage bounds diagram"
  >
    <rect x="18" y="20" width="254" height="88" rx="8" fill="#FFFFFF" stroke={INK} strokeWidth="1.4" />
    <path d="M38 46h214" stroke={LINE} strokeWidth="2" strokeLinecap="round" />
    <path d="M38 72h214" stroke={LINE} strokeWidth="2" strokeLinecap="round" />
    <path d="M38 92h130" stroke={LINE} strokeWidth="2" strokeLinecap="round" />

    <rect x="96" y="38" width="76" height="16" rx="4" fill="#F2F1FF" stroke={ACCENT} strokeWidth="1.2" />
    <text x="134" y="49" textAnchor="middle" fill={ACCENT} fontSize="8" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
      maxChangeBps
    </text>

    <circle cx="176" cy="72" r="6" fill="#FFFFFF" stroke={INK} strokeWidth="1.8" />
    <circle cx="176" cy="72" r="2.2" fill={ACCENT} />
    <text x="242" y="95.5" textAnchor="end" fill={MUTED} fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
      minInterval
    </text>
  </svg>
);

/** Clean empty state icon frame */
export const EmptyStateIcon: React.FC<VisualProps> = ({ className = 'w-12 h-12' }) => (
  <div
    className={`rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] flex items-center justify-center text-[#5C5951] ${className}`}
    aria-hidden="true"
  >
    <Search className="w-5 h-5" />
  </div>
);

/** Clean wallet prompt icon frame */
export const WalletStateIcon: React.FC<VisualProps> = ({ className = 'w-12 h-12' }) => (
  <div
    className={`rounded-xl bg-[#F2F1FF] border border-[#D4D2FF] flex items-center justify-center text-[#3B38F5] ${className}`}
    aria-hidden="true"
  >
    <Wallet className="w-5 h-5" />
  </div>
);

/** Formula schematic card graphic */
export const FormulaSchematic: React.FC<VisualProps> = ({ className = 'w-full max-w-[290px] h-auto' }) => (
  <div className={`bg-white border border-[#E2DFD7] rounded-lg p-5 space-y-3 font-mono ${className}`}>
    <div className="flex items-center gap-2 text-xs text-[#5C5951]">
      <Layers className="w-4 h-4 text-[#3B38F5]" />
      <span>Fixed-Rate Integer Formula</span>
    </div>
    <div className="space-y-2 text-[12px] pt-1 border-t border-[#EAE7DF]">
      <div>
        <span className="text-[#858178] block text-[10px]">Main → Comparative</span>
        <span className="text-[#3B38F5] font-medium">(amountInAfterFee × 1e18) / rate</span>
      </div>
      <div>
        <span className="text-[#858178] block text-[10px]">Comparative → Main</span>
        <span className="text-[#141414] font-medium">(amountInAfterFee × rate) / 1e18</span>
      </div>
    </div>
  </div>
);

/** Minimal geometric token badge (native vs ERC-20) */
export const TokenGlyph: React.FC<{ isNative?: boolean; className?: string }> = ({
  isNative = false,
  className = 'w-6 h-6',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke={isNative ? ACCENT : INK}
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" strokeDasharray={isNative ? undefined : '3 2'} />
    {isNative ? (
      <path d="M12 6.5l4 5.5-4 5.5-4-5.5 4-5.5Z" fill={ACCENT} fillOpacity="0.12" />
    ) : (
      <rect x="8.8" y="8.8" width="6.4" height="6.4" rx="1.4" />
    )}
  </svg>
);
