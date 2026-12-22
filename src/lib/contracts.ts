import { ethers } from 'ethers';

export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
export const FACTORY_ADDRESS = '0x04b3a540e938c18b6268F48c1ab90FaD9d9460E5';

export interface InkNetwork {
  key: 'ink-mainnet' | 'ink-sepolia';
  name: string;
  chainId: number;
  chainIdHex: string;
  rpcUrls: string[];
  explorerUrl: string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
}

export const INK_NETWORKS: Record<'ink-mainnet' | 'ink-sepolia', InkNetwork> = {
  'ink-mainnet': {
    key: 'ink-mainnet',
    name: 'Ink Mainnet',
    chainId: 57073,
    chainIdHex: '0xdef1',
    rpcUrls: ['https://rpc-gel.inkonchain.com', 'https://rpc-qnd.inkonchain.com'],
    explorerUrl: 'https://explorer.inkonchain.com',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  },
  'ink-sepolia': {
    key: 'ink-sepolia',
    name: 'Ink Sepolia',
    chainId: 763373,
    chainIdHex: '0xba5ed',
    rpcUrls: ['https://rpc-gel-sepolia.inkonchain.com', 'https://ink-sepolia-rpc.publicnode.com'],
    explorerUrl: 'https://explorer-sepolia.inkonchain.com',
    nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
  },
};

export const CSSTABLE_POOL_ABI = [
  // State variables
  'function implementation() view returns (address)',
  'function mainToken() view returns (address)',
  'function admin() view returns (address)',
  'function paused() view returns (bool)',
  'function feeBps() view returns (uint16)',
  'function minUpdateInterval() view returns (uint256)',
  'function maxRateChangeBps() view returns (uint16)',
  'function initialized() view returns (bool)',
  'function tokens(address) view returns (bool exists, uint256 rate, uint256 minReserve, uint256 lastRateUpdate)',
  'function deposits(address, address) view returns (uint256)',

  // Factory / Init
  'function createPool(address _mainToken) returns (address)',
  'function initialize(address _mainToken, address _admin)',

  // Admin
  'function setAdmin(address newAdmin)',
  'function setFee(uint16 newFeeBps)',
  'function setPaused(bool _paused)',
  'function setRateLimits(uint256 minInterval, uint16 maxChangeBps)',
  'function addToken(address token, uint256 rate, uint256 minReserve)',
  'function updateRate(address token, uint256 newRate)',
  'function setMinReserve(address token, uint256 minReserve)',

  // Liquidity
  'function deposit(address token, uint256 amount) payable',
  'function withdraw(address token, uint256 amount)',

  // Swap
  'function swap(address tokenIn, address tokenOut, uint256 amountIn) payable returns (uint256)',

  // Events
  'event PoolCreated(address indexed pool, address indexed mainToken, address indexed admin)',
  'event RateSet(address indexed token, uint256 rate)',
  'event RateLimitsSet(uint256 minInterval, uint16 maxChangeBps)',
  'event Deposited(address indexed user, address indexed token, uint256 amount)',
  'event Withdrawn(address indexed user, address indexed token, uint256 amount)',
  'event Swapped(address indexed user, address indexed tokenIn, address indexed tokenOut, uint256 amountIn, uint256 amountOut, uint256 fee)',
  'event Paused(bool paused)',
  'event FeeUpdated(uint16 feeBps)',
];

export const ERC20_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
];

export const ONE_E18 = 10n ** 18n;
export const BPS_DENOMINATOR = 10000n;

export interface TokenMeta {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  isNative: boolean;
}

export interface ComparativeTokenState {
  meta: TokenMeta;
  exists: boolean;
  rate: bigint;
  minReserve: bigint;
  lastRateUpdate: bigint;
  poolBalance: bigint;
  userWalletBalance: bigint;
  userDepositBalance: bigint;
  userAllowance: bigint;
}

export interface PoolSnapshot {
  address: string;
  existsOnChain: boolean;
  initialized: boolean;
  implementation: string;
  mainToken: TokenMeta;
  mainPoolBalance: bigint;
  mainUserWalletBalance: bigint;
  mainUserDepositBalance: bigint;
  mainUserAllowance: bigint;
  admin: string;
  paused: boolean;
  feeBps: number;
  minUpdateInterval: bigint;
  maxRateChangeBps: number;
  comparativeTokens: ComparativeTokenState[];
  depositOrderHint: 'user-token' | 'token-user';
}

