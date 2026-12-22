import { ethers } from 'ethers';
import {
  CSSTABLE_POOL_ABI,
  ComparativeTokenState,
  InkNetwork,
  ParsedEventRecord,
  PoolSnapshot,
  ZERO_ADDRESS,
  fetchAllowance,
  fetchBalance,
  fetchTokenMeta,
  formatIntegerWithCommas,
  formatRawAmount,
  shortenAddress,
} from './contracts';

export interface FactoryInfo {
  address: string;
  hasCode: boolean;
  implementation: string;
  initialized: boolean;
  error?: string;
}

export interface DiscoveredPoolSummary {
  address: string;
  mainToken: string;
  admin: string;
  blockNumber: number;
  txHash: string;
}

export async function readFactoryInfo(
  provider: ethers.Provider,
  factoryAddress: string
): Promise<FactoryInfo> {
  try {
    const code = await provider.getCode(factoryAddress);
    if (!code || code === '0x') {
      return {
        address: factoryAddress,
        hasCode: false,
        implementation: ZERO_ADDRESS,
        initialized: false,
      };
    }
    const contract = new ethers.Contract(factoryAddress, CSSTABLE_POOL_ABI, provider);
    const [implementation, initialized] = await Promise.all([
      contract.implementation().catch(() => factoryAddress),
      contract.initialized().catch(() => false),
    ]);
    return {
      address: factoryAddress,
      hasCode: true,
      implementation: String(implementation),
      initialized: Boolean(initialized),
    };
  } catch (err) {
    return {
      address: factoryAddress,
      hasCode: false,
      implementation: ZERO_ADDRESS,
      initialized: false,
      error: err instanceof Error ? err.message : 'Unable to reach Inkchain RPC',
    };
  }
}

/**
 * Queries logs in safe chunks to work smoothly with public RPC block-range limits.
 */
async function queryEventLogsChunked(
  contract: ethers.Contract,
  filter: ethers.ContractEventName,
  provider: ethers.Provider,
  lookbackBlocks = 100000,
  chunkSize = 10000
): Promise<Array<ethers.EventLog | ethers.Log>> {
  const latest = await provider.getBlockNumber();
  const start = Math.max(0, latest - lookbackBlocks);
  const results: Array<ethers.EventLog | ethers.Log> = [];

  for (let from = start; from <= latest; from += chunkSize) {
    const to = Math.min(latest, from + chunkSize - 1);
    try {
      const logs = await contract.queryFilter(filter, from, to);
      results.push(...logs);
    } catch {
      // Retry smaller chunks if RPC rejects range
      const subSize = Math.max(1000, Math.floor(chunkSize / 5));
      for (let subFrom = from; subFrom <= to; subFrom += subSize) {
        const subTo = Math.min(to, subFrom + subSize - 1);
        try {
          const logs = await contract.queryFilter(filter, subFrom, subTo);
          results.push(...logs);
        } catch {
          // Skip unavailable window gracefully
        }
      }
    }
  }
  return results;
}

export async function scanFactoryPools(
  provider: ethers.Provider,
  factoryAddress: string,
  lookbackBlocks = 120000
): Promise<DiscoveredPoolSummary[]> {
  const contract = new ethers.Contract(factoryAddress, CSSTABLE_POOL_ABI, provider);
  const iface = new ethers.Interface(CSSTABLE_POOL_ABI);
  const poolCreatedTopic = iface.getEvent('PoolCreated')?.topicHash;
  if (!poolCreatedTopic) return [];

  const logs = await queryEventLogsChunked(contract, contract.filters.PoolCreated(), provider, lookbackBlocks, 20000);
  const seen = new Set<string>();
  const pools: DiscoveredPoolSummary[] = [];

  for (const log of logs) {
    try {
      const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
      if (!parsed || parsed.name !== 'PoolCreated') continue;
      const addr = String(parsed.args.pool);
      const lower = addr.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      pools.push({
        address: addr,
        mainToken: String(parsed.args.mainToken),
        admin: String(parsed.args.admin),
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
      });
    } catch {
      // Ignore mismatched log shapes
    }
  }

  return pools.sort((a, b) => b.blockNumber - a.blockNumber);
}

