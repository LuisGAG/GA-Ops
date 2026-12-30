export interface PricingTier {
  widthL: number;
  lengthC: number;
  baseHeightM: number;
  maxHeightM: number;
  dropPct?: number;
  skeletonPrice: number;
  closedPrice: number;
}

export interface PricingConfig {
  configId: string;
  version: string;
  updatedAt: string;
  updatedByAdminId: string;
  notes?: string;
  commercial: {
    commissionRate: number;
    defaultValidityDays: number;
    freightPerKm: number;
    originCity: string;
  };
  unitPrices: {
    floorPolishedPerM2: number;
    roofSimplePerM2: number;
    roofLisoPerM2: number;
    roofSemiPerM2: number;
    roofSandPerM2: number;
    precastSlabPerM2: number;
    gutterPerLinearM: number;
    fasciaPerM2: number;
    gatePerLinearM: number;
    ridgeVentPerLinearM: number;
    heightExtraPerM2: number;
    assemblyDiscountOpenPerM2: number;
    assemblyDiscountClosedPerM2: number;
  };
  tiers: PricingTier[];
}