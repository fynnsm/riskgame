/**
 * Vite-only glue: bundles the project file and its phase files at build time (F-901, F-902).
 * Kept apart from project-load.ts so the rest of src/content runs in plain Node.
 */
const modules = import.meta.glob('../../content/projekt/*.json', {
  eager: true,
  import: 'default',
});

export function bundledProjectFiles(): Record<string, unknown> {
  const files: Record<string, unknown> = {};
  for (const [path, content] of Object.entries(modules)) {
    files[path.split('/').pop() ?? path] = content;
  }
  return files;
}
