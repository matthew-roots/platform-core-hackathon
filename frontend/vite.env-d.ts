interface ImportMetaEnv {
  readonly VITE_AZURE_B2C_TENANT_ID: string;
  readonly VITE_AZURE_B2C_POLICY: string;
  readonly VITE_AZURE_B2C_CLIENT_ID: string;
  readonly VITE_AZURE_B2C_AUTHORITY: string;
  readonly VITE_AZURE_B2C_REDIRECT_URI: string;
  readonly VITE_ENCORE_API_KEY: string;
  readonly VITE_AZURE_B2C_SCOPE: string;
  readonly VITE_API_BASE_URL: string;
  readonly VITE_DEFAULT_ORGANIZATION_ID: string;
  readonly VITE_DEFAULT_WORKSPACE_ID: string;
  readonly VITE_DEFAULT_PROJECT_ID: string;
  readonly VITE_DEFAULT_USER_ID: string;
  readonly VITE_ENVIRONMENT_ID: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
