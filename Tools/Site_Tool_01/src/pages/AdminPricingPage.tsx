import type { VendorSession } from '../types/auth';
import type { PricingConfig } from '../types/pricing-config';
import { canAccessAdmin } from '../services/authService';
import {
  loadPricingConfig,
  publishPricingConfig,
  rollbackPricingConfig,
} from '../services/pricingConfigService';

export interface AdminPricingViewModel {
  allowed: boolean;
  blockedReason?: string;
  config: PricingConfig;
  source: string;
  historyVersions: string[];
}

export function createAdminPricingViewModel(
  session: VendorSession | null
): AdminPricingViewModel {
  const loaded = loadPricingConfig();

  if (!canAccessAdmin(session)) {
    return {
      allowed: false,
      blockedReason: 'Acesso restrito a administrador.',
      config: loaded.config,
      source: loaded.source,
      historyVersions: [],
    };
  }

  return {
    allowed: true,
    config: loaded.config,
    source: loaded.source,
    historyVersions: loaded.history.map((item) => item.version),
  };
}

export function adminSavePricing(
  nextConfig: PricingConfig,
  session: VendorSession | null
): PricingConfig {
  return publishPricingConfig(nextConfig, session);
}

export function adminRollbackPricing(
  targetVersion: string,
  session: VendorSession | null
): PricingConfig {
  return rollbackPricingConfig(targetVersion, session);
}