import React, { useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { Loader2, Pause, Play } from 'lucide-react';
import { EmptyStateIcon, RateGuardrailDiagram } from './ProtocolVisuals';
import { TxStatus } from './TxBanner';
import {
  CSSTABLE_POOL_ABI,
  InkNetwork,
  PoolSnapshot,
  TokenMeta,
  ZERO_ADDRESS,
  extractErrorMessage,
  fetchTokenMeta,
  formatDecimalInput,
  formatDuration,
  formatIntegerInput,
  formatIntegerWithCommas,
  formatRawAmount,
  getReadProvider,
  humanRateToRawRate,
  isSameAddress,
  rawRateToHumanRate,
  safeParseUnits,
  shortenAddress,
  stripCommas,
} from '../lib/contracts';

interface AdminViewProps {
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

export const AdminView: React.FC<AdminViewProps> = ({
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
  const [feeInput, setFeeInput] = useState('');
  const [minIntervalInput, setMinIntervalInput] = useState('');
  const [maxChangeInput, setMaxChangeInput] = useState('');
  const [newAdminInput, setNewAdminInput] = useState('');

  // Add Token form
  const [addTokAddr, setAddTokAddr] = useState('');
  const [addTokMeta, setAddTokMeta] = useState<TokenMeta | null>(null);
  const [addTokHumanRate, setAddTokHumanRate] = useState('');
  const [addTokMinReserve, setAddTokMinReserve] = useState('0');

  // Update Rate & MinReserve form
  const [manageTokAddr, setManageTokAddr] = useState('');
  const [updateHumanRate, setUpdateHumanRate] = useState('');
  const [updateMinReserve, setUpdateMinReserve] = useState('');

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showRevokeConfirm, setShowRevokeConfirm] = useState(false);
  const [revokeAck, setRevokeAck] = useState(false);

  useEffect(() => {
    if (!pool) return;
    setFeeInput(formatIntegerWithCommas(pool.feeBps));
    setMinIntervalInput(formatIntegerWithCommas(pool.minUpdateInterval));
    setMaxChangeInput(formatIntegerWithCommas(pool.maxRateChangeBps));
    setShowRevokeConfirm(false);
    setRevokeAck(false);
    if (!manageTokAddr && pool.comparativeTokens.length > 0) {
      setManageTokAddr(pool.comparativeTokens[0].meta.address);
    }
  }, [pool, manageTokAddr]);

  useEffect(() => {
    const trimmed = addTokAddr.trim();
    if (!ethers.isAddress(trimmed)) {
      setAddTokMeta(null);
      return;
    }
    let cancelled = false;
    fetchTokenMeta(getReadProvider(network), trimmed, network.nativeCurrency.symbol).then((meta) => {
      if (!cancelled) setAddTokMeta(meta);
    });
    return () => {
      cancelled = true;
    };
  }, [addTokAddr, network]);

  if (!pool) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-12 flex flex-col items-center text-center gap-4">
        <EmptyStateIcon className="w-12 h-12" />
        <div className="space-y-1 max-w-md">
          <h2 className="text-xl font-semibold text-[#141414]">Select a pool to administer</h2>
          <p className="text-sm text-[#5C5951]">
            Load a CSstablePool clone first to edit fees, pause state, rate limits, comparative tokens, and reserves.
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
  const isRevoked = isSameAddress(pool.admin, ZERO_ADDRESS);
  const isAdmin = Boolean(walletAddress && !isRevoked && isSameAddress(walletAddress, pool.admin));
  const managedToken =
    pool.comparativeTokens.find((t) => t.meta.address.toLowerCase() === manageTokAddr.toLowerCase()) ||
    pool.comparativeTokens[0] ||
    null;

  const computedAddRawRate = addTokMeta
    ? humanRateToRawRate(addTokHumanRate, pool.mainToken.decimals, addTokMeta.decimals)
    : null;
  const computedAddReserve = addTokMeta ? safeParseUnits(addTokMinReserve || '0', addTokMeta.decimals) : null;

  const computedUpdateRawRate = managedToken
    ? humanRateToRawRate(updateHumanRate, pool.mainToken.decimals, managedToken.meta.decimals)
    : null;
  const computedUpdateReserve = managedToken
    ? safeParseUnits(updateMinReserve || '0', managedToken.meta.decimals)
    : null;

  const runAdminTx = async (
    key: string,
    label: string,
    fn: (contract: ethers.Contract) => Promise<ethers.TransactionResponse>,
    afterSuccess?: () => Promise<void> | void
  ) => {
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (wrongNetwork) {
      onSwitchNetwork();
      return;
    }
    setBusyKey(key);
    try {
      const signer = await getSigner();
      const contract = new ethers.Contract(pool.address, CSSTABLE_POOL_ABI, signer);
      onTxStatus({ state: 'pending', message: `Confirm ${label} in your wallet…` });
      const tx = await fn(contract);
      onTxStatus({ state: 'pending', message: `Waiting for ${label} confirmation…`, txHash: tx.hash });
      await tx.wait();
      if (afterSuccess) await afterSuccess();
      onTxStatus({ state: 'success', message: `${label} succeeded.`, txHash: tx.hash });
      onRefreshPool();
    } catch (err) {
      onTxStatus({ state: 'error', message: extractErrorMessage(err) });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Rate Guardrail Diagram */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white border border-[#E2DFD7] rounded-xl p-6 lg:p-8">
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-mono text-[#5C5951]">
              Pool {shortenAddress(pool.address)} · Admin{' '}
              {isRevoked ? 'Revoked (Immutable)' : shortenAddress(pool.admin)}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-[#141414]">Pool Administration</h1>
            <p className="text-sm text-[#5C5951]">
              {isRevoked
                ? 'Ownership has been permanently revoked (admin is address(0)). Fees, rates, reserves, and pause state can no longer be changed.'
                : isAdmin
                ? 'Your connected wallet matches this pool admin. Changes write directly to Inkchain.'
                : walletAddress
                ? `Connected wallet is not the admin (${shortenAddress(pool.admin)}). Transactions will revert unless called by the admin.`
                : 'Connect the pool admin wallet to update fees, pause swaps, configure rate limits, or manage tokens.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() =>
                runAdminTx('pause', pool.paused ? 'unpause pool' : 'pause pool', (c) => c.setPaused(!pool.paused))
              }
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                pool.paused
                  ? 'bg-[#15803D] hover:bg-[#166534] text-white'
                  : 'bg-[#141414] hover:bg-[#2B2B2B] text-white'
              }`}
            >
              {busyKey === 'pause' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : pool.paused ? (
                <Play className="w-4 h-4" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
              <span>{pool.paused ? 'Resume Pool Swaps' : 'Pause Pool Swaps'}</span>
            </button>
            <span className="text-xs font-mono text-[#5C5951] tabular-nums">
              Fee: {formatIntegerWithCommas(pool.feeBps)} bps · Interval: {formatDuration(pool.minUpdateInterval)} · Max change:{' '}
              {pool.maxRateChangeBps > 0 ? `${(pool.maxRateChangeBps / 100).toFixed(2)}%` : 'Disabled'}
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 flex items-center justify-center bg-[#FAF9F6] border border-[#EAE7DF] rounded-lg p-4 ink-grid-bg">
          <RateGuardrailDiagram className="w-full max-w-[290px] h-auto" />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Fee & Rate Limits */}
        <section className="bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-6">
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-[#141414]">Swap Fee</h2>
            <div className="flex items-end gap-3">
              <div className="flex-1 space-y-1.5">
                <label htmlFor="admin-fee-bps" className="block text-xs font-medium text-[#5C5951]">
                  Fee in basis points (max 1,000 = 10%)
                </label>
                <input
                  id="admin-fee-bps"
                  type="text"
                  inputMode="numeric"
                  value={feeInput}
                  onChange={(e) => setFeeInput(formatIntegerInput(e.target.value))}
                  placeholder="30"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
                />
              </div>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => {
                  const val = Math.max(0, Math.min(1000, Math.floor(Number(stripCommas(feeInput) || 0))));
                  runAdminTx('fee', `setFee(${formatIntegerWithCommas(val)})`, (c) => c.setFee(val));
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#3B38F5] hover:bg-[#2D2AD4] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {busyKey === 'fee' ? 'Saving…' : 'Update Fee'}
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-[#EAE7DF] space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#141414]">Rate Change Guardrails</h2>
              <p className="text-xs text-[#5C5951] mt-0.5">Set either value to 0 to disable that limit.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="admin-min-interval" className="block text-xs font-medium text-[#5C5951]">
                  Min update interval (seconds)
                </label>
                <input
                  id="admin-min-interval"
                  type="text"
                  inputMode="numeric"
                  value={minIntervalInput}
                  onChange={(e) => setMinIntervalInput(formatIntegerInput(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="admin-max-change" className="block text-xs font-medium text-[#5C5951]">
                  Max change per update (bps)
                </label>
                <input
                  id="admin-max-change"
                  type="text"
                  inputMode="numeric"
                  value={maxChangeInput}
                  onChange={(e) => setMaxChangeInput(formatIntegerInput(e.target.value))}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => {
                const interval = BigInt(stripCommas(minIntervalInput) || '0');
                const maxBps = Math.max(0, Math.min(10000, Math.floor(Number(stripCommas(maxChangeInput) || 0))));
                runAdminTx('limits', 'setRateLimits', (c) => c.setRateLimits(interval, maxBps));
              }}
              className="px-4 py-2 text-sm font-medium text-[#141414] bg-[#F6F5F1] hover:bg-[#EAE7DF] border border-[#E2DFD7] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {busyKey === 'limits' ? 'Saving…' : 'Save Rate Limits'}
            </button>
          </div>

          <div className="pt-5 border-t border-[#EAE7DF] space-y-3">
            <h2 className="text-lg font-semibold text-[#141414]">Transfer Admin</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newAdminInput}
                onChange={(e) => setNewAdminInput(e.target.value)}
                placeholder="New admin 0x…"
                className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
              />
              <button
                type="button"
                disabled={busyKey !== null || !ethers.isAddress(newAdminInput.trim()) || isRevoked}
                onClick={() =>
                  runAdminTx('admin', 'setAdmin', (c) => c.setAdmin(ethers.getAddress(newAdminInput.trim())), () => {
                    setNewAdminInput('');
                  })
                }
                className="px-4 py-2 text-sm font-medium text-[#141414] bg-[#F6F5F1] hover:bg-[#EAE7DF] border border-[#E2DFD7] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {busyKey === 'admin' ? 'Transferring…' : 'Set Admin'}
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-[#EAE7DF] space-y-3">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[#991B1B]">Revoke Ownership</h2>
              <p className="text-xs text-[#5C5951]">
                Calls <span className="font-mono text-[#141414]">setAdmin({shortenAddress(ZERO_ADDRESS, 6, 4)})</span> to
                permanently renounce admin control and lock this pool&apos;s current parameters.
              </p>
            </div>

            {isRevoked ? (
              <p className="text-xs font-medium text-[#5C5951] bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg px-3.5 py-2.5">
                Ownership is already revoked. No wallet can administer this pool.
              </p>
            ) : !showRevokeConfirm ? (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => {
                  setShowRevokeConfirm(true);
                  setRevokeAck(false);
                }}
                className="px-4 py-2 text-sm font-medium text-[#991B1B] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Revoke Ownership
              </button>
            ) : (
              <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-lg space-y-3">
                <label className="flex items-start gap-2.5 text-xs text-[#7F1D1D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={revokeAck}
                    onChange={(e) => setRevokeAck(e.target.checked)}
                    className="mt-0.5 accent-[#DC2626] shrink-0"
                  />
                  <span>
                    I understand this permanently sets the pool admin to the zero address and cannot be reversed.
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey !== null || !revokeAck}
                    onClick={() =>
                      runAdminTx(
                        'revoke',
                        'revoke ownership',
                        (c) => c.setAdmin(ZERO_ADDRESS),
                        () => {
                          setShowRevokeConfirm(false);
                          setRevokeAck(false);
                        }
                      )
                    }
                    className="px-4 py-2 text-sm font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {busyKey === 'revoke' ? 'Revoking…' : 'Confirm Revoke'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => {
                      setShowRevokeConfirm(false);
                      setRevokeAck(false);
                    }}
                    className="px-4 py-2 text-sm font-medium text-[#5C5951] hover:text-[#141414] bg-white border border-[#E2DFD7] rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Add / Update Comparative Tokens */}
        <section className="bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-6">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#141414]">Register Comparative Token</h2>
              <p className="text-xs text-[#5C5951] mt-0.5">
                Enter a friendly exchange rate; we convert it to raw units per <span className="font-mono">1e18</span>{' '}
                comparative raw units automatically.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="add-tok-addr" className="block text-xs font-medium text-[#5C5951] mb-1">
                  Comparative Token Address
                </label>
                <input
                  id="add-tok-addr"
                  type="text"
                  value={addTokAddr}
                  onChange={(e) => setAddTokAddr(e.target.value)}
                  placeholder="0x…"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
                />
                {addTokMeta && (
                  <p className="mt-1 text-xs text-[#5C5951] font-mono">
                    Detected: {addTokMeta.symbol} ({addTokMeta.decimals} decimals)
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="add-tok-rate" className="block text-xs font-medium text-[#5C5951] mb-1">
                    {pool.mainToken.symbol} per 1 {addTokMeta?.symbol || 'Token'}
                  </label>
                  <input
                    id="add-tok-rate"
                    type="text"
                    inputMode="decimal"
                    value={addTokHumanRate}
                    onChange={(e) => setAddTokHumanRate(formatDecimalInput(e.target.value))}
                    placeholder="e.g. 1,000,000"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
                  />
                </div>
                <div>
                  <label htmlFor="add-tok-reserve" className="block text-xs font-medium text-[#5C5951] mb-1">
                    Min Reserve ({addTokMeta?.symbol || 'units'})
                  </label>
                  <input
                    id="add-tok-reserve"
                    type="text"
                    inputMode="decimal"
                    value={addTokMinReserve}
                    onChange={(e) => setAddTokMinReserve(formatDecimalInput(e.target.value))}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
                  />
                </div>
              </div>

              {computedAddRawRate !== null && computedAddRawRate > 0n && (
                <p className="text-[11px] font-mono text-[#5C5951] break-all tabular-nums">
                  Encoded raw rate: {formatIntegerWithCommas(computedAddRawRate)}
                </p>
              )}

              <button
                type="button"
                disabled={busyKey !== null || !addTokMeta || !computedAddRawRate || computedAddRawRate <= 0n}
                onClick={() => {
                  if (!addTokMeta || !computedAddRawRate) return;
                  const reserveRaw = computedAddReserve ?? 0n;
                  runAdminTx(
                    'addToken',
                    `addToken(${addTokMeta.symbol})`,
                    (c) => c.addToken(addTokMeta.address, computedAddRawRate, reserveRaw),
                    async () => {
                      await onAddCompToken(addTokMeta.address);
                      setAddTokAddr('');
                      setAddTokHumanRate('');
                      setAddTokMinReserve('0');
                    }
                  );
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-[#3B38F5] hover:bg-[#2D2AD4] rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {busyKey === 'addToken' ? 'Registering…' : 'Register Token'}
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-[#EAE7DF] space-y-4">
            <h2 className="text-lg font-semibold text-[#141414]">Update Existing Token</h2>
            {!managedToken ? (
              <p className="text-xs text-[#858178]">
                No comparative tokens tracked yet. Register one above or load an address in Swap / Liquidity.
              </p>
            ) : (
              <div className="space-y-3">
                <select
                  value={managedToken.meta.address}
                  onChange={(e) => setManageTokAddr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-medium bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg cursor-pointer"
                >
                  {pool.comparativeTokens.map((t) => (
                    <option key={t.meta.address} value={t.meta.address}>
                      {t.meta.symbol} ({shortenAddress(t.meta.address)})
                    </option>
                  ))}
                </select>
                <p className="text-xs font-mono text-[#5C5951] tabular-nums">
                  Current rate: 1 {managedToken.meta.symbol} ={' '}
                  {rawRateToHumanRate(managedToken.rate, pool.mainToken.decimals, managedToken.meta.decimals)}{' '}
                  {pool.mainToken.symbol} · Min reserve:{' '}
                  {formatRawAmount(managedToken.minReserve, managedToken.meta.decimals)}
                </p>

                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <label htmlFor="upd-rate" className="block text-xs font-medium text-[#5C5951] mb-1">
                      New rate ({pool.mainToken.symbol} / 1 {managedToken.meta.symbol})
                    </label>
                    <input
                      id="upd-rate"
                      type="text"
                      inputMode="decimal"
                      value={updateHumanRate}
                      onChange={(e) => setUpdateHumanRate(formatDecimalInput(e.target.value))}
                      placeholder="New human rate"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busyKey !== null || !computedUpdateRawRate || computedUpdateRawRate <= 0n}
                    onClick={() => {
                      if (!computedUpdateRawRate) return;
                      runAdminTx(
                        'updateRate',
                        `updateRate(${managedToken.meta.symbol})`,
                        (c) => c.updateRate(managedToken.meta.address, computedUpdateRawRate),
                        () => setUpdateHumanRate('')
                      );
                    }}
                    className="px-4 py-2 text-sm font-medium text-[#141414] bg-[#F6F5F1] hover:bg-[#EAE7DF] border border-[#E2DFD7] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {busyKey === 'updateRate' ? 'Updating…' : 'Update Rate'}
                  </button>
                </div>

                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <label htmlFor="upd-reserve" className="block text-xs font-medium text-[#5C5951] mb-1">
                      New minReserve ({managedToken.meta.symbol})
                    </label>
                    <input
                      id="upd-reserve"
                      type="text"
                      inputMode="decimal"
                      value={updateMinReserve}
                      onChange={(e) => setUpdateMinReserve(formatDecimalInput(e.target.value))}
                      placeholder="0"
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busyKey !== null || computedUpdateReserve === null}
                    onClick={() => {
                      if (computedUpdateReserve === null) return;
                      runAdminTx(
                        'updateReserve',
                        `setMinReserve(${managedToken.meta.symbol})`,
                        (c) => c.setMinReserve(managedToken.meta.address, computedUpdateReserve),
                        () => setUpdateMinReserve('')
                      );
                    }}
                    className="px-4 py-2 text-sm font-medium text-[#141414] bg-[#F6F5F1] hover:bg-[#EAE7DF] border border-[#E2DFD7] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {busyKey === 'updateReserve' ? 'Saving…' : 'Set Reserve'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
