import sampleConfig from '../data/defaults/pricing.sample.json';
import type { PricingConfig } from '../types/pricing-config';
import type { VendorSession } from '../types/auth';
import { appConfig } from '../config/app.config';
import { canAccessAdmin } from './authService';

const ACTIVE_CONFIG_KEY = 'gaops_site_tool_01_pricing_active_v1';
const HISTORY_CONFIG_KEY = 'gaops_site_tool_01_pricing_history_v1';
const MAX_HISTORY_ITEMS = 15;

export interface PricingConfigLoadResult {
  config: PricingConfig;
  source: 'local_cache' | 'default_sample' | 'remote_sync';
  history: PricingConfig[];
}

function readJson<T>(key: string): T | null {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Ignora falha de quota/storage
  }
}

export function getDefaultPricingConfig(): PricingConfig {
  return sampleConfig as PricingConfig;
}

export function loadPricingConfig(): PricingConfigLoadResult {
  const history = readJson<PricingConfig[]>(HISTORY_CONFIG_KEY) ?? [];
  const cached = readJson<PricingConfig>(ACTIVE_CONFIG_KEY);

  if (cached) {
    return { config: cached, source: 'local_cache', history };
  }

  const fallback = getDefaultPricingConfig();
  return { config: fallback, source: 'default_sample', history };
}

export function publishPricingConfig(
  nextConfig: PricingConfig,
  actor: VendorSession | null
): PricingConfig {
  if (!canAccessAdmin(actor)) {
    throw new Error('Permissão negada: apenas administrador pode publicar tabela de preços.');
  }

  const current = loadPricingConfig();
  const normalized: PricingConfig = {
    ...nextConfig,
    updatedAt: new Date().toISOString(),
    updatedByAdminId: actor!.vendorId,
  };

  const nextHistory = [
    current.config,
    ...current.history.filter((item) => item.version !== current.config.version),
  ].slice(0, MAX_HISTORY_ITEMS);

  writeJson(ACTIVE_CONFIG_KEY, normalized);
  writeJson(HISTORY_CONFIG_KEY, nextHistory);
  return normalized;
}

export function rollbackPricingConfig(
  targetVersion: string,
  actor: VendorSession | null
): PricingConfig {
  if (!canAccessAdmin(actor)) {
    throw new Error('Permissão negada: apenas administrador pode reverter tabela de preços.');
  }

  const current = loadPricingConfig();
  const match = current.history.find((item) => item.version === targetVersion);
  if (!match) {
    throw new Error(`Versão de precificação não encontrada no histórico: ${targetVersion}`);
  }

  return publishPricingConfig(match, actor);
}

export async function syncPricingConfigFromServer(
  bearerToken?: string
): Promise<PricingConfigLoadResult> {
  const current = loadPricingConfig();
  if (!appConfig.apiBaseUrl) {
    return current;
  }

  const response = await fetch(`${appConfig.apiBaseUrl}/pricing/active`, {
    headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : undefined,
  });

  if (!response.ok) {
    return current;
  }

  const remote = (await response.json()) as PricingConfig;
  const nextHistory = [
    current.config,
    ...current.history.filter((item) => item.version !== current.config.version),
  ].slice(0, MAX_HISTORY_ITEMS);

  writeJson(ACTIVE_CONFIG_KEY, remote);
  writeJson(HISTORY_CONFIG_KEY, nextHistory);

  return { config: remote, source: 'remote_sync', history: nextHistory };
}