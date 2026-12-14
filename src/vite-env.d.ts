/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MS_CLIENT_ID?: string
  readonly VITE_MS_TENANT?: string
  readonly VITE_GOOGLE_CLIENT_ID?: string
  readonly VITE_FINANCE_URL?: string
  readonly VITE_USER_NAME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
