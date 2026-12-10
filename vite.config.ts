import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('preload-helper') || id.includes('commonjsHelpers')) {
            return 'react-vendor';
          }
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/node_modules/three/') ||
            id.includes('\\node_modules\\three\\')
          ) {
            return 'three-vendor';
          }
          if (
            id.includes('@react-three') ||
            id.includes('three-stdlib')
          ) {
            return 'r3f-vendor';
          }
          if (
            id.includes('/node_modules/react/') ||
            id.includes('\\node_modules\\react\\') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('\\node_modules\\react-dom\\') ||
            id.includes('/node_modules/scheduler/') ||
            id.includes('\\node_modules\\scheduler\\')
          ) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
