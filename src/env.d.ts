/// <reference path="../.astro/types.d.ts" />

/** package.json `version`, injected at build time (astro.config.mjs, vitest.config.ts). */
declare const __APP_VERSION__: string;
/** Short hash of the built commit; empty when built outside a git checkout. */
declare const __APP_COMMIT__: string;
