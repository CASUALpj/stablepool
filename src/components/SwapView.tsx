import React, { useMemo, useState } from 'react';
import { ethers } from 'ethers';
import { ArrowDownUp, Loader2, Plus } from 'lucide-react';
import { EmptyStateIcon, TokenGlyph } from './ProtocolVisuals';
import { TxStatus } from './TxBanner';
import {
  CSSTABLE_POOL_ABI,
  ERC20_ABI,
  InkNetwork,
  PoolSnapshot,
  extractErrorMessage,
  formatDecimalInput,
  formatRawAmount,
  quoteSwap,
  rawRateToHumanRate,
  safeParseUnits,
  shortenAddress,
} from '../lib/contracts';

interface SwapViewProps {
  network: InkNetwork;
  pool: PoolSnapshot | null;
  walletAddress: string | null;
  chainId: number | null;
  getSigner: () => Promise<ethers.Signer>;
  onConnectWallet: () => void;
  onSwitchNetwork: () => void;
  onTxStatus: (status: TxStatus) => void;
  onAddCompToken: (address: string) => Promise<string | null>;
  onRefreshPool: () => void;
  onGoToOverview: () => void;
}

export const SwapView: React.FC<SwapViewProps> = ({
  network,
  pool,
  walletAddress,
  chainId,
  getSigner,
  onConnectWallet,
  onSwitchNetwork,
  onTxStatus,
  onAddCompToken,
  onRefreshPool,
  onGoToOverview,
}) => {
  const [direction, setDirection] = useState<'main-to-comp' | 'comp-to-main'>('main-to-comp');
  const [selectedCompAddr, setSelectedCompAddr] = useState<string>('');
  const [amountInput, setAmountInput] = useState('');
  const [addTokenInput, setAddTokenInput] = useState('');
  const [addingToken, setAddingToken] = useState(false);
  const [addTokenErr, setAddTokenErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<'approve' | 'swap' | null>(null);

  const registeredCompTokens = useMemo(
    () => (pool ? pool.comparativeTokens.filter((t) => t.exists) : []),
    [pool]
  );

  const activeComp = useMemo(() => {
    if (!pool) return null;
    if (selectedCompAddr) {
      const match = registeredCompTokens.find(
        (t) => t.meta.address.toLowerCase() === selectedCompAddr.toLowerCase()
      );
      if (match) return match;
    }
    return registeredCompTokens[0] || null;
  }, [pool, registeredCompTokens, selectedCompAddr]);

  if (!pool) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-12 flex flex-col items-center text-center gap-4">
        <EmptyStateIcon className="w-12 h-12" />
        <div className="space-y-1 max-w-md">
          <h2 className="text-xl font-semibold text-[#141414]">Select a pool to swap</h2>
          <p className="text-sm text-[#5C5951]">
            Pick a deployed CSstablePool clone from Overview or load one by address first.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToOverview}
          className="px-4 py-2 text-sm font-medium text-white bg-[#3B38F5] hover:bg-[#2D2AD4] rounded-lg transition-colors cursor-pointer"
        >
          Go to Pools Overview
        </button>
      </div>
    );
  }

  const wrongNetwork = Boolean(walletAddress && chainId !== null && chainId !== network.chainId);

  const tokenIn = direction === 'main-to-comp' ? pool.mainToken : activeComp?.meta || null;
  const tokenOut = direction === 'main-to-comp' ? activeComp?.meta || null : pool.mainToken;

  const balanceIn = direction === 'main-to-comp' ? pool.mainUserWalletBalance : activeComp?.userWalletBalance ?? 0n;
  const allowanceIn = direction === 'main-to-comp' ? pool.mainUserAllowance : activeComp?.userAllowance ?? 0n;
  const poolReserveOut = direction === 'main-to-comp' ? activeComp?.poolBalance ?? 0n : pool.mainPoolBalance;
  const minReserveOut = direction === 'main-to-comp' ? activeComp?.minReserve ?? 0n : 0n;

  const parsedAmountIn = tokenIn ? safeParseUnits(amountInput, tokenIn.decimals) : null;
  const quote =
    parsedAmountIn && activeComp
      ? quoteSwap(parsedAmountIn, pool.feeBps, activeComp.rate, direction)
      : { fee: 0n, amountInAfterFee: 0n, amountOut: 0n };

  const availableOut = poolReserveOut > minReserveOut ? poolReserveOut - minReserveOut : 0n;
  const exceedsLiquidity = quote.amountOut > 0n && quote.amountOut > availableOut;
  const exceedsBalance = Boolean(walletAddress && parsedAmountIn && parsedAmountIn > balanceIn);
  const needsApproval = Boolean(
    walletAddress &&
      tokenIn &&
      !tokenIn.isNative &&
      parsedAmountIn &&
      parsedAmountIn > 0n &&
      allowanceIn < parsedAmountIn
  );

  const handleTrackToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = addTokenInput.trim();
    if (!ethers.isAddress(trimmed)) {
      setAddTokenErr('Enter a valid 0x token address.');
      return;
    }
    setAddTokenErr(null);
    setAddingToken(true);
    const err = await onAddCompToken(ethers.getAddress(trimmed));
    setAddingToken(false);
    if (err) {
      setAddTokenErr(err);
    } else {
      setSelectedCompAddr(ethers.getAddress(trimmed));
      setAddTokenInput('');
    }
  };

  const handleApprove = async () => {
    if (!tokenIn || !parsedAmountIn || !walletAddress) return;
    setBusy('approve');
    try {
      const signer = await getSigner();
      const erc20 = new ethers.Contract(tokenIn.address, ERC20_ABI, signer);
      onTxStatus({ state: 'pending', message: `Approve ${tokenIn.symbol} spending in your wallet…` });
      const tx = await erc20.approve(pool.address, parsedAmountIn);
      onTxStatus({
        state: 'pending',
        message: `Waiting for ${tokenIn.symbol} approval confirmation…`,
        txHash: tx.hash,
      });
      await tx.wait();
      onTxStatus({ state: 'success', message: `${tokenIn.symbol} approved for swap.`, txHash: tx.hash });
      onRefreshPool();
    } catch (err) {
      onTxStatus({ state: 'error', message: extractErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  const handleSwap = async () => {
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (wrongNetwork) {
      onSwitchNetwork();
      return;
    }
    if (!tokenIn || !tokenOut || !parsedAmountIn || parsedAmountIn <= 0n || !activeComp) return;
    if (needsApproval) {
      await handleApprove();
      return;
    }

    setBusy('swap');
    try {
      const signer = await getSigner();
      const contract = new ethers.Contract(pool.address, CSSTABLE_POOL_ABI, signer);
      const overrides = tokenIn.isNative ? { value: parsedAmountIn } : {};
      onTxStatus({ state: 'pending', message: 'Confirm fixed-rate swap in your wallet…' });
      const tx = await contract.swap(tokenIn.address, tokenOut.address, parsedAmountIn, overrides);
      onTxStatus({
        state: 'pending',
        message: `Swapping ${tokenIn.symbol} → ${tokenOut.symbol} on ${network.name}…`,
        txHash: tx.hash,
      });
      await tx.wait();
      onTxStatus({
        state: 'success',
        message: `Swapped ${formatRawAmount(parsedAmountIn, tokenIn.decimals)} ${tokenIn.symbol} for ${formatRawAmount(
          quote.amountOut,
          tokenOut.decimals
        )} ${tokenOut.symbol}.`,
        txHash: tx.hash,
      });
      setAmountInput('');
      onRefreshPool();
    } catch (err) {
      onTxStatus({ state: 'error', message: extractErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Swap Desk */}
      <div className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-xl p-6 lg:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-[#141414]">Fixed-Rate Swap</h1>
            <p className="text-xs font-mono text-[#5C5951] tabular-nums">
              Pool {shortenAddress(pool.address)} · Fee {(pool.feeBps / 100).toFixed(2)}% ·{' '}
              <span className={pool.paused ? 'text-[#B45309] font-medium' : 'text-[#15803D] font-medium'}>
                {pool.paused ? 'Paused' : 'Active'}
              </span>
            </p>
          </div>

          {registeredCompTokens.length > 1 && (
            <select
              value={activeComp?.meta.address || ''}
              onChange={(e) => setSelectedCompAddr(e.target.value)}
              aria-label="Select comparative token"
              className="px-3 py-1.5 text-sm font-medium bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:border-[#3B38F5] cursor-pointer"
            >
              {registeredCompTokens.map((t) => (
                <option key={t.meta.address} value={t.meta.address}>
                  {pool.mainToken.symbol} / {t.meta.symbol}
                </option>
              ))}
            </select>
          )}
        </div>

        {!activeComp ? (
          <div className="p-5 bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg space-y-3">
            <p className="text-sm font-medium text-[#141414]">No comparative tokens registered on this pool yet</p>
            <p className="text-xs text-[#5C5951]">
              Load a comparative token address below to check its on-chain rate, or add a new token from the Admin tab.
            </p>
            <form onSubmit={handleTrackToken} className="flex gap-2">
              <input
                type="text"
                value={addTokenInput}
                onChange={(e) => setAddTokenInput(e.target.value)}
                placeholder="Comparative token 0x…"
                className="flex-1 px-3 py-2 text-sm font-mono bg-white border border-[#E2DFD7] rounded-lg focus:border-[#3B38F5]"
              />
              <button
                type="submit"
                disabled={addingToken}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#141414] hover:bg-[#2B2B2B] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{addingToken ? 'Checking…' : 'Check Token'}</span>
              </button>
            </form>
            {addTokenErr && <p className="text-xs text-[#DC2626]">{addTokenErr}</p>}
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* You Pay */}
            <div className="p-4 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs text-[#5C5951]">
                <span>You pay</span>
                <button
                  type="button"
                  onClick={() => {
                    if (tokenIn) {
                      setAmountInput(formatDecimalInput(ethers.formatUnits(balanceIn, tokenIn.decimals)));
                    }
                  }}
                  className="font-mono tabular-nums hover:text-[#3B38F5] transition-colors cursor-pointer"
                >
                  Balance: {tokenIn ? formatRawAmount(balanceIn, tokenIn.decimals) : '0'}
                </button>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => setAmountInput(formatDecimalInput(e.target.value))}
                  placeholder="0.00"
                  aria-label="Amount to swap in"
                  className="flex-1 min-w-0 bg-transparent text-2xl font-mono font-medium tabular-nums text-[#141414] placeholder:text-[#A9A59B] focus:outline-none"
                />
                {tokenIn && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-[#E2DFD7] rounded-lg shrink-0">
                    <TokenGlyph isNative={tokenIn.isNative} className="w-5 h-5" />
                    <span className="text-sm font-semibold text-[#141414]">{tokenIn.symbol}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Direction Flip */}
            <div className="flex justify-center -my-1 relative z-10">
              <button
                type="button"
                onClick={() => {
                  setDirection((d) => (d === 'main-to-comp' ? 'comp-to-main' : 'main-to-comp'));
                  setAmountInput('');
                }}
                aria-label="Flip swap direction"
                className="p-2 bg-white border border-[#E2DFD7] hover:border-[#3B38F5] text-[#141414] hover:text-[#3B38F5] rounded-full transition-colors cursor-pointer"
              >
                <ArrowDownUp className="w-4 h-4" />
              </button>
            </div>

            {/* You Receive */}
            <div className="p-4 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs text-[#5C5951]">
                <span>You receive (fixed rate, zero slippage)</span>
                <span className="font-mono tabular-nums">
                  Available: {tokenOut ? formatRawAmount(availableOut, tokenOut.decimals) : '0'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0 text-2xl font-mono font-medium tabular-nums text-[#141414] truncate">
                  {tokenOut && quote.amountOut > 0n
                    ? formatRawAmount(quote.amountOut, tokenOut.decimals, 8)
                    : '0.00'}
                </div>
                {tokenOut && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-[#E2DFD7] rounded-lg shrink-0">
                    <TokenGlyph isNative={tokenOut.isNative} className="w-5 h-5" />
                    <span className="text-sm font-semibold text-[#141414]">{tokenOut.symbol}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quote Breakdown */}
            <dl className="pt-3 space-y-2 text-[13px] border-t border-[#EAE7DF]">
              <div className="flex items-center justify-between">
                <dt className="text-[#5C5951]">Fixed Rate</dt>
                <dd className="font-mono tabular-nums text-[#141414]">
                  1 {activeComp.meta.symbol} ={' '}
                  {rawRateToHumanRate(activeComp.rate, pool.mainToken.decimals, activeComp.meta.decimals)}{' '}
                  {pool.mainToken.symbol}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#5C5951]">Protocol Fee ({(pool.feeBps / 100).toFixed(2)}%)</dt>
                <dd className="font-mono tabular-nums text-[#141414]">
                  {tokenIn ? `${formatRawAmount(quote.fee, tokenIn.decimals, 6)} ${tokenIn.symbol}` : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#5C5951]">Min Reserve Floor ({tokenOut?.symbol})</dt>
                <dd className="font-mono tabular-nums text-[#141414]">
                  {tokenOut ? `${formatRawAmount(minReserveOut, tokenOut.decimals, 6)} ${tokenOut.symbol}` : '0'}
                </dd>
              </div>
            </dl>

            {/* Safety Messages */}
            {pool.paused && (
              <p className="text-xs font-medium text-[#B45309]">This pool is currently paused by the admin.</p>
            )}
            {exceedsLiquidity && (
              <p className="text-xs font-medium text-[#DC2626]">
                Output exceeds swappable pool liquidity above the min reserve floor.
              </p>
            )}
            {exceedsBalance && (
              <p className="text-xs font-medium text-[#DC2626]">
                Insufficient {tokenIn?.symbol} balance in your connected wallet.
              </p>
            )}

            <button
              type="button"
              onClick={handleSwap}
              disabled={
                busy !== null ||
                (Boolean(walletAddress) &&
                  !wrongNetwork &&
                  (pool.paused ||
                    !parsedAmountIn ||
                    parsedAmountIn <= 0n ||
                    quote.amountOut <= 0n ||
                    exceedsLiquidity ||
                    exceedsBalance))
              }
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#3B38F5] hover:bg-[#2D2AD4] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              {busy === 'approve' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Approving {tokenIn?.symbol}…</span>
                </>
              ) : busy === 'swap' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Executing Swap…</span>
                </>
              ) : !walletAddress ? (
                <span>Connect Wallet to Swap</span>
              ) : wrongNetwork ? (
                <span>Switch to {network.name}</span>
              ) : needsApproval ? (
                <span>Approve {tokenIn?.symbol}</span>
              ) : (
                <span>
                  Swap {tokenIn?.symbol} → {tokenOut?.symbol}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Side Lookup Panel */}
      <aside className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#141414]">Comparative Tokens on Pool</h2>
          <p className="text-xs text-[#5C5951]">
            Swaps only execute between <span className="font-mono">{pool.mainToken.symbol}</span> and a registered
            comparative token.
          </p>
        </div>

        <form onSubmit={handleTrackToken} className="flex gap-2">
          <input
            type="text"
            value={addTokenInput}
            onChange={(e) => {
              setAddTokenInput(e.target.value);
              if (addTokenErr) setAddTokenErr(null);
            }}
            placeholder="Lookup ERC-20 address 0x…"
            className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
          />
          <button
            type="submit"
            disabled={addingToken}
            className="px-3 py-2 text-xs font-medium text-[#141414] bg-[#F6F5F1] hover:bg-[#EAE7DF] border border-[#E2DFD7] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {addingToken ? 'Adding…' : 'Load'}
          </button>
        </form>
        {addTokenErr && <p className="text-xs text-[#DC2626]">{addTokenErr}</p>}

        {pool.comparativeTokens.length === 0 ? (
          <p className="text-xs text-[#858178] py-4 border-t border-[#EAE7DF]">
            No comparative tokens loaded yet. Paste an address above or register one in Admin.
          </p>
        ) : (
          <ul className="divide-y divide-[#EAE7DF] border-t border-[#EAE7DF]">
            {pool.comparativeTokens.map((t) => {
              const isActive = activeComp?.meta.address.toLowerCase() === t.meta.address.toLowerCase();
              return (
                <li key={t.meta.address} className="py-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => t.exists && setSelectedCompAddr(t.meta.address)}
                    disabled={!t.exists}
                    className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer disabled:opacity-50"
                  >
                    <TokenGlyph isNative={t.meta.isNative} className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${isActive ? 'text-[#3B38F5]' : 'text-[#141414]'}`}>
                        {t.meta.symbol}
                      </p>
                      <p className="font-mono text-[11px] text-[#858178] tabular-nums">
                        {t.exists
                          ? `1 = ${rawRateToHumanRate(t.rate, pool.mainToken.decimals, t.meta.decimals)} ${pool.mainToken.symbol}`
                          : 'Not registered'}
                      </p>
                    </div>
                  </button>
                  <div className="text-right font-mono text-xs tabular-nums text-[#5C5951] shrink-0">
                    {formatRawAmount(t.poolBalance, t.meta.decimals, 4)}
                    <span className="block text-[11px] text-[#858178]">in pool</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
};
