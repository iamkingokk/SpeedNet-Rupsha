import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

function cleanBuildEnv(val: string | undefined): string {
  if (!val) return '';
  const stripped = val.trim().replace(/^["']|["']$/g, '').trim();
  return stripped
    .replace(/^[A-Z0-9_]+=\s*(https?:\/\/)/i, '$1')
    .replace(/^["']|["']$/g, '')
    .trim();
}

export default defineConfig(({command, mode}) => {
  const fileEnv = loadEnv(mode, process.cwd(), '');
  const pickEnv = (...keys: string[]): string => {
    for (const k of keys) {
      const fromProcess = cleanBuildEnv(process.env[k]);
      if (fromProcess) return fromProcess;
      const fromFile = cleanBuildEnv(fileEnv[k]);
      if (fromFile) return fromFile;
    }
    return '';
  };

  const appsScriptUrl = pickEnv(
    'VITE_APPS_SCRIPT_URL',
    'APPS_SCRIPT_URL',
    'VITE_GOOGLE_APPS_SCRIPT_URL',
    'GOOGLE_APPS_SCRIPT_URL',
    'VITE_APPS_SCRIPT_WEB_APP_URL',
    'APPS_SCRIPT_WEB_APP_URL',
    'VITE_APPS_SCRIPT_API',
    'APPS_SCRIPT_API',
    'VITE_APPS_SCRIPT_API_URL',
    'APPS_SCRIPT_API_URL',
    'VITE_GOOGLE_SCRIPT_URL',
    'GOOGLE_SCRIPT_URL',
    'VITE_SCRIPT_URL',
    'SCRIPT_URL',
  );
  const appsScriptSecret = pickEnv(
    'VITE_APPS_SCRIPT_SECRET',
    'APPS_SCRIPT_SECRET',
  );

  if (command === 'build') {
    console.info(
      appsScriptUrl
        ? '[SpeedNet Build] Google Apps Script URL detected from environment and bundled for all devices.'
        : '[SpeedNet Build] No Google Apps Script URL env var set during build (VITE_APPS_SCRIPT_URL / APPS_SCRIPT_URL).',
    );
  }

  return {
    define: {
      __VERCEL_APPS_SCRIPT_URL__: JSON.stringify(appsScriptUrl),
      __VERCEL_APPS_SCRIPT_SECRET__: JSON.stringify(appsScriptSecret),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
