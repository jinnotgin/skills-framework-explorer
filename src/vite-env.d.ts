/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly APP_ROUTER_MODE: 'history' | 'hash';
  readonly APP_COMMIT: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
