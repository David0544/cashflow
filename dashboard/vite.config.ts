import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

/** The commit being built: Cloud Build passes COMMIT_SHA; a local build asks git. */
function commit(): string {
  if (process.env.COMMIT_SHA) {
    return process.env.COMMIT_SHA.slice(0, 7);
  }
  try {
    const sha = execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim();
    const changed = execSync('git status --porcelain', { encoding: 'utf8' }).trim() !== '';
    return changed ? `${sha}+local` : sha;
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  plugins: [react()],
  // Shown at the bottom of every page, to tell which build a browser runs (version.ts).
  define: {
    'import.meta.env.VITE_APP_COMMIT': JSON.stringify(commit()),
    'import.meta.env.VITE_APP_BUILT_AT': JSON.stringify(new Date().toISOString())
  }
});
