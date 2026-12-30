export type MgRegion = 'CENTRO_SUL' | 'NORTE' | 'NAO_APLICA';
export type KmSource = 'cache' | 'viacep_fallback' | 'missing_route' | 'manual_override';

export interface TerritoryRule {
  uf: string;
  regionLabel: string;
  territoryKey: string;
  assignedVendor?: string;
}

export interface LocationSelection {
  cep?: string;
  uf: string;
  city: string;
  mgRegion: MgRegion;
  km: number | null;
  kmSource: KmSource;
  assignedVendor?: string;
  isVendorTerritory: boolean;
}