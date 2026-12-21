import React, { useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { Loader2, Plus } from 'lucide-react';
import { CloneFlowDiagram, TokenGlyph } from './ProtocolVisuals';
import { AddressCopy } from './AddressCopy';
import {
  CSSTABLE_POOL_ABI,
  FACTORY_ADDRESS,
  InkNetwork,
  TokenMeta,
  ZERO_ADDRESS,
  extractErrorMessage,
  fetchTokenMeta,
  getReadProvider,
  shortenAddress,
} from '../lib/contracts';
import { TxStatus } from './TxBanner';

interface CreatePoolViewProps {
  network: InkNetwork;
  walletAddress: string | null;
  chainId: number | null;
  getSigner: () => Promise<ethers.Signer>;
  onConnectWallet: () => void;
  onSwitchNetwork: () => void;
  onTxStatus: (status: TxStatus) => void;
  onPoolCreated: (poolAddress: string) => void;
}

export const CreatePoolView: React.FC<CreatePoolViewProps> = ({
  network,
  walletAddress,
  chainId,
  getSigner,
  onConnectWallet,
  onSwitchNetwork,
  onTxStatus,
  onPoolCreated,
}) => {
  const [tokenMode, setTokenMode] = useState<'native' | 'erc20'>('native');
  const [erc20Address, setErc20Address] = useState('');
  const [previewMeta, setPreviewMeta] = useState<TokenMeta | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdPool, setCreatedPool] = useState<string | null>(null);

  const wrongNetwork = Boolean(walletAddress && chainId !== null && chainId !== network.chainId);

  useEffect(() => {
    if (tokenMode === 'native') {
      setPreviewMeta({
        address: ZERO_ADDRESS,
        symbol: network.nativeCurrency.symbol,
        name: 'Native Ether',
        decimals: 18,
        isNative: true,
      });
      return;
    }

    const trimmed = erc20Address.trim();
    if (!ethers.isAddress(trimmed)) {
      setPreviewMeta(null);
      return;
    }

    let cancelled = false;
    setLookupLoading(true);
    const provider = getReadProvider(network);
    fetchTokenMeta(provider, trimmed, network.nativeCurrency.symbol)
      .then((meta) => {
        if (!cancelled) setPreviewMeta(meta);
      })
      .finally(() => {
        if (!cancelled) setLookupLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tokenMode, erc20Address, network]);

  const handleDeploy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletAddress) {
      onConnectWallet();
      return;
    }
    if (wrongNetwork) {
      onSwitchNetwork();
      return;
    }

    const targetMain = tokenMode === 'native' ? ZERO_ADDRESS : erc20Address.trim();
    if (!ethers.isAddress(targetMain)) {
      onTxStatus({ state: 'error', message: 'Enter a valid ERC-20 token address for mainToken.' });
      return;
    }

    setSubmitting(true);
    setCreatedPool(null);
    try {
      const signer = await getSigner();
      const factory = new ethers.Contract(FACTORY_ADDRESS, CSSTABLE_POOL_ABI, signer);
      onTxStatus({ state: 'pending', message: 'Confirm createPool in your wallet…' });

      const tx = await factory.createPool(targetMain);
      onTxStatus({
        state: 'pending',
        message: 'Deploying minimal proxy clone on Inkchain…',
        txHash: tx.hash,
      });

      const receipt = await tx.wait();
      const iface = new ethers.Interface(CSSTABLE_POOL_ABI);
      let newPoolAddress: string | null = null;

      for (const log of receipt.logs) {
        try {
          const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
          if (parsed?.name === 'PoolCreated' && parsed.args.pool) {
            newPoolAddress = ethers.getAddress(String(parsed.args.pool));
            break;
          }
        } catch {
          // Ignore non-matching logs
        }
      }

      if (newPoolAddress) {
        setCreatedPool(newPoolAddress);
        onPoolCreated(newPoolAddress);
        onTxStatus({
          state: 'success',
          message: `Pool clone deployed at ${shortenAddress(newPoolAddress)}. You are the admin.`,
          txHash: tx.hash,
        });
      } else {
        onTxStatus({
          state: 'success',
          message: 'createPool confirmed. Check the transaction receipt for the new clone address.',
          txHash: tx.hash,
        });
      }
    } catch (err) {
      onTxStatus({ state: 'error', message: extractErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleDeploy}
        className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-xl p-6 lg:p-8 space-y-6"
      >
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-[#141414]">Create Pool Clone</h1>
          <p className="text-sm text-[#5C5951]">
            Calls <span className="font-mono text-[#141414]">createPool(mainToken)</span> on the CSstablePool factory.
            It spawns a cheap EIP-1167 proxy and initializes your connected wallet as admin.
          </p>
        </div>

        {/* Mode Segmented Toggle */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#5C5951]">Main Token Type</label>
          <div className="inline-flex p-1 bg-[#F6F5F1] border border-[#E2DFD7] rounded-lg">
            <button
              type="button"
              onClick={() => setTokenMode('native')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tokenMode === 'native'
                  ? 'bg-white text-[#141414] shadow-xs'
                  : 'text-[#5C5951] hover:text-[#141414]'
              }`}
            >
              Native {network.nativeCurrency.symbol}
            </button>
            <button
              type="button"
              onClick={() => setTokenMode('erc20')}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tokenMode === 'erc20'
                  ? 'bg-white text-[#141414] shadow-xs'
                  : 'text-[#5C5951] hover:text-[#141414]'
              }`}
            >
              ERC-20 Token
            </button>
          </div>
        </div>

        {tokenMode === 'native' ? (
          <div className="flex items-center justify-between gap-4 p-4 bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg">
            <div className="flex items-center gap-3">
              <TokenGlyph isNative className="w-7 h-7 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#141414]">
                  Native {network.nativeCurrency.symbol} (18 decimals)
                </p>
                <p className="font-mono text-xs text-[#5C5951]">{ZERO_ADDRESS}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor="main-erc20-input" className="block text-xs font-medium text-[#5C5951]">
              ERC-20 Contract Address
            </label>
            <input
              id="main-erc20-input"
              type="text"
              value={erc20Address}
              onChange={(e) => setErc20Address(e.target.value)}
              placeholder="0x…"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:bg-white focus:border-[#3B38F5] transition-colors"
            />
            {lookupLoading && (
              <p className="inline-flex items-center gap-1.5 text-xs text-[#5C5951]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Reading token metadata from {network.name}…
              </p>
            )}
            {!lookupLoading && previewMeta && !previewMeta.isNative && (
              <div className="flex items-center gap-2.5 pt-1 text-xs text-[#141414]">
                <TokenGlyph className="w-5 h-5" />
                <span className="font-medium">{previewMeta.name}</span>
                <span className="text-[#858178]">·</span>
                <span className="font-mono">{previewMeta.symbol}</span>
                <span className="text-[#858178]">·</span>
                <span className="font-mono tabular-nums">{previewMeta.decimals} decimals</span>
              </div>
            )}
          </div>
        )}

        {/* Default parameters summary */}
        <dl className="grid grid-cols-2 gap-4 pt-2 border-t border-[#EAE7DF] text-sm">
          <div>
            <dt className="text-xs text-[#5C5951]">Initial Admin</dt>
            <dd className="font-mono text-[13px] mt-0.5 text-[#141414] tabular-nums">
              {walletAddress ? shortenAddress(walletAddress) : 'Connected wallet'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#5C5951]">Default Fee</dt>
            <dd className="font-mono text-[13px] mt-0.5 text-[#141414] tabular-nums">30 bps (0.30%)</dd>
          </div>
          <div>
            <dt className="text-xs text-[#5C5951]">Factory</dt>
            <dd className="mt-0.5">
              <AddressCopy address={FACTORY_ADDRESS} explorerUrl={network.explorerUrl} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#5C5951]">Rate Limits</dt>
            <dd className="font-mono text-[13px] mt-0.5 text-[#141414]">Disabled until set</dd>
          </div>
        </dl>

        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting || (tokenMode === 'erc20' && !ethers.isAddress(erc20Address.trim()))}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#3B38F5] hover:bg-[#2D2AD4] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Deploying Pool…</span>
              </>
            ) : !walletAddress ? (
              <span>Connect Wallet to Create Pool</span>
            ) : wrongNetwork ? (
              <span>Switch to {network.name}</span>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Deploy CSstablePool Clone</span>
              </>
            )}
          </button>
        </div>

        {createdPool && (
          <div className="p-4 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg space-y-1.5">
            <p className="text-xs font-medium text-[#14532D]">New pool clone created</p>
            <AddressCopy address={createdPool} explorerUrl={network.explorerUrl} short={false} className="text-[#14532D]" />
          </div>
        )}
      </form>

      {/* Right Deployment Flow Panel */}
      <aside className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-center bg-[#FAF9F6] border border-[#EAE7DF] rounded-lg p-5 ink-grid-bg">
          <CloneFlowDiagram />
        </div>
        <div className="space-y-3 text-sm text-[#5C5951]">
          <h2 className="text-base font-semibold text-[#141414]">What happens next</h2>
          <ol className="space-y-2.5 list-decimal list-inside leading-relaxed">
            <li>
              The factory deploys a minimal proxy clone pointing to <span className="font-mono text-[#141414]">implementation</span>.
            </li>
            <li>
              <span className="font-mono text-[#141414]">initialize(mainToken, msg.sender)</span> runs once so nobody can re-initialize it.
            </li>
            <li>
              Open <strong className="font-medium text-[#141414]">Admin</strong> to register comparative tokens via{' '}
              <span className="font-mono text-[#141414]">addToken</span> with a fixed rate and min reserve.
            </li>
            <li>
              Fund both sides in <strong className="font-medium text-[#141414]">Liquidity</strong> so traders can swap immediately.
            </li>
          </ol>
        </div>
      </aside>
    </div>
  );
};
