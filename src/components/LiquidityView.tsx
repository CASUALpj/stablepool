import React, { useState } from 'react';
import { ethers } from 'ethers';
import { Loader2, Plus } from 'lucide-react';
import { EmptyStateIcon, ReserveFloorDiagram, TokenGlyph } from './ProtocolVisuals';
import { TxStatus } from './TxBanner';
import {
  CSSTABLE_POOL_ABI,
  ERC20_ABI,
  InkNetwork,
  PoolSnapshot,
  TokenMeta,
  extractErrorMessage,
  formatDecimalInput,
  formatRawAmount,
  safeParseUnits,
  shortenAddress,
} from '../lib/contracts';

interface LiquidityViewProps {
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

export const LiquidityView: React.FC<LiquidityViewProps> = ({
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
  const [action, setAction] = useState<'deposit' | 'withdraw'>('deposit');
  const [selectedTokenAddr, setSelectedTokenAddr] = useState<string>('');
  const [amountInput, setAmountInput] = useState('');
  const [newTokenAddr, setNewTokenAddr] = useState('');
  const [newTokenErr, setNewTokenErr] = useState<string | null>(null);
  const [addingToken, setAddingToken] = useState(false);
  const [busy, setBusy] = useState<'approve' | 'tx' | null>(null);

  if (!pool) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-12 flex flex-col items-center text-center gap-4">
        <EmptyStateIcon className="w-12 h-12" />
        <div className="space-y-1 max-w-md">
          <h2 className="text-xl font-semibold text-[#141414]">Select a pool to manage liquidity</h2>
          <p className="text-sm text-[#5C5951]">
            Choose a CSstablePool clone from Overview to deposit or withdraw native ETH or ERC-20 liquidity.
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

  const tokenOptions: Array<{
    meta: TokenMeta;
    poolBalance: bigint;
    minReserve: bigint;
    walletBalance: bigint;
    depositBalance: bigint;
    allowance: bigint;
    isMain: boolean;
  }> = [
    {
      meta: pool.mainToken,
      poolBalance: pool.mainPoolBalance,
      minReserve: 0n,
      walletBalance: pool.mainUserWalletBalance,
      depositBalance: pool.mainUserDepositBalance,
      allowance: pool.mainUserAllowance,
      isMain: true,
    },
    ...pool.comparativeTokens.map((t) => ({
      meta: t.meta,
      poolBalance: t.poolBalance,
      minReserve: t.minReserve,
      walletBalance: t.userWalletBalance,
      depositBalance: t.userDepositBalance,
      allowance: t.userAllowance,
      isMain: false,
    })),
  ];

  const activeToken =
    tokenOptions.find((t) => t.meta.address.toLowerCase() === selectedTokenAddr.toLowerCase()) || tokenOptions[0];

  const parsedAmount = safeParseUnits(amountInput, activeToken.meta.decimals);
  const maxForAction = action === 'deposit' ? activeToken.walletBalance : activeToken.depositBalance;
  const exceedsAvailable = Boolean(walletAddress && parsedAmount && parsedAmount > maxForAction);
  const needsApproval = Boolean(
    walletAddress &&
      action === 'deposit' &&
      !activeToken.meta.isNative &&
      parsedAmount &&
      parsedAmount > 0n &&
      activeToken.allowance < parsedAmount
  );

  const handleTrackToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTokenAddr.trim();
    if (!ethers.isAddress(trimmed)) {
      setNewTokenErr('Enter a valid 0x token address.');
      return;
    }
    setNewTokenErr(null);
    setAddingToken(true);
    const err = await onAddCompToken(ethers.getAddress(trimmed));
    setAddingToken(false);
    if (err) {
      setNewTokenErr(err);
    } else {
      setSelectedTokenAddr(ethers.getAddress(trimmed));
      setNewTokenAddr('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (wrongNetwork) {
      onSwitchNetwork();
      return;
    }
    if (!parsedAmount || parsedAmount <= 0n) return;

    try {
      const signer = await getSigner();

      if (action === 'deposit' && needsApproval) {
        setBusy('approve');
        const erc20 = new ethers.Contract(activeToken.meta.address, ERC20_ABI, signer);
        onTxStatus({ state: 'pending', message: `Approve ${activeToken.meta.symbol} in your wallet…` });
        const tx = await erc20.approve(pool.address, parsedAmount);
        onTxStatus({
          state: 'pending',
          message: `Confirming ${activeToken.meta.symbol} approval…`,
          txHash: tx.hash,
        });
        await tx.wait();
        onTxStatus({
          state: 'success',
          message: `${activeToken.meta.symbol} approved. Ready to deposit.`,
          txHash: tx.hash,
        });
        onRefreshPool();
        setBusy(null);
        return;
      }

      setBusy('tx');
      const contract = new ethers.Contract(pool.address, CSSTABLE_POOL_ABI, signer);
      if (action === 'deposit') {
        const overrides = activeToken.meta.isNative ? { value: parsedAmount } : {};
        onTxStatus({ state: 'pending', message: 'Confirm deposit in your wallet…' });
        const tx = await contract.deposit(activeToken.meta.address, parsedAmount, overrides);
        onTxStatus({
          state: 'pending',
          message: `Depositing ${formatRawAmount(parsedAmount, activeToken.meta.decimals)} ${activeToken.meta.symbol}…`,
          txHash: tx.hash,
        });
        await tx.wait();
        onTxStatus({
          state: 'success',
          message: `Deposited ${formatRawAmount(parsedAmount, activeToken.meta.decimals)} ${activeToken.meta.symbol} into pool.`,
          txHash: tx.hash,
        });
      } else {
        onTxStatus({ state: 'pending', message: 'Confirm withdraw in your wallet…' });
        const tx = await contract.withdraw(activeToken.meta.address, parsedAmount);
        onTxStatus({
          state: 'pending',
          message: `Withdrawing ${formatRawAmount(parsedAmount, activeToken.meta.decimals)} ${activeToken.meta.symbol}…`,
          txHash: tx.hash,
        });
        await tx.wait();
        onTxStatus({
          state: 'success',
          message: `Withdrew ${formatRawAmount(parsedAmount, activeToken.meta.decimals)} ${activeToken.meta.symbol} from pool.`,
          txHash: tx.hash,
        });
      }
      setAmountInput('');
      onRefreshPool();
    } catch (err) {
      onTxStatus({ state: 'error', message: extractErrorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Deposit / Withdraw Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-xl p-6 lg:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-[#141414]">Pool Liquidity</h1>
              <p className="text-xs font-mono text-[#5C5951] tabular-nums">
                Internal accounting (no LP tokens) · Pool {shortenAddress(pool.address)}
              </p>
            </div>

            <div className="inline-flex p-1 bg-[#F6F5F1] border border-[#E2DFD7] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setAction('deposit');
                  setAmountInput('');
                }}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  action === 'deposit' ? 'bg-white text-[#141414] shadow-xs' : 'text-[#5C5951] hover:text-[#141414]'
                }`}
              >
                Deposit
              </button>
              <button
                type="button"
                onClick={() => {
                  setAction('withdraw');
                  setAmountInput('');
                }}
                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  action === 'withdraw' ? 'bg-white text-[#141414] shadow-xs' : 'text-[#5C5951] hover:text-[#141414]'
                }`}
              >
                Withdraw
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="liq-token-select" className="block text-xs font-medium text-[#5C5951]">
              Asset
            </label>
            <select
              id="liq-token-select"
              value={activeToken.meta.address}
              onChange={(e) => {
                setSelectedTokenAddr(e.target.value);
                setAmountInput('');
              }}
              className="w-full px-3.5 py-2.5 text-sm font-medium bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5] cursor-pointer"
            >
              {tokenOptions.map((opt) => (
                <option key={opt.meta.address} value={opt.meta.address}>
                  {opt.meta.symbol} — {opt.isMain ? 'Main Token' : 'Comparative Token'} ({opt.meta.decimals} dec)
                </option>
              ))}
            </select>
          </div>

          <div className="p-4 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-2">
            <div className="flex items-center justify-between text-xs text-[#5C5951]">
              <span>{action === 'deposit' ? 'Deposit amount' : 'Withdraw amount'}</span>
              <button
                type="button"
                onClick={() =>
                  setAmountInput(formatDecimalInput(ethers.formatUnits(maxForAction, activeToken.meta.decimals)))
                }
                className="font-mono tabular-nums hover:text-[#3B38F5] cursor-pointer"
              >
                {action === 'deposit' ? 'Wallet' : 'Deposited'}:{' '}
                {formatRawAmount(maxForAction, activeToken.meta.decimals)} {activeToken.meta.symbol}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(formatDecimalInput(e.target.value))}
                placeholder="0.00"
                className="flex-1 min-w-0 bg-transparent text-2xl font-mono font-medium tabular-nums text-[#141414] placeholder:text-[#A9A59B] focus:outline-none"
              />
              <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-[#E2DFD7] rounded-lg shrink-0 text-sm font-semibold">
                <TokenGlyph isNative={activeToken.meta.isNative} className="w-5 h-5" />
                {activeToken.meta.symbol}
              </span>
            </div>
          </div>

          {exceedsAvailable && (
            <p className="text-xs font-medium text-[#DC2626]">
              Amount exceeds your {action === 'deposit' ? 'wallet balance' : 'recorded pool deposit'}.
            </p>
          )}

          <button
            type="submit"
            disabled={
              busy !== null ||
              (Boolean(walletAddress) && !wrongNetwork && (!parsedAmount || parsedAmount <= 0n || exceedsAvailable))
            }
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#3B38F5] hover:bg-[#2D2AD4] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {busy === 'approve' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Approving {activeToken.meta.symbol}…</span>
              </>
            ) : busy === 'tx' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{action === 'deposit' ? 'Depositing…' : 'Withdrawing…'}</span>
              </>
            ) : !walletAddress ? (
              <span>Connect Wallet</span>
            ) : wrongNetwork ? (
              <span>Switch to {network.name}</span>
            ) : needsApproval ? (
              <span>Approve {activeToken.meta.symbol}</span>
            ) : (
              <span>
                {action === 'deposit' ? 'Deposit' : 'Withdraw'} {activeToken.meta.symbol}
              </span>
            )}
          </button>
        </form>

