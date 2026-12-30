import type { PricingConfig } from '../../types/pricing-config';
import type { QuoteInputV133 } from '../../types/quote';
import {
  calculateQuoteV133,
  type QuoteBreakdown,
  type QuoteCalculationResult,
} from './v133';

export type PricingEngineId = 'v1.33' | 'v2.1';

export function runPricingEngine(
  engine: PricingEngineId,
  input: QuoteInputV133,
  config: PricingConfig
): QuoteCalculationResult {
  switch (engine) {
    case 'v1.33':
    case 'v2.1': // placeholder até a implementação do motor de custos reais v2.1
      return calculateQuoteV133(input, config);
  }
}

export { calculateQuoteV133 };
export type { QuoteBreakdown, QuoteCalculationResult };