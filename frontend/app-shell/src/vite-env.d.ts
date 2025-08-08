/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LAUNCHDARKLY_CLIENT_ID?: string;
  // Add other environment variables here as needed
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
