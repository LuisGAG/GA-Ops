type ViteEnv = Record<string, string | undefined>;

const metaEnv: ViteEnv =
  (import.meta as ImportMeta & { env?: ViteEnv }).env ?? {};

export const appConfig = {
  basePath: metaEnv.VITE_APP_BASE_PATH || '/',
  apiBaseUrl: metaEnv.VITE_API_BASE_URL || '',
  enableViaCep: metaEnv.VITE_VIACEP_ENABLED !== 'false',
  defaultEngine: (metaEnv.VITE_PRICING_ENGINE_DEFAULT || 'v1.33') as 'v1.33' | 'v2.1',
  tempUploadTtlDays: Number(metaEnv.VITE_TEMP_UPLOAD_TTL_DAYS || 30),
};