export interface ParsedEventRecord {
  id: string;
  eventName: string;
  blockNumber: number;
  txHash: string;
  summary: string;
  sourceAddress: string;
}

export function isSameAddress(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}

export function isNativeAddress(addr: string): boolean {
  return isSameAddress(addr, ZERO_ADDRESS);
}

export function shortenAddress(addr: string, start = 6, end = 4): string {
  if (!addr) return '';
  if (addr.length <= start + end + 2) return addr;
  return `${addr.slice(0, start)}…${addr.slice(-end)}`;
}

export function stripCommas(value: string): string {
  return value.replace(/,/g, '');
}

export function formatIntegerWithCommas(value: bigint | number | string): string {
  const str = typeof value === 'string' ? value : value.toString();
  const cleaned = stripCommas(str).trim();
  if (!cleaned) return '';
  const isNeg = cleaned.startsWith('-');
  const digits = isNeg ? cleaned.slice(1) : cleaned;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return isNeg ? `-${grouped}` : grouped;
}

export function formatDecimalInput(value: string): string {
  const stripped = value.replace(/[^0-9.]/g, '');
  if (!stripped) return '';
  const dotIndex = stripped.indexOf('.');
  if (dotIndex === -1) {
    const normalized = stripped.replace(/^0+(?=\d)/, '');
    return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const intRaw = stripped.slice(0, dotIndex).replace(/^0+(?=\d)/, '');
  const fracRaw = stripped.slice(dotIndex + 1).replace(/\./g, '');
  const intGrouped = intRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${intGrouped}.${fracRaw}`;
}

export function formatIntegerInput(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatRawAmount(value: bigint, decimals: number, maxFraction = 6): string {
  const formatted = ethers.formatUnits(value, decimals);
  const [whole, frac] = formatted.split('.');
  const groupedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (!frac) return groupedWhole;
  const trimmed = frac.slice(0, maxFraction).replace(/0+$/, '');
  return trimmed ? `${groupedWhole}.${trimmed}` : groupedWhole;
}

export function safeParseUnits(value: string, decimals: number): bigint | null {
  const cleaned = stripCommas(value).trim();
  if (!cleaned) return null;
  if (!/^\d*\.?\d*$/.test(cleaned) || cleaned === '.') return null;
  try {
    return ethers.parseUnits(cleaned, decimals);
  } catch {
    return null;
  }
}

/**
 * Computes exact swap output using CSstablePool formula:
 * - fee = amountIn * feeBps / 10000
 * - amountInAfterFee = amountIn - fee
 * - Main -> Comparative: (amountInAfterFee * 1e18) / rate
 * - Comparative -> Main: (amountInAfterFee * rate) / 1e18
 */
export function quoteSwap(
  amountIn: bigint,
  feeBps: number,
  rate: bigint,
  direction: 'main-to-comp' | 'comp-to-main'
): { fee: bigint; amountInAfterFee: bigint; amountOut: bigint } {
  if (amountIn <= 0n || rate <= 0n) {
    return { fee: 0n, amountInAfterFee: 0n, amountOut: 0n };
  }
  const fee = (amountIn * BigInt(feeBps)) / BPS_DENOMINATOR;
  const amountInAfterFee = amountIn - fee;
  const amountOut =
    direction === 'main-to-comp'
      ? (amountInAfterFee * ONE_E18) / rate
      : (amountInAfterFee * rate) / ONE_E18;
  return { fee, amountInAfterFee, amountOut };
}

/**
 * Converts a human-readable rate ("main tokens per 1 comparative token")
 * into raw contract rate ("main raw units per 1e18 comparative raw units").
 *
 * Math:
 *   humanMainPerComp = (mainUnits / 10^mainDec) / (compUnits / 10^compDec)
 *   rawRate = (mainUnits / compUnits) * 10^18
 *           = humanMainPerComp * 10^(18 + mainDec - compDec)
 */
export function humanRateToRawRate(
  humanMainPerComp: string,
  mainDecimals: number,
  compDecimals: number
): bigint | null {
  const cleaned = stripCommas(humanMainPerComp).trim();
  if (!cleaned || !/^\d*\.?\d*$/.test(cleaned) || cleaned === '.') return null;
  const exponent = 18 + mainDecimals - compDecimals;
  if (exponent < 0) return null;
  try {
    // Parse with high precision (up to 18 fractional digits)
    const parts = cleaned.split('.');
    const intPart = parts[0] || '0';
    const fracPart = parts[1] || '';
    if (fracPart.length > exponent) {
      // Truncate excess decimals beyond precision representable by raw uint256 rate
      const trimmedFrac = fracPart.slice(0, exponent);
      return BigInt(intPart + trimmedFrac);
    }
    return BigInt(intPart + fracPart.padEnd(exponent, '0'));
  } catch {
    return null;
  }
}

export function rawRateToHumanRate(
  rawRate: bigint,
  mainDecimals: number,
  compDecimals: number,
  maxFraction = 8
): string {
  if (rawRate <= 0n) return '0';
  const exponent = 18 + mainDecimals - compDecimals;
  if (exponent >= 0) {
    return formatRawAmount(rawRate, exponent, maxFraction);
  }
  const scaled = rawRate * 10n ** BigInt(-exponent);
  return formatRawAmount(scaled, 0, 0);
}

export function formatDuration(seconds: bigint | number): string {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return 'Disabled';
  if (s < 60) return `${s}s`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem ? `${m}m ${rem}s` : `${m}m`;
  }
  const h = Math.floor(s / 3600);
  const remM = Math.floor((s % 3600) / 60);
  const hStr = formatIntegerWithCommas(h);
  return remM ? `${hStr}h ${remM}m` : `${hStr}h`;
}

export function extractErrorMessage(err: unknown): string {
  if (!err) return 'Transaction failed.';
  if (typeof err === 'string') return err;
  const e = err as { shortMessage?: string; reason?: string; message?: string; code?: string | number };
  if (e.code === 4001 || e.code === 'ACTION_REJECTED') {
    return 'Transaction was rejected in your wallet.';
  }
  if (e.reason) return e.reason;
  if (e.shortMessage) return e.shortMessage;
  if (e.message) {
    return e.message.length > 180 ? `${e.message.slice(0, 180)}…` : e.message;
  }
  return 'Unexpected wallet or RPC error.';
}

export function getReadProvider(network: InkNetwork): ethers.JsonRpcProvider {
  return new ethers.JsonRpcProvider(network.rpcUrls[0], {
    chainId: network.chainId,
    name: network.name,
  });
}

export async function fetchTokenMeta(
  provider: ethers.Provider,
  address: string,
  nativeSymbol = 'ETH'
): Promise<TokenMeta> {
  if (isNativeAddress(address)) {
    return {
      address: ZERO_ADDRESS,
      symbol: nativeSymbol,
      name: 'Native Ether',
      decimals: 18,
      isNative: true,
    };
  }
  const erc20 = new ethers.Contract(address, ERC20_ABI, provider);
  try {
    const [symbol, name, decimals] = await Promise.all([
      erc20.symbol().catch(() => shortenAddress(address)),
      erc20.name().catch(() => 'ERC-20 Token'),
      erc20.decimals().catch(() => 18),
    ]);
    return {
      address: ethers.getAddress(address),
      symbol: String(symbol),
      name: String(name),
      decimals: Number(decimals),
      isNative: false,
    };
  } catch {
    return {
      address: ethers.isAddress(address) ? ethers.getAddress(address) : address,
      symbol: shortenAddress(address),
      name: 'ERC-20 Token',
      decimals: 18,
      isNative: false,
    };
  }
}

export async function fetchBalance(
  provider: ethers.Provider,
  tokenAddress: string,
  holder: string
): Promise<bigint> {
  if (!ethers.isAddress(holder)) return 0n;
  if (isNativeAddress(tokenAddress)) {
    return provider.getBalance(holder).catch(() => 0n);
  }
  const erc20 = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
  return erc20.balanceOf(holder).catch(() => 0n);
}

export async function fetchAllowance(
  provider: ethers.Provider,
  tokenAddress: string,
  owner: string,
  spender: string
): Promise<bigint> {
  if (isNativeAddress(tokenAddress) || !ethers.isAddress(owner) || !ethers.isAddress(spender)) {
    return ethers.MaxUint256;
  }
  const erc20 = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
  return erc20.allowance(owner, spender).catch(() => 0n);
}
