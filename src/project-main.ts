import './ui/project/project.css';
import { bundledProjectFiles } from './content/project-bundle.ts';
import { loadProject } from './content/project-load.ts';
import { CONTENT_RULES } from './core/balance.ts';
import { PHASE_GAMES } from './core/phases/index.ts';
import type { Logger } from './logging/logger.ts';
import { errorData } from './logging/logger.ts';
import { browserLocalStorage, createLocalStorageStore } from './storage/local-storage-store.ts';
import { PHASE_VIEWS } from './ui/phases/index.ts';
import { createProjectApp } from './ui/project/app.ts';

export interface ProjectBootOptions {
  root: HTMLElement;
  logger: Logger;
  showDrafts: boolean;
  showDraftLabels: boolean;
  /** `?seed=`, already checked; pins the first project only. */
  seed: number | undefined;
}

/**
 * Starts the project in five phases (P-01). Kept apart from main.ts so the game of five
 * levels starts exactly as before while the project is being built.
 */
export function bootProject(options: ProjectBootOptions): void {
  const { root, logger, showDrafts } = options;
  const project = loadProject(bundledProjectFiles(), CONTENT_RULES, showDrafts);
  logger.info('content.project.loaded', {
    available: project.available,
    errors: project.errors.length,
    warnings: project.warnings.length,
    showDrafts,
  });
  project.errors.forEach((message) => logger.error('content.invalid', { message }));
  project.warnings.forEach((message) => logger.warn('content.warning', { message }));
  logger.info('render.mode', { renderer: 'none' });

  let fixedSeed = options.seed;
  const app = createProjectApp({
    root,
    content: project.content,
    available: project.available,
    contentErrors: project.errors,
    games: PHASE_GAMES,
    views: PHASE_VIEWS,
    store: createLocalStorageStore(browserLocalStorage, logger),
    logger,
    build: { version: __APP_VERSION__, commit: __APP_COMMIT__ },
    showDraftLabels: options.showDraftLabels,
    env: {
      now: () => performance.now(),
      timestamp: () => new Date().toISOString(),
      userAgent: navigator.userAgent,
      viewport: () => ({ width: window.innerWidth, height: window.innerHeight }),
      copyText: (text) => navigator.clipboard.writeText(text),
      reload: () => window.location.reload(),
      nextSeed: () => {
        // `?seed=` pins the first project only, so a new one still draws anew.
        if (fixedSeed !== undefined) {
          const seed = fixedSeed;
          fixedSeed = undefined;
          return seed;
        }
        return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
      },
    },
  });

  // L-08: any error that nothing else caught ends on the error page, never on a white one.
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