export async function discoverPoolComparativeTokens(
  provider: ethers.Provider,
  poolAddress: string,
  lookbackBlocks = 120000
): Promise<string[]> {
  const contract = new ethers.Contract(poolAddress, CSSTABLE_POOL_ABI, provider);
  const iface = new ethers.Interface(CSSTABLE_POOL_ABI);
  try {
    const logs = await queryEventLogsChunked(contract, contract.filters.RateSet(), provider, lookbackBlocks, 25000);
    const set = new Set<string>();
    for (const log of logs) {
      try {
        const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
        if (parsed?.name === 'RateSet' && ethers.isAddress(parsed.args.token)) {
          set.add(ethers.getAddress(String(parsed.args.token)));
        }
      } catch {
        // Ignore unparseable log
      }
    }
    return Array.from(set);
  } catch {
    return [];
  }
}

export async function readPoolSnapshot(
  provider: ethers.Provider,
  network: InkNetwork,
  poolAddress: string,
  userAddress: string | null,
  knownCompTokenAddresses: string[]
): Promise<PoolSnapshot> {
  const normalizedPool = ethers.getAddress(poolAddress);
  const code = await provider.getCode(normalizedPool);

  if (!code || code === '0x') {
    return {
      address: normalizedPool,
      existsOnChain: false,
      initialized: false,
      implementation: ZERO_ADDRESS,
      mainToken: {
        address: ZERO_ADDRESS,
        symbol: network.nativeCurrency.symbol,
        name: 'Native Ether',
        decimals: 18,
        isNative: true,
      },
      mainPoolBalance: 0n,
      mainUserWalletBalance: 0n,
      mainUserDepositBalance: 0n,
      mainUserAllowance: 0n,
      admin: ZERO_ADDRESS,
      paused: false,
      feeBps: 0,
      minUpdateInterval: 0n,
      maxRateChangeBps: 0,
      comparativeTokens: [],
      depositOrderHint: 'user-token',
    };
  }

  const pool = new ethers.Contract(normalizedPool, CSSTABLE_POOL_ABI, provider);
  const [implementation, mainTokenAddr, admin, paused, feeBps, minUpdateInterval, maxRateChangeBps, initialized] =
    await Promise.all([
      pool.implementation().catch(() => ZERO_ADDRESS),
      pool.mainToken().catch(() => ZERO_ADDRESS),
      pool.admin().catch(() => ZERO_ADDRESS),
      pool.paused().catch(() => false),
      pool.feeBps().catch(() => 30),
      pool.minUpdateInterval().catch(() => 0n),
      pool.maxRateChangeBps().catch(() => 0),
      pool.initialized().catch(() => true),
    ]);

  const mainMeta = await fetchTokenMeta(provider, String(mainTokenAddr), network.nativeCurrency.symbol);

  const [mainPoolBalance, mainUserWalletBalance, mainUserAllowance, mainDepositUserFirst] = await Promise.all([
    fetchBalance(provider, mainMeta.address, normalizedPool),
    userAddress ? fetchBalance(provider, mainMeta.address, userAddress) : Promise.resolve(0n),
    userAddress ? fetchAllowance(provider, mainMeta.address, userAddress, normalizedPool) : Promise.resolve(0n),
    userAddress ? pool.deposits(userAddress, mainMeta.address).catch(() => 0n) : Promise.resolve(0n),
  ]);

  // Ensure unique normalized addresses (excluding mainToken itself)
  const uniqueComp = Array.from(
    new Set(
      knownCompTokenAddresses
        .filter((a) => ethers.isAddress(a))
        .map((a) => ethers.getAddress(a))
        .filter((a) => a.toLowerCase() !== mainMeta.address.toLowerCase())
    )
  );

  const compStates: ComparativeTokenState[] = await Promise.all(
    uniqueComp.map(async (tokenAddr) => {
      const [meta, tokenInfo, poolBalance, userWalletBalance, userDepositBalance, userAllowance] = await Promise.all([
        fetchTokenMeta(provider, tokenAddr, network.nativeCurrency.symbol),
        pool
          .tokens(tokenAddr)
          .catch(() => [false, 0n, 0n, 0n] as const),
        fetchBalance(provider, tokenAddr, normalizedPool),
        userAddress ? fetchBalance(provider, tokenAddr, userAddress) : Promise.resolve(0n),
        userAddress ? pool.deposits(userAddress, tokenAddr).catch(() => 0n) : Promise.resolve(0n),
        userAddress ? fetchAllowance(provider, tokenAddr, userAddress, normalizedPool) : Promise.resolve(0n),
      ]);

      const exists = Boolean(tokenInfo[0]);
      const rate = BigInt(tokenInfo[1]);
      const minReserve = BigInt(tokenInfo[2]);
      const lastRateUpdate = BigInt(tokenInfo[3]);

      return {
        meta,
        exists,
        rate,
        minReserve,
        lastRateUpdate,
        poolBalance,
        userWalletBalance,
        userDepositBalance: BigInt(userDepositBalance),
        userAllowance,
      };
    })
  );

  return {
    address: normalizedPool,
    existsOnChain: true,
    initialized: Boolean(initialized),
    implementation: String(implementation),
    mainToken: mainMeta,
    mainPoolBalance,
    mainUserWalletBalance,
    mainUserDepositBalance: BigInt(mainDepositUserFirst),
    mainUserAllowance,
    admin: String(admin),
    paused: Boolean(paused),
    feeBps: Number(feeBps),
    minUpdateInterval: BigInt(minUpdateInterval),
    maxRateChangeBps: Number(maxRateChangeBps),
    comparativeTokens: compStates,
    depositOrderHint: 'user-token',
  };
}