        {/* Right Reserve Floor Schematic & Track Token */}
        <aside className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-center bg-[#FAF9F6] border border-[#EAE7DF] rounded-lg p-4 ink-grid-bg">
            <ReserveFloorDiagram />
          </div>
          <div className="space-y-2.5 text-sm text-[#5C5951]">
            <h2 className="text-base font-semibold text-[#141414]">Track Another Token</h2>
            <p className="text-xs leading-relaxed">
              Add an ERC-20 address to inspect its pool reserve, your wallet balance, and your internal deposit credit.
            </p>
            <form onSubmit={handleTrackToken} className="flex gap-2">
              <input
                type="text"
                value={newTokenAddr}
                onChange={(e) => {
                  setNewTokenAddr(e.target.value);
                  if (newTokenErr) setNewTokenErr(null);
                }}
                placeholder="0x…"
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
              />
              <button
                type="submit"
                disabled={addingToken}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#141414] bg-[#F6F5F1] hover:bg-[#EAE7DF] border border-[#E2DFD7] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{addingToken ? 'Adding…' : 'Add'}</span>
              </button>
            </form>
            {newTokenErr && <p className="text-xs text-[#DC2626]">{newTokenErr}</p>}
          </div>
        </aside>
      </div>

      {/* Reserves & Deposits Table */}
      <section className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden">
        <div className="p-6 border-b border-[#E2DFD7]">
          <h2 className="text-lg font-semibold text-[#141414]">Pool Reserves &amp; Your Credits</h2>
          <p className="text-xs text-[#5C5951] mt-0.5">
            Live balances held by <span className="font-mono">{shortenAddress(pool.address)}</span> versus each
            token&apos;s minimum reserve floor.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-medium text-[#5C5951]">
                <th className="py-3 px-6">Token</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4 text-right">Pool Balance</th>
                <th className="py-3 px-4 text-right">Min Reserve</th>
                <th className="py-3 px-4 text-right">Your Deposit</th>
                <th className="py-3 px-6 text-right">Your Wallet</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE7DF] text-sm">
              {tokenOptions.map((opt) => {
                const swappable = opt.poolBalance > opt.minReserve ? opt.poolBalance - opt.minReserve : 0n;
                const fillPct =
                  opt.minReserve > 0n
                    ? Math.min(100, Number((opt.poolBalance * 100n) / (opt.minReserve * 2n)))
                    : opt.poolBalance > 0n
                    ? 100
                    : 0;
                return (
                  <tr key={opt.meta.address} className="hover:bg-[#FAF9F6] transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="inline-flex items-center gap-2.5 whitespace-nowrap">
                        <TokenGlyph isNative={opt.meta.isNative} className="w-5 h-5" />
                        <div>
                          <span className="font-medium text-[#141414]">{opt.meta.symbol}</span>
                          <span className="ml-2 font-mono text-xs text-[#858178]">
                            {opt.meta.isNative ? 'native' : shortenAddress(opt.meta.address, 4, 3)}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#5C5951] whitespace-nowrap">
                      {opt.isMain ? 'Main' : 'Comparative'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#141414]">
                      <div>{formatRawAmount(opt.poolBalance, opt.meta.decimals, 6)}</div>
                      {!opt.isMain && (
                        <div className="mt-1 ml-auto w-24 h-1.5 bg-[#EAE7DF] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              swappable > 0n ? 'bg-[#3B38F5]' : 'bg-[#B45309]'
                            }`}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#5C5951]">
                      {formatRawAmount(opt.minReserve, opt.meta.decimals, 6)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#141414] font-medium">
                      {walletAddress ? formatRawAmount(opt.depositBalance, opt.meta.decimals, 6) : '—'}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono tabular-nums text-[#5C5951]">
                      {walletAddress ? formatRawAmount(opt.walletBalance, opt.meta.decimals, 6) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
