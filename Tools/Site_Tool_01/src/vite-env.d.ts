/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_BASE_PATH?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_VIACEP_ENABLED?: string;
  readonly VITE_PRICING_ENGINE_DEFAULT?: 'v1.33' | 'v2.1';
  readonly VITE_TEMP_UPLOAD_TTL_DAYS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}