export async function fetchRecentEvents(
  provider: ethers.Provider,
  address: string,
  lookbackBlocks = 80000
): Promise<ParsedEventRecord[]> {
  const iface = new ethers.Interface(CSSTABLE_POOL_ABI);
  const latest = await provider.getBlockNumber();
  const start = Math.max(0, latest - lookbackBlocks);
  const chunkSize = 20000;
  const collected: ParsedEventRecord[] = [];

  for (let from = start; from <= latest; from += chunkSize) {
    const to = Math.min(latest, from + chunkSize - 1);
    let logs: ethers.Log[] = [];
    try {
      logs = await provider.getLogs({ address, fromBlock: from, toBlock: to });
    } catch {
      continue;
    }

    for (const log of logs) {
      try {
        const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
        if (!parsed) continue;
        let summary = '';
        switch (parsed.name) {
          case 'PoolCreated':
            summary = `Clone ${shortenAddress(String(parsed.args.pool))} · Main ${shortenAddress(String(parsed.args.mainToken))} · Admin ${shortenAddress(String(parsed.args.admin))}`;
            break;
          case 'RateSet':
            summary = `Token ${shortenAddress(String(parsed.args.token))} · Raw rate ${formatIntegerWithCommas(BigInt(parsed.args.rate))}`;
            break;
          case 'RateLimitsSet':
            summary = `Min interval ${formatIntegerWithCommas(BigInt(parsed.args.minInterval))}s · Max change ${Number(parsed.args.maxChangeBps) / 100}%`;
            break;
          case 'Deposited':
            summary = `${shortenAddress(String(parsed.args.user))} deposited ${formatRawAmount(BigInt(parsed.args.amount), 18, 6)} raw(18) of ${shortenAddress(String(parsed.args.token))}`;
            break;
          case 'Withdrawn':
            summary = `${shortenAddress(String(parsed.args.user))} withdrew ${formatRawAmount(BigInt(parsed.args.amount), 18, 6)} raw(18) of ${shortenAddress(String(parsed.args.token))}`;
            break;
          case 'Swapped':
            summary = `${shortenAddress(String(parsed.args.user))} · ${shortenAddress(String(parsed.args.tokenIn))} → ${shortenAddress(String(parsed.args.tokenOut))} · Fee ${formatIntegerWithCommas(BigInt(parsed.args.fee))} raw`;
            break;
          case 'Paused':
            summary = parsed.args.paused ? 'Pool swaps paused' : 'Pool swaps resumed';
            break;
          case 'FeeUpdated':
            summary = `Swap fee set to ${formatIntegerWithCommas(Number(parsed.args.feeBps))} bps (${(Number(parsed.args.feeBps) / 100).toFixed(2)}%)`;
            break;
          default:
            summary = parsed.name;
        }
        collected.push({
          id: `${log.transactionHash}-${log.index}`,
          eventName: parsed.name,
          blockNumber: log.blockNumber,
          txHash: log.transactionHash,
          summary,
          sourceAddress: address,
        });
      } catch {
        // Ignore unrelated events
      }
    }
  }

  return collected.sort((a, b) => b.blockNumber - a.blockNumber).slice(0, 60);
}
