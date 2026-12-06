/// <reference types="vite/client" />

// Build facts, defined in vite.config.ts and read by site/version.ts.
declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string | null;
declare const __BUILD_DATE__: string;
