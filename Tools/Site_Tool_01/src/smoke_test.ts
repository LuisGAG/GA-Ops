import sampleConfig from './data/defaults/pricing.sample.json';
import { runPricingEngine } from './engines/pricing';
import {
  clearVendorSession,
  loadAuthState,
  saveVendorSession,
} from './services/authService';
import {
  loadPricingConfig,
  publishPricingConfig,
} from './services/pricingConfigService';
import {
  buildQuoteBuilderState,
  saveAndQueueQuote,
} from './pages/QuoteBuilderPage';                                       // ou importe de ./pages/QuoteBuilderPage se mantiver lá
import { listQuoteRecords } from './services/quoteStorage';
import type { PricingConfig } from './types/pricing-config';
import type { QuoteInputV133 } from './types/quote';

async function main() {
  const baseConfig = sampleConfig as PricingConfig;

  // 1. Testar bloqueio de admin para vendedor comum
  saveVendorSession({
    vendorId: 'gui',
    name: 'Luís Guilherme',
    email: 'gui@gaops.com.br',
    role: 'vendor',
    commissionRate: 0.03,
    allowedTerritories: ['MG-N', 'BA'],
    tokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
    deviceId: 'smoke-device',
  });

  let blocked = false;
  try {
    publishPricingConfig(baseConfig, loadAuthState().session);
  } catch {
    blocked = true;
  }
  console.log('1. Bloqueio admin para vendor:', blocked);

  // 2. Testar publicação como admin
  saveVendorSession({
    vendorId: 'admin-01',
    name: 'Admin GA Ops',
    email: 'admin@gaops.com.br',
    role: 'admin',
    commissionRate: 0.03,
    allowedTerritories: ['*'],
    tokenExpiresAt: new Date(Date.now() + 86400_000).toISOString(),
    deviceId: 'smoke-device',
  });

  const published = publishPricingConfig(
    { ...baseConfig, version: '1.33.1-smoke' },
    loadAuthState().session
  );
  console.log('2. Config ativa:', loadPricingConfig().config.version, published.version);

  // 3. Testar cálculo v1.33 com missing_routes (km: null) e MG sem região
  const sampleQuote: QuoteInputV133 = {
    quoteId: 'quote-smoke-001',
    version: '1.33',
    createdAt: new Date().toISOString(),
    vendorId: 'gui',
    client: {
      name: 'Cliente Teste',
      phone: '34999999999',
      location: {
        uf: 'MG',
        city: 'Montes Claros',
        mgRegion: 'NAO_APLICA',
        km: null,
        kmSource: 'missing_route',
        isVendorTerritory: true,
      },
    },
    shed: {
      quantity: 1,
      widthL: 10,
      lengthC: 20,
      heightH: 6,
      assembly: 'S',
      closures: {
        frontWidth: true,
        backWidth: false,
        leftLength: false,
        rightLength: false,
      },
      gate: { enabled: true, widthMeters: 4, position: 'FRENTE' },
      roofType: 'SAND',
      lateralInsulation: 'NONE',
      precastSlabHeightM: 0,
      floorPolishedConcrete: 'S',
      ridgeVentLantern: 'N',
      gutterSides: 2,
      fasciaWidthSides: 0,
      fasciaLengthSides: 0,
      otherAdditionsValue: 0,
      discountPct: 0,
    },
    visuals: {
      balconies: { front: false, back: false, left: false, right: false },
    },
  };

  const calc = runPricingEngine('v1.33', sampleQuote, published);
  console.log('3. Cálculo v1.33:', {
    finalPrice: calc.finalPrice,
    freightPendingManualKm: calc.breakdown.freightPendingManualKm,
    warnings: calc.warnings,
  });

  // 4. Salvar na fila offline + conferir hash e listagem
  const state = buildQuoteBuilderState(sampleQuote, 'v1.33');
  const saved = await saveAndQueueQuote(sampleQuote);
  const records = await listQuoteRecords('gui');
  console.log('4. Fila offline:', {
    layersCount: state.page1Layers.length,
    pdfSha256: saved.pdfSha256.slice(0, 12),
    syncState: saved.syncState,
    totalRecordsGui: records.length,
  });

  clearVendorSession();
}

main().catch((err) => {
  console.error(err);
  globalThis.setTimeout(() => {
    throw err;
  }, 0);
});