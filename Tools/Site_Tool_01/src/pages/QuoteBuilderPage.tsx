import { appConfig } from '../config/app.config';
import {
  runPricingEngine,
  type PricingEngineId,
  type QuoteCalculationResult,
} from '../engines/pricing';
import { getDeviceId, loadAuthState } from '../services/authService';
import { loadPricingConfig } from '../services/pricingConfigService';
import { buildAuditRecord } from '../services/syncService';
import { saveQuoteRecord } from '../services/quoteStorage';
import type { PricingConfig } from '../types/pricing-config';
import type { QuoteInputV133 } from '../types/quote';
import type { QuoteAuditRecord } from '../types/sync';

export interface PdfLayerOverlay {
  id: string;
  zIndex: number;
  assetKey: string;
  visible: boolean;
  label: string;
}

export interface QuoteBuilderState {
  vendorId: string;
  vendorName: string;
  deviceId: string;
  engine: PricingEngineId;
  pricingConfig: PricingConfig;
  calculation: QuoteCalculationResult;
  page1Layers: PdfLayerOverlay[];
  page2Sections: {
    footingsNote: string;
    assemblyNote: string;
    validityDays: number;
    hasAttachment: boolean;
  };
}

export function buildQuoteStageLayers(input: QuoteInputV133): PdfLayerOverlay[] {
  const isLarge = input.shed.widthL * input.shed.lengthC >= 600;
  const closureCount = [
    input.shed.closures.frontWidth,
    input.shed.closures.backWidth,
    input.shed.closures.leftLength,
    input.shed.closures.rightLength,
  ].filter(Boolean).length;
  const isClosed = closureCount === 4;

  const layers: PdfLayerOverlay[] = [
    { id: 'bg', zIndex: 1, assetKey: 'stage/bg_terra_roxa_ceu.png', visible: true, label: 'Cenário base' },
    {
      id: 'shed',
      zIndex: 2,
      assetKey: `sheds/${isLarge ? 'grande' : 'normal'}_${isClosed ? 'fechado' : 'aberto'}.png`,
      visible: true,
      label: 'Estrutura base',
    },
    {
      id: 'roof',
      zIndex: 3,
      assetKey: `roofs/overlay_${input.shed.roofType.toLowerCase()}.png`,
      visible: true,
      label: 'Telha',
    },
    {
      id: 'floor',
      zIndex: 4,
      assetKey: 'cuts/overlay_piso_armado.png',
      visible: input.shed.floorPolishedConcrete === 'S',
      label: 'Piso polido armado',
    },
    {
      id: 'gate',
      zIndex: 5,
      assetKey: `gates/overlay_portao_${input.shed.gate.position.toLowerCase()}.png`,
      visible: input.shed.gate.enabled,
      label: 'Portão',
    },
  ];

  const { balconies } = input.visuals;
  const activeBalconies = [
    balconies.front && 'frente',
    balconies.back && 'fundo',
    balconies.left && 'esq',
    balconies.right && 'dir',
  ].filter(Boolean) as string[];

  if (activeBalconies.length > 0) {
    layers.push({
      id: 'balconies',
      zIndex: 6,
      assetKey: `balconies/overlay_${activeBalconies.join('_')}.png`,
      visible: true,
      label: 'Varandas',
    });
  }

  return layers;
}

export function buildQuoteBuilderState(
  input: QuoteInputV133,
  engine: PricingEngineId = appConfig.defaultEngine
): QuoteBuilderState {
  const auth = loadAuthState();
  const { config } = loadPricingConfig();
  const calculation = runPricingEngine(engine, input, config);

  return {
    vendorId: auth.session?.vendorId ?? input.vendorId,
    vendorName: auth.session?.name ?? 'Vendedor local',
    deviceId: getDeviceId(),
    engine,
    pricingConfig: config,
    calculation,
    page1Layers: buildQuoteStageLayers(input),
    page2Sections: {
      footingsNote:
        'Sapatas por conta do cliente conforme especificações repassadas pela Cenci no contrato (referência comum ~5 m, sujeita ao projeto).',
      assemblyNote:
        input.shed.assembly === 'S'
          ? 'Montagem incluída conforme escopo; equipe e obra de referência na página 2.'
          : 'Sem montagem incluída; fornecimento conforme condições comerciais.',
      validityDays: config.commercial.defaultValidityDays,
      hasAttachment: Boolean(input.visuals.clientAttachment),
    },
  };
}

export async function saveAndQueueQuote(
  input: QuoteInputV133,
  pdfBytes?: ArrayBuffer
): Promise<QuoteAuditRecord> {
  const state = buildQuoteBuilderState(input);
  const record = await buildAuditRecord({
    record: {
      quoteId: input.quoteId,
      vendorId: state.vendorId,
      vendorName: state.vendorName,
      deviceId: state.deviceId,
      status: 'ENVIADO',
      createdAt: input.createdAt,
      totalWithoutDiscount: state.calculation.subtotalWithoutDiscount,
      totalWithDiscount: state.calculation.finalPrice,
      estimatedCommission: state.calculation.estimatedCommission,
      payloadSnapshot: input,
    },
    pdfBytes,
  });

  await saveQuoteRecord(record);
  return record;
}