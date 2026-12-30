import type { LocationSelection } from './territory';

export type RoofType = 'SIMPLES' | 'LISO' | 'SEMI' | 'SAND';
export type GatePosition = 'FRENTE' | 'LATERAL';
export type YesNo = 'S' | 'N';
export type QuoteStatus = 'RASCUNHO' | 'ENVIADO' | 'NEGOCIACAO' | 'FECHADO' | 'PERDIDO';

export interface WallClosures {
  frontWidth: boolean;
  backWidth: boolean;
  leftLength: boolean;
  rightLength: boolean;
}

export interface BalconyConfig {
  front: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
}

export interface CloudAttachmentRef {
  attachmentId: string;
  provider: 's3' | 'r2' | 'gcs' | 'supabase';
  objectKey: string;
  uploadedAt: string;
  expiresOrArchivedAt?: string;
  sha256: string;
}

export interface QuoteInputV133 {
  quoteId: string;
  version: '1.33';
  createdAt: string;
  vendorId: string;
  pricingConfigVersion?: string;

  client: {
    name: string;
    contact?: string;
    phone: string;
    location: LocationSelection;
  };

  shed: {
    quantity: number;
    widthL: number;
    lengthC: number;
    heightH: number;
    assembly: YesNo;
    closures: WallClosures;
    gate: {
      enabled: boolean;
      widthMeters: number;
      position: GatePosition;
    };
    roofType: RoofType;
    lateralInsulation: RoofType | 'NONE';
    precastSlabHeightM: number;
    floorPolishedConcrete: YesNo;
    ridgeVentLantern: YesNo;
    gutterSides: 0 | 1 | 2;
    fasciaWidthSides: 0 | 1 | 2;
    fasciaLengthSides: 0 | 1 | 2;
    otherAdditionsValue: number;
    marginPct?: number;
    discountPct?: number;
    sentValueOverride?: number;
    notes?: string;
  };

  visuals: {
    balconies: BalconyConfig;
    clientAttachment?: CloudAttachmentRef;
  };

  costEngineMeta?: {
    targetEngine: 'v1.33' | 'v2.1';
    steelIndexRef?: string;
    freightTableRef?: string;
  };
}