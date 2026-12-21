import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ethers } from 'ethers';
import {
  ArrowLeftRight,
  BookOpen,
  Droplets,
  LayoutGrid,
  Menu,
  PlusCircle,
  Shield,
  Wallet,
  X,
} from 'lucide-react';
import { ProtocolMark, WalletStateIcon } from './components/ProtocolVisuals';
import { TxBanner, TxStatus } from './components/TxBanner';
import { OverviewView } from './components/OverviewView';
import { CreatePoolView } from './components/CreatePoolView';
import { SwapView } from './components/SwapView';
import { LiquidityView } from './components/LiquidityView';
import { AdminView } from './components/AdminView';
import { EventsFormulaView } from './components/EventsFormulaView';
import {
  FACTORY_ADDRESS,
  INK_NETWORKS,
  InkNetwork,
  ParsedEventRecord,
  PoolSnapshot,
  extractErrorMessage,
  getReadProvider,
  shortenAddress,
} from './lib/contracts';
import {
  FactoryInfo,
  discoverPoolComparativeTokens,
  fetchRecentEvents,
  readFactoryInfo,
  readPoolSnapshot,
  scanFactoryPools,
} from './lib/poolService';
import {
  addTrackedPool,
  addTrackedToken,
  getTrackedPools,
  getTrackedTokens,
  removeTrackedPool,
} from './lib/storage';

type TabKey = 'overview' | 'create' | 'swap' | 'liquidity' | 'admin' | 'formula';

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'overview', label: 'Pools Overview', icon: LayoutGrid },
  { key: 'create', label: 'Create Pool', icon: PlusCircle },
  { key: 'swap', label: 'Swap', icon: ArrowLeftRight },
  { key: 'liquidity', label: 'Liquidity', icon: Droplets },
  { key: 'admin', label: 'Admin', icon: Shield },
  { key: 'formula', label: 'Formula & Events', icon: BookOpen },
];

