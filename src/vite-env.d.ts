/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USER_PRIVATE_KEY: string
  readonly VITE_RECEIVER_ADDRESS: string
  readonly VITE_RELAYER_ADDRESS: string
  readonly VITE_PAYMASTER_ADDRESS: string
  readonly VITE_DEMO_ACCOUNT_ADDRESS: string
  readonly VITE_SERVER_URL?: string
}
interface ImportMeta { readonly env: ImportMetaEnv }
