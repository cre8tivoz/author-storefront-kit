/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SITE_THEME?: string;
  readonly PUBLIC_SHOW_THEME_SWITCHER?: string;
  readonly SITE_URL?: string;
  readonly SITE_NAME?: string;
  readonly STRIPE_SECRET_KEY?: string;
  readonly STRIPE_WEBHOOK_SECRET?: string;
  readonly POSTGRES_URL?: string;
  readonly POSTGRES_PRISMA_URL?: string;
  readonly POSTGRES_URL_NON_POOLING?: string;
  readonly BLOB_READ_WRITE_TOKEN?: string;
  readonly BLOB_ACCESS?: string;
  readonly DOWNLOAD_TOKEN_TTL_HOURS?: string;
  readonly DOWNLOAD_MAX_ATTEMPTS?: string;
  readonly RESEND_API_KEY?: string;
  readonly ORDER_FROM_EMAIL?: string;
  readonly ADMIN_NOTIFICATION_EMAIL?: string;
  readonly ADMIN_EMAILS?: string;
  readonly CLIENT_KEY_HASH_SECRET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
