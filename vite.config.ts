import path from 'path';
import { defineConfig } from 'vite';


export default defineConfig(() => {
  const rollupInput: Record<string, string> = {
    main: path.resolve(__dirname, 'index.html'),
  };

  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      }
    },
    build: {
      rollupOptions: {
        input: rollupInput,
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('node_modules\\firebase\\')) return 'firebase';
            if (id.includes('/@capacitor/') || id.includes('node_modules\\@capacitor\\')) return 'capacitor';
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router')) return 'react';
            return undefined;
          }
        }
      }
    }
  };
});
