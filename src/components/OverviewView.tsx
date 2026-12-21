import React, { useState } from 'react';
import { ethers } from 'ethers';
import { ArrowRight, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { AddressCopy } from './AddressCopy';
import { EmptyStateIcon, FactoryArchitectureDiagram, TokenGlyph } from './ProtocolVisuals';
import {
  FACTORY_ADDRESS,
  InkNetwork,
  PoolSnapshot,
  formatDuration,
  isNativeAddress,
  shortenAddress,
} from '../lib/contracts';
import { FactoryInfo } from '../lib/poolService';

interface OverviewViewProps {
  network: InkNetwork;
  factoryInfo: FactoryInfo | null;
  factoryLoading: boolean;
  pools: PoolSnapshot[];
  selectedPoolAddress: string | null;
  scanning: boolean;
  scanMessage: string | null;
  onScanFactory: () => void;
  onAddPoolAddress: (address: string) => Promise<string | null>;
  onRemovePool: (address: string) => void;
  onSelectPool: (address: string, targetTab?: 'swap' | 'liquidity' | 'admin') => void;
  onGoToCreate: () => void;
  onRefresh: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  network,
  factoryInfo,
  factoryLoading,
  pools,
  selectedPoolAddress,
  scanning,
  scanMessage,
  onScanFactory,
  onAddPoolAddress,
  onRemovePool,
  onSelectPool,
  onGoToCreate,
  onRefresh,
}) => {
  const [poolInput, setPoolInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const handleLoadPool = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = poolInput.trim();
    if (!ethers.isAddress(trimmed)) {
      setInputError('Enter a valid 0x Inkchain pool address.');
      return;
    }
    setInputError(null);
    setAdding(true);
    const err = await onAddPoolAddress(ethers.getAddress(trimmed));
    setAdding(false);
    if (err) {
      setInputError(err);
    } else {
      setPoolInput('');
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero Blueprint Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white border border-[#E2DFD7] rounded-xl p-6 lg:p-8">
        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-[13px] font-medium text-[#5C5951]">
              {network.name} · EIP-1167 Factory &amp; Implementation
            </p>
            <h1 className="text-[clamp(1.75rem,3vw,2.5rem)] font-bold tracking-tight leading-[1.12] text-[#141414]">
              Fixed-rate pools cloned from one contract
            </h1>
            <p className="text-[15px] leading-relaxed text-[#5C5951] max-w-[58ch]">
              Deploy minimal proxy instances of CSstablePool, set exact conversion rates with optional
              rate-change guardrails, accept native or ERC-20 deposits without LP tokens, and swap with
              zero slippage.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onGoToCreate}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#3B38F5] hover:bg-[#2D2AD4] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Pool</span>
            </button>
            <button
              type="button"
              onClick={onScanFactory}
              disabled={scanning}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#141414] bg-[#F6F5F1] hover:bg-[#EAE7DF] border border-[#E2DFD7] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Scanning Logs…' : 'Scan Factory'}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex items-center justify-center bg-[#FAF9F6] border border-[#EAE7DF] rounded-lg p-4 ink-grid-bg">
          <FactoryArchitectureDiagram className="w-full max-w-[420px] h-auto" />
        </div>
      </section>

      {/* Factory Metadata Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#E2DFD7] rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#E2DFD7]">
        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#5C5951]">Factory Address</p>
          <AddressCopy address={FACTORY_ADDRESS} explorerUrl={network.explorerUrl} />
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#5C5951]">On-Chain Bytecode</p>
          <p className="font-mono text-sm tabular-nums font-medium text-[#141414]">
            {factoryLoading
              ? 'Checking RPC…'
              : factoryInfo?.hasCode
              ? 'Verified contract'
              : factoryInfo?.error
              ? 'RPC unreachable'
              : 'Not found on network'}
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#5C5951]">Implementation Target</p>
          <div className="text-sm text-[#141414]">
            {factoryInfo?.hasCode ? (
              <AddressCopy address={factoryInfo.implementation} explorerUrl={network.explorerUrl} />
            ) : (
              <span className="font-mono text-[#858178]">—</span>
            )}
          </div>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#5C5951]">Tracked Pools</p>
          <p className="font-mono text-sm tabular-nums font-medium text-[#141414]">
            {pools.length} {pools.length === 1 ? 'clone' : 'clones'} · Chain {network.chainId}
          </p>
        </div>
      </section>

      {/* Tracked Pools Workspace */}
      <section className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 border-b border-[#E2DFD7]">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-[#141414]">Deployed Pools</h2>
            <p className="text-[13px] text-[#5C5951]">
              Load any EIP-1167 pool clone address or scan factory <span className="font-mono">PoolCreated</span> events.
              {scanMessage && <span className="ml-2 text-[#141414]">· {scanMessage}</span>}
            </p>
          </div>

          <form onSubmit={handleLoadPool} className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-[300px]">
              <Search className="w-4 h-4 text-[#858178] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={poolInput}
                onChange={(e) => {
                  setPoolInput(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Paste pool address 0x…"
                aria-label="Pool clone contract address"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5] transition-colors"
              />
            </div>
            <button
              type="submit"
              disabled={adding}
              className="px-4 py-2 text-sm font-medium text-white bg-[#141414] hover:bg-[#2B2B2B] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              {adding ? 'Loading…' : 'Load Pool'}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="p-2 text-[#5C5951] hover:text-[#141414] border border-[#E2DFD7] rounded-lg hover:bg-[#FAF9F6] transition-colors shrink-0 cursor-pointer"
              aria-label="Refresh pool states"
              title="Refresh all tracked pools"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </form>
        </div>

        {inputError && (
          <div className="px-6 py-2.5 bg-[#FEF2F2] border-b border-[#FECACA] text-xs font-medium text-[#991B1B]">
            {inputError}
          </div>
        )}

        {pools.length === 0 ? (
          <div className="px-6 py-12 flex flex-col items-center text-center gap-4">
            <EmptyStateIcon className="w-12 h-12" />
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-lg font-semibold text-[#141414]">No pools tracked yet</h3>
              <p className="text-sm text-[#5C5951]">
                Scan the Inkchain factory for recent <span className="font-mono">PoolCreated</span> events, paste a
                deployed clone address above, or spawn your own pool directly.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onScanFactory}
                disabled={scanning}
                className="px-4 py-2 text-sm font-medium text-[#141414] bg-[#F6F5F1] hover:bg-[#EAE7DF] border border-[#E2DFD7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {scanning ? 'Scanning…' : 'Scan Factory Logs'}
              </button>
              <button
                type="button"
                onClick={onGoToCreate}
                className="px-4 py-2 text-sm font-medium text-white bg-[#3B38F5] hover:bg-[#2D2AD4] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Create First Pool
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-medium text-[#5C5951]">
                  <th className="py-3 px-6">Pool Clone</th>
                  <th className="py-3 px-4">Main Token</th>
                  <th className="py-3 px-4">Admin</th>
                  <th className="py-3 px-4 text-right">Fee</th>
                  <th className="py-3 px-4">Rate Limits</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE7DF] text-sm">
                {pools.map((pool) => {
                  const isSelected = selectedPoolAddress?.toLowerCase() === pool.address.toLowerCase();
                  return (
                    <tr
                      key={pool.address}
                      className={`transition-colors ${
                        isSelected ? 'bg-[#3B38F5]/[0.04]' : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <td className="py-3.5 px-6">
                        <AddressCopy address={pool.address} explorerUrl={network.explorerUrl} />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-2 whitespace-nowrap">
                          <TokenGlyph
                            isNative={isNativeAddress(pool.mainToken.address)}
                            className="w-5 h-5 shrink-0"
                          />
                          <span className="font-medium text-[#141414]">{pool.mainToken.symbol}</span>
                          <span className="text-xs text-[#858178] font-mono">
                            {pool.mainToken.isNative ? 'native' : shortenAddress(pool.mainToken.address, 4, 3)}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[13px] text-[#5C5951] tabular-nums">
                        {pool.existsOnChain ? shortenAddress(pool.admin) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#141414] whitespace-nowrap">
                        {pool.existsOnChain ? `${(pool.feeBps / 100).toFixed(2)}%` : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#5C5951] whitespace-nowrap tabular-nums">
                        {pool.existsOnChain
                          ? `${formatDuration(pool.minUpdateInterval)} · ${
                              pool.maxRateChangeBps > 0 ? `${(pool.maxRateChangeBps / 100).toFixed(2)}%` : 'No cap'
                            }`
                          : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                        {!pool.existsOnChain ? (
                          <span className="text-[#DC2626]">No bytecode</span>
                        ) : pool.paused ? (
                          <span className="text-[#B45309]">Paused</span>
                        ) : (
                          <span className="text-[#15803D]">Active</span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectPool(pool.address, 'swap')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#3B38F5] hover:bg-[#3B38F5]/10 rounded-md transition-colors cursor-pointer"
                          >
                            <span>Open</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemovePool(pool.address)}
                            className="p-1.5 text-[#858178] hover:text-[#DC2626] rounded-md transition-colors cursor-pointer"
                            aria-label={`Remove pool ${pool.address} from list`}
                            title="Remove from tracked list"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
