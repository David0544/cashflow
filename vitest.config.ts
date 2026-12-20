import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.test.ts'],
    environment: 'node',
    // The on-disk cache of transformed modules twice went stale here and made every test
    // file fail at `describe` ("reading 'config'") until node_modules/.vitest-cache was
    // deleted. The suite is small, so the cold-start speedup is not worth it.
    fsModuleCache: false
  }
});