export default function App() {
  const [networkKey, setNetworkKey] = useState<'ink-mainnet' | 'ink-sepolia'>('ink-mainnet');
  const network: InkNetwork = INK_NETWORKS[networkKey];

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Wallet state
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [showNoWalletPrompt, setShowNoWalletPrompt] = useState(false);

  // On-chain factory & pool state
  const [factoryInfo, setFactoryInfo] = useState<FactoryInfo | null>(null);
  const [factoryLoading, setFactoryLoading] = useState(true);
  const [trackedAddresses, setTrackedAddresses] = useState<string[]>(() => getTrackedPools('ink-mainnet'));
  const [pools, setPools] = useState<PoolSnapshot[]>([]);
  const [selectedPoolAddress, setSelectedPoolAddress] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  // Events
  const [events, setEvents] = useState<ParsedEventRecord[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);

  // Global inline transaction banner
  const [txStatus, setTxStatus] = useState<TxStatus>({ state: 'idle' });

  const readProvider = useMemo(() => getReadProvider(network), [network]);

  const activePool = useMemo(() => {
    if (!selectedPoolAddress) return pools[0] || null;
    return pools.find((p) => p.address.toLowerCase() === selectedPoolAddress.toLowerCase()) || pools[0] || null;
  }, [pools, selectedPoolAddress]);

  // Listen to wallet account/chain changes
  useEffect(() => {
    const eth = window.ethereum;
    if (!eth) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? accounts : [];
      setWalletAddress(list[0] && typeof list[0] === 'string' ? ethers.getAddress(list[0]) : null);
    };

    const handleChainChanged = (hexChain: unknown) => {
      if (typeof hexChain === 'string') {
        setWalletChainId(parseInt(hexChain, 16));
      }
    };

    eth.on?.('accountsChanged', handleAccountsChanged);
    eth.on?.('chainChanged', handleChainChanged);

    // Check silent existing connection
    eth.request({ method: 'eth_accounts' })
      .then((res) => handleAccountsChanged(res))
      .catch(() => {});
    eth.request({ method: 'eth_chainId' })
      .then((res) => handleChainChanged(res))
      .catch(() => {});

    return () => {
      eth.removeListener?.('accountsChanged', handleAccountsChanged);
      eth.removeListener?.('chainChanged', handleChainChanged);
    };
  }, []);

  // Load factory info & tracked pools when network changes
  useEffect(() => {
    setTrackedAddresses(getTrackedPools(networkKey));
    setPools([]);
    setSelectedPoolAddress(null);
    setScanMessage(null);

    let cancelled = false;
    setFactoryLoading(true);
    readFactoryInfo(readProvider, FACTORY_ADDRESS)
      .then((info) => {
        if (!cancelled) setFactoryInfo(info);
      })
      .finally(() => {
        if (!cancelled) setFactoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [networkKey, readProvider]);

  // Refresh full snapshots for all tracked pools
  const refreshAllPools = useCallback(
    async (addressesOverride?: string[]) => {
      const targets = addressesOverride ?? trackedAddresses;
      if (targets.length === 0) {
        setPools([]);
        return;
      }

      const snapshots = await Promise.all(
        targets.map(async (addr) => {
          const savedTokens = getTrackedTokens(networkKey, addr);
          return readPoolSnapshot(readProvider, network, addr, walletAddress, savedTokens);
        })
      );

      setPools(snapshots);
      setSelectedPoolAddress((prev) => {
        if (prev && snapshots.some((s) => s.address.toLowerCase() === prev.toLowerCase())) return prev;
        return snapshots[0]?.address || null;
      });
    },
    [trackedAddresses, networkKey, readProvider, network, walletAddress]
  );

  useEffect(() => {
    refreshAllPools();
  }, [refreshAllPools]);

  const handleConnectWallet = async () => {
    if (!window.ethereum) {
      setShowNoWalletPrompt(true);
      return;
    }
    try {
      const accounts = (await window.ethereum.request({ method: 'eth_requestAccounts' })) as string[];
      if (accounts[0]) {
        setWalletAddress(ethers.getAddress(accounts[0]));
      }
      const hexChain = (await window.ethereum.request({ method: 'eth_chainId' })) as string;
      setWalletChainId(parseInt(hexChain, 16));
    } catch (err) {
      setTxStatus({ state: 'error', message: extractErrorMessage(err) });
    }
  };

  const handleSwitchNetwork = async () => {
    if (!window.ethereum) {
      setShowNoWalletPrompt(true);
      return;
    }
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: network.chainIdHex }],
      });
    } catch (err) {
      const code = (err as { code?: number }).code;
      if (code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: network.chainIdHex,
                chainName: network.name,
                nativeCurrency: network.nativeCurrency,
                rpcUrls: network.rpcUrls,
                blockExplorerUrls: [network.explorerUrl],
              },
            ],
          });
        } catch (addErr) {
          setTxStatus({ state: 'error', message: extractErrorMessage(addErr) });
        }
      } else {
        setTxStatus({ state: 'error', message: extractErrorMessage(err) });
      }
    }
  };

  const getSigner = useCallback(async (): Promise<ethers.Signer> => {
    if (!window.ethereum) {
      throw new Error('No browser wallet detected. Install MetaMask or Rabby to send transactions.');
    }
    const browserProvider = new ethers.BrowserProvider(window.ethereum as ethers.Eip1193Provider);
    return browserProvider.getSigner();
  }, []);

  const handleScanFactory = async () => {
    setScanning(true);
    setScanMessage('Scanning recent PoolCreated events…');
    try {
      const discovered = await scanFactoryPools(readProvider, FACTORY_ADDRESS, 120000);
      if (discovered.length === 0) {
        setScanMessage('No PoolCreated logs found in the last 120,000 blocks.');
      } else {
        let updated = trackedAddresses;
        for (const item of discovered) {
          updated = addTrackedPool(networkKey, item.address);
        }
        setTrackedAddresses(updated);
        setScanMessage(`Found ${discovered.length} ${discovered.length === 1 ? 'pool' : 'pools'}.`);
        await refreshAllPools(updated);
      }
    } catch (err) {
      setScanMessage(`Scan failed: ${extractErrorMessage(err)}`);
    } finally {
      setScanning(false);
    }
  };

  const handleAddPoolAddress = async (address: string): Promise<string | null> => {
    try {
      const normalized = ethers.getAddress(address);
      const updated = addTrackedPool(networkKey, normalized);
      setTrackedAddresses(updated);
      setSelectedPoolAddress(normalized);

      // Also scan RateSet logs to auto-discover comparative tokens
      const foundTokens = await discoverPoolComparativeTokens(readProvider, normalized, 120000);
      for (const tok of foundTokens) {
        addTrackedToken(networkKey, normalized, tok);
      }

      await refreshAllPools(updated);
      return null;
    } catch (err) {
      return extractErrorMessage(err);
    }
  };

  const handleRemovePool = (address: string) => {
    const updated = removeTrackedPool(networkKey, address);
    setTrackedAddresses(updated);
    setPools((prev) => prev.filter((p) => p.address.toLowerCase() !== address.toLowerCase()));
    if (selectedPoolAddress?.toLowerCase() === address.toLowerCase()) {
      setSelectedPoolAddress(updated[0] || null);
    }
  };

  const handleAddCompToken = async (tokenAddress: string): Promise<string | null> => {
    if (!activePool) return 'No active pool selected.';
    try {
      const normalized = ethers.getAddress(tokenAddress);
      addTrackedToken(networkKey, activePool.address, normalized);
      await refreshAllPools();
      return null;
    } catch (err) {
      return extractErrorMessage(err);
    }
  };

  const handleRefreshEvents = useCallback(
    async (target: 'factory' | 'pool') => {
      const addr = target === 'pool' && activePool ? activePool.address : FACTORY_ADDRESS;
      setEventsLoading(true);
      try {
        const logs = await fetchRecentEvents(readProvider, addr, 80000);
        setEvents(logs);
      } catch {
        setEvents([]);
      } finally {
        setEventsLoading(false);
      }
    },
    [activePool, readProvider]
  );

  useEffect(() => {
    if (activeTab === 'formula') {
      handleRefreshEvents(activePool ? 'pool' : 'factory');
    }
  }, [activeTab, activePool, handleRefreshEvents]);

  const activeTabLabel = NAV_ITEMS.find((n) => n.key === activeTab)?.label || 'Pools Overview';
  const wrongNetwork = Boolean(walletAddress && walletChainId !== null && walletChainId !== network.chainId);

  return (
    <div className="min-h-screen flex bg-[#F6F5F1] text-[#141414]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-[#141414]/30 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[256px] shrink-0 bg-[#FFFFFF] border-r border-[#E2DFD7] flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col min-h-0">
          {/* Brand Wordmark */}
          <div className="h-16 px-5 border-b border-[#E2DFD7] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ProtocolMark className="w-6 h-6 text-[#141414]" />
              <span className="font-display text-[17px] font-bold tracking-tight text-[#141414]">
                CSstablePool
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-[#5C5951] hover:text-[#141414]"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Primary Nav */}
          <nav className="p-3 space-y-1" aria-label="Dashboard sections">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#3B38F5]/[0.08] text-[#3B38F5]'
                      : 'text-[#5C5951] hover:text-[#141414] hover:bg-[#F6F5F1]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Active Pool Selector in Sidebar */}
          {pools.length > 0 && (
            <div className="px-4 pt-4 mt-2 border-t border-[#EAE7DF] space-y-2">
              <label htmlFor="sidebar-pool-select" className="block text-xs font-medium text-[#5C5951]">
                Active Pool
              </label>
              <select
                id="sidebar-pool-select"
                value={activePool?.address || ''}
                onChange={(e) => setSelectedPoolAddress(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:border-[#3B38F5] cursor-pointer"
              >
                {pools.map((p) => (
                  <option key={p.address} value={p.address}>
                    {p.mainToken.symbol} · {shortenAddress(p.address, 5, 4)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Network Selector Footer */}
        <div className="p-4 border-t border-[#E2DFD7] space-y-2.5">
          <div className="space-y-1">
            <label htmlFor="network-select" className="block text-xs font-medium text-[#5C5951]">
              Network
            </label>
            <select
              id="network-select"
              value={networkKey}
              onChange={(e) => setNetworkKey(e.target.value as 'ink-mainnet' | 'ink-sepolia')}
              className="w-full px-2.5 py-2 text-xs font-medium bg-[#FAF9F6] border border-[#E2DFD7] rounded-lg focus:border-[#3B38F5] cursor-pointer"
            >
              <option value="ink-mainnet">Ink Mainnet (57073)</option>
              <option value="ink-sepolia">Ink Sepolia (763373)</option>
            </select>
          </div>
          <p className="text-[11px] font-mono text-[#858178] truncate" title={FACTORY_ADDRESS}>
            Factory {shortenAddress(FACTORY_ADDRESS, 6, 4)}
          </p>
        </div>
      </aside>

      {/* Right Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-30 h-16 bg-[#F6F5F1]/90 backdrop-blur-sm border-b border-[#E2DFD7] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#5C5951] hover:text-[#141414] rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="text-[#858178] hidden sm:inline">{network.name}</span>
              <span className="text-[#CBC7BC] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#141414] truncate">{activeTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {wrongNetwork ? (
              <button
                type="button"
                onClick={handleSwitchNetwork}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Switch to {network.name}</span>
              </button>
            ) : walletAddress ? (
              <button
                type="button"
                onClick={handleConnectWallet}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono font-medium text-[#141414] bg-white border border-[#E2DFD7] hover:border-[#141414] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <Wallet className="w-3.5 h-3.5 text-[#3B38F5]" />
                <span>{shortenAddress(walletAddress, 6, 4)}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectWallet}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#141414] hover:bg-[#2B2B2B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Connect Wallet</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 lg:px-8 py-6 lg:py-8 space-y-6">
          <TxBanner
            status={txStatus}
            explorerUrl={network.explorerUrl}
            onDismiss={() => setTxStatus({ state: 'idle' })}
          />

          {activeTab === 'overview' && (
            <OverviewView
              network={network}
              factoryInfo={factoryInfo}
              factoryLoading={factoryLoading}
              pools={pools}
              selectedPoolAddress={activePool?.address || null}
              scanning={scanning}
              scanMessage={scanMessage}
              onScanFactory={handleScanFactory}
              onAddPoolAddress={handleAddPoolAddress}
              onRemovePool={handleRemovePool}
              onSelectPool={(addr, tab) => {
                setSelectedPoolAddress(addr);
                if (tab) setActiveTab(tab);
              }}
              onGoToCreate={() => setActiveTab('create')}
              onRefresh={() => refreshAllPools()}
            />
          )}

          {activeTab === 'create' && (
            <CreatePoolView
              network={network}
              walletAddress={walletAddress}
              chainId={walletChainId}
              getSigner={getSigner}
              onConnectWallet={handleConnectWallet}
              onSwitchNetwork={handleSwitchNetwork}
              onTxStatus={setTxStatus}
              onPoolCreated={async (poolAddr) => {
                const updated = addTrackedPool(networkKey, poolAddr);
                setTrackedAddresses(updated);
                setSelectedPoolAddress(poolAddr);
                await refreshAllPools(updated);
              }}
            />
          )}

          {activeTab === 'swap' && (
            <SwapView
              network={network}
              pool={activePool}
              walletAddress={walletAddress}
              chainId={walletChainId}
              getSigner={getSigner}
              onConnectWallet={handleConnectWallet}
              onSwitchNetwork={handleSwitchNetwork}
              onTxStatus={setTxStatus}
              onAddCompToken={handleAddCompToken}
              onRefreshPool={() => refreshAllPools()}
              onGoToOverview={() => setActiveTab('overview')}
            />
          )}

          {activeTab === 'liquidity' && (
            <LiquidityView
              network={network}
              pool={activePool}
              walletAddress={walletAddress}
              chainId={walletChainId}
              getSigner={getSigner}
              onConnectWallet={handleConnectWallet}
              onSwitchNetwork={handleSwitchNetwork}
              onTxStatus={setTxStatus}
              onAddCompToken={handleAddCompToken}
              onRefreshPool={() => refreshAllPools()}
              onGoToOverview={() => setActiveTab('overview')}
            />
          )}

          {activeTab === 'admin' && (
            <AdminView
              network={network}
              pool={activePool}
              walletAddress={walletAddress}
              chainId={walletChainId}
              getSigner={getSigner}
              onConnectWallet={handleConnectWallet}
              onSwitchNetwork={handleSwitchNetwork}
              onTxStatus={setTxStatus}
              onAddCompToken={handleAddCompToken}
              onRefreshPool={() => refreshAllPools()}
              onGoToOverview={() => setActiveTab('overview')}
            />
          )}

          {activeTab === 'formula' && (
            <EventsFormulaView
              network={network}
              pool={activePool}
              events={events}
              eventsLoading={eventsLoading}
              onRefreshEvents={handleRefreshEvents}
            />
          )}
        </main>
      </div>

      {/* No Wallet Detected Modal */}
      {showNoWalletPrompt && (
        <div
          className="fixed inset-0 z-50 bg-[#141414]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-modal-title"
        >
          <div className="bg-white border border-[#E2DFD7] rounded-xl max-w-sm w-full p-6 text-center space-y-4">
            <div className="flex justify-center">
              <WalletStateIcon className="w-12 h-12" />
            </div>
            <div className="space-y-1.5">
              <h2 id="wallet-modal-title" className="text-lg font-bold text-[#141414]">
                Browser Wallet Required
              </h2>
              <p className="text-sm text-[#5C5951]">
                No EIP-1193 wallet was detected. You can still browse pools and live Inkchain data in read-only mode,
                or install MetaMask / Rabby to deploy pools and swap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNoWalletPrompt(false)}
              className="w-full px-4 py-2 text-sm font-medium text-white bg-[#141414] hover:bg-[#2B2B2B] rounded-lg cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
