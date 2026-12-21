export interface StoredWorkspace {
  trackedPools: Record<string, string[]>; // networkKey -> pool addresses
  trackedTokens: Record<string, string[]>; // `${networkKey}:${poolLower}` -> token addresses
}

const STORAGE_KEY = 'csstablepool_ink_workspace_v1';

function loadRaw(): StoredWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { trackedPools: {}, trackedTokens: {} };
    const parsed = JSON.parse(raw) as Partial<StoredWorkspace>;
    return {
      trackedPools: parsed.trackedPools && typeof parsed.trackedPools === 'object' ? parsed.trackedPools : {},
      trackedTokens: parsed.trackedTokens && typeof parsed.trackedTokens === 'object' ? parsed.trackedTokens : {},
    };
  } catch {
    return { trackedPools: {}, trackedTokens: {} };
  }
}

function saveRaw(data: StoredWorkspace): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function getTrackedPools(networkKey: string): string[] {
  const data = loadRaw();
  return data.trackedPools[networkKey] || [];
}

export function addTrackedPool(networkKey: string, poolAddress: string): string[] {
  const data = loadRaw();
  const existing = data.trackedPools[networkKey] || [];
  const lower = poolAddress.toLowerCase();
  if (!existing.some((p) => p.toLowerCase() === lower)) {
    data.trackedPools[networkKey] = [poolAddress, ...existing];
    saveRaw(data);
  }
  return data.trackedPools[networkKey];
}

export function removeTrackedPool(networkKey: string, poolAddress: string): string[] {
  const data = loadRaw();
  const existing = data.trackedPools[networkKey] || [];
  const lower = poolAddress.toLowerCase();
  data.trackedPools[networkKey] = existing.filter((p) => p.toLowerCase() !== lower);
  saveRaw(data);
  return data.trackedPools[networkKey];
}

export function getTrackedTokens(networkKey: string, poolAddress: string): string[] {
  const data = loadRaw();
  const key = `${networkKey}:${poolAddress.toLowerCase()}`;
  return data.trackedTokens[key] || [];
}

export function addTrackedToken(networkKey: string, poolAddress: string, tokenAddress: string): string[] {
  const data = loadRaw();
  const key = `${networkKey}:${poolAddress.toLowerCase()}`;
  const existing = data.trackedTokens[key] || [];
  const lower = tokenAddress.toLowerCase();
  if (!existing.some((t) => t.toLowerCase() === lower)) {
    data.trackedTokens[key] = [...existing, tokenAddress];
    saveRaw(data);
  }
  return data.trackedTokens[key];
}

export function removeTrackedToken(networkKey: string, poolAddress: string, tokenAddress: string): string[] {
  const data = loadRaw();
  const key = `${networkKey}:${poolAddress.toLowerCase()}`;
  const existing = data.trackedTokens[key] || [];
  const lower = tokenAddress.toLowerCase();
  data.trackedTokens[key] = existing.filter((t) => t.toLowerCase() !== lower);
  saveRaw(data);
  return data.trackedTokens[key];
}
