import path from 'path';
import { defineConfig, loadEnv } from 'vite';


export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');


  const rollupInput: Record<string, string> = {
    main: path.resolve(__dirname, 'index.html'),
  };

  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [],
    define: {
      'process.env.API_KEY': JSON.stringify(env.VITE_GEMINI_API_KEY || env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.VITE_GEMINI_API_KEY || env.GEMINI_API_KEY),
      'process.env.MEMBERSHIP_VERIFY_URL': JSON.stringify(env.VITE_MEMBERSHIP_VERIFY_URL || env.MEMBERSHIP_VERIFY_URL),
      'process.env.ADMIN_EMAILS': JSON.stringify(env.VITE_ADMIN_EMAILS || env.ADMIN_EMAILS),
      'process.env.PASSWORD_RESET_CONTINUE_URL': JSON.stringify(env.VITE_PASSWORD_RESET_CONTINUE_URL || env.PASSWORD_RESET_CONTINUE_URL),
      'process.env.PASSWORD_RESET_DYNAMIC_LINK_DOMAIN': JSON.stringify(env.VITE_PASSWORD_RESET_DYNAMIC_LINK_DOMAIN || env.PASSWORD_RESET_DYNAMIC_LINK_DOMAIN)
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      }
    },
    build: {
      rollupOptions: {
        input: rollupInput
      }
    }
  };
});
