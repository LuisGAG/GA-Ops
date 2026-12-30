import type { PricingConfig, PricingTier } from '../../types/pricing-config';
import type { QuoteInputV133, RoofType } from '../../types/quote';

export interface QuoteBreakdown {
  areaM2: number;
  perimeterM: number;
  closureCount: number;
  matchedTier: PricingTier | null;
  baseStructurePrice: number;
  heightExtraPrice: number;
  floorPrice: number;
  roofExtraPrice: number;
  precastSlabPrice: number;
  gutterPrice: number;
  fasciaPrice: number;
  gatePrice: number;
  ridgeVentPrice: number;
  otherAdditionsPrice: number;
  assemblyDiscountPrice: number;
  freightPrice: number | null;
  freightPendingManualKm: boolean;
}

export interface QuoteCalculationResult {
  engineVersion: '1.33';
  configId: string;
  configVersion: string;
  breakdown: QuoteBreakdown;
  subtotalWithoutDiscount: number;
  discountAmount: number;
  finalPrice: number;
  estimatedCommission: number;
  warnings: string[];
}

const ROOF_PRICE_KEY: Record<RoofType, keyof PricingConfig['unitPrices']> = {
  SIMPLES: 'roofSimplePerM2',
  LISO: 'roofLisoPerM2',
  SEMI: 'roofSemiPerM2',
  SAND: 'roofSandPerM2',
};

function findClosestTier(tiers: PricingTier[], widthL: number, lengthC: number): PricingTier | null {
  if (tiers.length === 0) return null;

  const exact = tiers.find((t) => t.widthL === widthL && t.lengthC === lengthC);
  if (exact) return exact;

  const targetArea = widthL * lengthC;
  return [...tiers].sort(
    (a, b) => Math.abs(a.widthL * a.lengthC - targetArea) - Math.abs(b.widthL * b.lengthC - targetArea)
  )[0];
}

export function calculateQuoteV133(
  input: QuoteInputV133,
  config: PricingConfig
): QuoteCalculationResult {
  const warnings: string[] = [];
  const { shed, client } = input;

  const qty = Math.max(1, shed.quantity);
  const widthL = Math.max(0, shed.widthL);
  const lengthC = Math.max(0, shed.lengthC);
  const heightH = Math.max(0, shed.heightH);
  const areaM2 = widthL * lengthC * qty;
  const perimeterM = 2 * (widthL + lengthC);

  const closureCount = [
    shed.closures.frontWidth,
    shed.closures.backWidth,
    shed.closures.leftLength,
    shed.closures.rightLength,
  ].filter(Boolean).length;

  const isClosed = closureCount === 4;
  const matchedTier = findClosestTier(config.tiers, widthL, lengthC);

  if (!matchedTier) {
    warnings.push('Tabela de faixas vazia: base estrutural zerada.');
  } else if (matchedTier.widthL !== widthL || matchedTier.lengthC !== lengthC) {
    warnings.push(
      `Dimensão ${widthL}x${lengthC}m sem linha exata; usando faixa de referência ${matchedTier.widthL}x${matchedTier.lengthC}m.`
    );
  }

  const baseStructurePrice = matchedTier
    ? (isClosed ? matchedTier.closedPrice : matchedTier.skeletonPrice) * qty
    : 0;

  const extraHeightM = matchedTier ? Math.max(0, heightH - matchedTier.baseHeightM) : 0;
  const heightExtraPrice = extraHeightM * areaM2 * config.unitPrices.heightExtraPerM2;

  const floorPrice =
    shed.floorPolishedConcrete === 'S'
      ? areaM2 * config.unitPrices.floorPolishedPerM2
      : 0;

  const roofExtraPrice = areaM2 * config.unitPrices[ROOF_PRICE_KEY[shed.roofType]];

  const precastSlabPrice =
    shed.precastSlabHeightM > 0
      ? perimeterM * shed.precastSlabHeightM * config.unitPrices.precastSlabPerM2
      : 0;

  const gutterPrice = shed.gutterSides * lengthC * config.unitPrices.gutterPerLinearM;

  const fasciaPrice =
    (shed.fasciaWidthSides * widthL + shed.fasciaLengthSides * lengthC) *
    heightH *
    config.unitPrices.fasciaPerM2;

  const gatePrice = shed.gate.enabled
    ? Math.max(0, shed.gate.widthMeters) * config.unitPrices.gatePerLinearM
    : 0;

  const ridgeVentPrice =
    shed.ridgeVentLantern === 'S'
      ? lengthC * config.unitPrices.ridgeVentPerLinearM
      : 0;

  const otherAdditionsPrice = Math.max(0, shed.otherAdditionsValue || 0);

  const assemblyDiscountPrice =
    shed.assembly === 'N'
      ? areaM2 *
        (isClosed
          ? config.unitPrices.assemblyDiscountClosedPerM2
          : config.unitPrices.assemblyDiscountOpenPerM2)
      : 0;

  const km = client.location.km;
  const freightPendingManualKm = km === null || km === undefined;
  if (freightPendingManualKm) {
    warnings.push('Rota sem KM no cache local (missing_routes): frete pendente de conferência.');
  }

  const freightPrice = freightPendingManualKm
    ? null
    : Math.max(0, km) * config.commercial.freightPerKm * qty;

  const subtotalWithoutDiscount = Math.max(
    0,
    baseStructurePrice +
      heightExtraPrice +
      floorPrice +
      roofExtraPrice +
      precastSlabPrice +
      gutterPrice +
      fasciaPrice +
      gatePrice +
      ridgeVentPrice +
      otherAdditionsPrice -
      assemblyDiscountPrice +
      (freightPrice ?? 0)
  );

  const clampedDiscountPct = Math.min(Math.max(shed.discountPct ?? 0, 0), 100);
  const computedFinal = subtotalWithoutDiscount * (1 - clampedDiscountPct / 100);

  const finalPrice =
    typeof shed.sentValueOverride === 'number' && shed.sentValueOverride > 0
      ? shed.sentValueOverride
      : computedFinal;

  const discountAmount = Math.max(0, subtotalWithoutDiscount - finalPrice);
  const estimatedCommission = finalPrice * config.commercial.commissionRate;

  if (client.location.uf === 'MG' && client.location.mgRegion === 'NAO_APLICA') {
    warnings.push('UF MG exige região (Centro-Sul ou Norte) para validar a praça.');
  }

  return {
    engineVersion: '1.33',
    configId: config.configId,
    configVersion: config.version,
    breakdown: {
      areaM2,
      perimeterM,
      closureCount,
      matchedTier,
      baseStructurePrice,
      heightExtraPrice,
      floorPrice,
      roofExtraPrice,
      precastSlabPrice,
      gutterPrice,
      fasciaPrice,
      gatePrice,
      ridgeVentPrice,
      otherAdditionsPrice,
      assemblyDiscountPrice,
      freightPrice,
      freightPendingManualKm,
    },
    subtotalWithoutDiscount,
    discountAmount,
    finalPrice,
    estimatedCommission,
    warnings,
  };
}