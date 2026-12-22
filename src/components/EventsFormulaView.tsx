import React, { useMemo, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { FormulaSchematic } from './ProtocolVisuals';
import {
  FACTORY_ADDRESS,
  InkNetwork,
  ParsedEventRecord,
  PoolSnapshot,
  formatDecimalInput,
  formatIntegerWithCommas,
  formatRawAmount,
  humanRateToRawRate,
  quoteSwap,
  safeParseUnits,
  shortenAddress,
} from '../lib/contracts';

interface EventsFormulaViewProps {
  network: InkNetwork;
  pool: PoolSnapshot | null;
  events: ParsedEventRecord[];
  eventsLoading: boolean;
  onRefreshEvents: (target: 'factory' | 'pool') => void;
}

export const EventsFormulaView: React.FC<EventsFormulaViewProps> = ({
  network,
  pool,
  events,
  eventsLoading,
  onRefreshEvents,
}) => {
  const [source, setSource] = useState<'factory' | 'pool'>(pool ? 'pool' : 'factory');
  const [calcMainDec, setCalcMainDec] = useState(18);
  const [calcCompDec, setCalcCompDec] = useState(6);
  const [calcFeeBps, setCalcFeeBps] = useState(30);
  const [calcHumanRate, setCalcHumanRate] = useState('0.0003125');
  const [calcAmountIn, setCalcAmountIn] = useState('1');
  const [calcDir, setCalcDir] = useState<'main-to-comp' | 'comp-to-main'>('main-to-comp');

  const rawRate = useMemo(
    () => humanRateToRawRate(calcHumanRate, calcMainDec, calcCompDec),
    [calcHumanRate, calcMainDec, calcCompDec]
  );

  const amountInRaw = useMemo(
    () => safeParseUnits(calcAmountIn, calcDir === 'main-to-comp' ? calcMainDec : calcCompDec),
    [calcAmountIn, calcDir, calcMainDec, calcCompDec]
  );

  const calcResult = useMemo(() => {
    if (!rawRate || !amountInRaw || rawRate <= 0n || amountInRaw <= 0n) return null;
    return quoteSwap(amountInRaw, calcFeeBps, rawRate, calcDir);
  }, [rawRate, amountInRaw, calcFeeBps, calcDir]);

  const handleSourceChange = (next: 'factory' | 'pool') => {
    setSource(next);
    onRefreshEvents(next);
  };

  return (
    <div className="space-y-6">
      {/* Formula Sandbox */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white border border-[#E2DFD7] rounded-xl p-6 lg:p-8 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-[#141414]">Rate Formula &amp; Events</h1>
            <p className="text-sm text-[#5C5951]">
              Exact integer math used by CSstablePool on-chain. <span className="font-mono text-[#141414]">rate</span>{' '}
              is always main raw units per <span className="font-mono text-[#141414]">1e18</span> comparative raw units.
            </p>
          </div>

          <div className="inline-flex p-1 bg-[#F6F5F1] border border-[#E2DFD7] rounded-lg">
            <button
              type="button"
              onClick={() => setCalcDir('main-to-comp')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                calcDir === 'main-to-comp' ? 'bg-white text-[#141414] shadow-xs' : 'text-[#5C5951] hover:text-[#141414]'
              }`}
            >
              Main → Comparative
            </button>
            <button
              type="button"
              onClick={() => setCalcDir('comp-to-main')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                calcDir === 'comp-to-main' ? 'bg-white text-[#141414] shadow-xs' : 'text-[#5C5951] hover:text-[#141414]'
              }`}
            >
              Comparative → Main
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5951] mb-1">Main Decimals</label>
              <input
                type="number"
                min={0}
                max={18}
                value={calcMainDec}
                onChange={(e) => setCalcMainDec(Math.max(0, Math.min(18, Number(e.target.value) || 0)))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C5951] mb-1">Comp Decimals</label>
              <input
                type="number"
                min={0}
                max={18}
                value={calcCompDec}
                onChange={(e) => setCalcCompDec(Math.max(0, Math.min(18, Number(e.target.value) || 0)))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C5951] mb-1">Fee (bps)</label>
              <input
                type="number"
                min={0}
                max={1000}
                value={calcFeeBps}
                onChange={(e) => setCalcFeeBps(Math.max(0, Math.min(1000, Number(e.target.value) || 0)))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#5C5951] mb-1">
                Human Rate (main per 1 comp)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={calcHumanRate}
                onChange={(e) => setCalcHumanRate(formatDecimalInput(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C5951] mb-1">
                Amount In ({calcDir === 'main-to-comp' ? 'Main' : 'Comp'})
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={calcAmountIn}
                onChange={(e) => setCalcAmountIn(formatDecimalInput(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg"
              />
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#EAE7DF] text-xs">
            <div>
              <dt className="text-[#5C5951]">Encoded raw rate</dt>
              <dd className="font-mono text-[13px] text-[#141414] mt-0.5 break-all tabular-nums">
                {rawRate !== null ? formatIntegerWithCommas(rawRate) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[#5C5951]">Fee deducted</dt>
              <dd className="font-mono text-[13px] text-[#141414] mt-0.5 tabular-nums">
                {calcResult
                  ? formatRawAmount(calcResult.fee, calcDir === 'main-to-comp' ? calcMainDec : calcCompDec, 8)
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[#5C5951]">Estimated amountOut</dt>
              <dd className="font-mono text-[13px] font-semibold text-[#3B38F5] mt-0.5 tabular-nums">
                {calcResult
                  ? formatRawAmount(calcResult.amountOut, calcDir === 'main-to-comp' ? calcCompDec : calcMainDec, 8)
                  : '—'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-5 flex flex-col items-center justify-center bg-[#FAF9F6] border border-[#EAE7DF] rounded-lg p-5 gap-4 ink-grid-bg">
          <FormulaSchematic />
        </div>
      </section>

      {/* On-Chain Events Table */}
      <section className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 p-6 border-b border-[#E2DFD7]">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#141414]">Recent On-Chain Events</h2>
            <p className="text-xs font-mono text-[#5C5951] tabular-nums">
              Reading {source === 'factory' ? `Factory ${shortenAddress(FACTORY_ADDRESS)}` : pool ? `Pool ${shortenAddress(pool.address)}` : 'Factory'} on {network.name}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 bg-[#F6F5F1] border border-[#E2DFD7] rounded-lg">
              <button
                type="button"
                onClick={() => handleSourceChange('factory')}
                className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  source === 'factory' ? 'bg-white text-[#141414] shadow-xs' : 'text-[#5C5951]'
                }`}
              >
                Factory Logs
              </button>
              <button
                type="button"
                disabled={!pool}
                onClick={() => handleSourceChange('pool')}
                className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                  source === 'pool' ? 'bg-white text-[#141414] shadow-xs' : 'text-[#5C5951]'
                }`}
              >
                Active Pool Logs
              </button>
            </div>
            <button
              type="button"
              onClick={() => onRefreshEvents(source)}
              disabled={eventsLoading}
              className="p-2 border border-[#E2DFD7] rounded-lg hover:bg-[#FAF9F6] text-[#5C5951] cursor-pointer"
              aria-label="Refresh event logs"
            >
              <RefreshCw className={`w-4 h-4 ${eventsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {eventsLoading ? (
          <div className="p-8 space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-9 bg-[#F6F5F1] rounded-md animate-pulse" />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#5C5951]">
            No CSstablePool events found in the recent block window on {network.name}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-medium text-[#5C5951]">
                  <th className="py-3 px-6">Event</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4 text-right">Block</th>
                  <th className="py-3 px-6 text-right">Transaction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE7DF] text-sm">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-6 font-mono text-xs font-semibold text-[#141414] whitespace-nowrap">
                      {ev.eventName}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5C5951]">{ev.summary}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#5C5951] whitespace-nowrap">
                      {ev.blockNumber.toLocaleString()}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <a
                        href={`${network.explorerUrl}/tx/${ev.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs text-[#3B38F5] hover:underline"
                      >
                        <span>{shortenAddress(ev.txHash, 6, 4)}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
