import { bundledLevelFiles } from './content/bundle.ts';
import { loadLevels } from './content/load.ts';
import { CONTENT_RULES } from './core/balance.ts';
import { errorData } from './logging/logger.ts';
import type { ProjectBootOptions } from './project-main.ts';
import { browserLocalStorage, createLocalStorageStore } from './storage/local-storage-store.ts';
import { createApp } from './ui/app.ts';

/**
 * Starts the earlier game of five levels, kept under `?klassik=1` (P-01). Loaded on demand,
 * so the project in five phases does not carry its code and its sixty situations.
 */
export function bootClassic(options: ProjectBootOptions): void {
  const { root, logger, showDrafts, rendererName, createView, startupNotices, sound } = options;
  const settingsStore = options.settings;
  logger.info('app.classic');
  const content = loadLevels(bundledLevelFiles(), CONTENT_RULES, showDrafts);
  logger.info('content.loaded', {
    levels: content.levels.length,
    errors: content.errors.length,
    warnings: content.warnings.length,
    showDrafts,
  });
  content.errors.forEach((message) => logger.error('content.invalid', { message }));
  content.warnings.forEach((message) => logger.warn('content.warning', { message }));

  let fixedSeed = options.seed;
  const app = createApp({
    root,
    levels: content.levels,
    contentErrors: content.errors,
    store: createLocalStorageStore(browserLocalStorage, logger),
    logger,
    build: { version: __APP_VERSION__, commit: __APP_COMMIT__ },
    rendererName,
    createView,
    startupNotices,
    sound,
    settings: settingsStore,
    debug: options.debug,
    showDraftLabels: options.showDraftLabels,
    env: {
      now: () => performance.now(),
      timestamp: () => new Date().toISOString(),
      userAgent: navigator.userAgent,
      viewport: () => ({ width: window.innerWidth, height: window.innerHeight }),
      copyText: (text) => navigator.clipboard.writeText(text),
      downloadPng: (fileName, dataUrl) => {
        // From data URL to a file in memory: no request leaves the page, nothing is uploaded.
        const bytes = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
        const buffer = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([buffer], { type: 'image/png' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      },
      reload: () => window.location.reload(),
      reducedMotion: options.reducedMotion,
      nextSeed: () => {
        // `?seed=` pins the first run only, so a repeat still draws anew.
        if (fixedSeed !== undefined) {
          const seed = fixedSeed;
          fixedSeed = undefined;
          return seed;
        }
        return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
      },
    },
  });

  window.addEventListener('error', (event) => {
    logger.error('window.error', {
      message: event.message,
      line: event.lineno,
      column: event.colno,
    });
    app.showFatal(event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    logger.error('window.unhandledrejection', errorData(event.reason));
    app.showFatal(event.reason);
  });

  app.start();
}
