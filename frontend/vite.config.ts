import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    // The report renderer is loaded on the first download. Pre-bundle its
    // react-dom/server, or the dev server finds it then and reloads the page,
    // losing the results on screen.
    optimizeDeps: {
        include: ['react-dom/server'],
    },
    server: {
        host: true,
        port: 5173,
    },
    preview: {
        host: true,
        port: 4173,
    },
    test: {
        environment: 'jsdom',
        setupFiles: './src/test/setup.ts',
        globals: true,
        css: true,
        // Full-page UI tests take a few seconds each on a loaded machine.
        testTimeout: 20_000,
    },
});
