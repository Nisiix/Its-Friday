export interface Env {
  DB: D1Database; ASSETS: Fetcher;
  APP_ENV: string; APP_ORIGIN: string; GOOGLE_CLIENT_ID: string;
  PREVIEW_SIGNING_KEY?: string; GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  SHEETS_SYNC_ENABLED: string;
  WORKSPACE_DESTINATIONS?: string;
  PRIVACY_CONTROLLER?: string; PRIVACY_CONTACT?: string;
  PRIVACY_POLICY?: string;
}
