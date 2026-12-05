import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig, loadEnv} from 'vite';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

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
  const mergedEnv: Record<string, string> = {};
  for (const [k, v] of Object.entries(fileEnv)) {
    if (typeof v === 'string') mergedEnv[k.toUpperCase()] = v;
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string') mergedEnv[k.toUpperCase()] = v;
  }

  const pickEnv = (...keys: string[]): string => {
    for (const k of keys) {
      const cleaned = cleanBuildEnv(mergedEnv[k.toUpperCase()]);
      if (cleaned) return cleaned;
    }
    return '';
  };

  let appsScriptUrl = pickEnv(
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
    'VITE_GOOGLE_SHEET_URL',
    'GOOGLE_SHEET_URL',
    'VITE_SCRIPT_URL',
    'SCRIPT_URL',
  );

  // Fallback: if the user stored their Apps Script /exec URL under any custom key name
  if (!appsScriptUrl) {
    for (const val of Object.values(mergedEnv)) {
      const cleaned = cleanBuildEnv(val);
      if (/^https:\/\/script\.google\.com\/macros\/s\/[^/\s]+\/exec/i.test(cleaned)) {
        appsScriptUrl = cleaned;
        break;
      }
    }
  }

  // Ensure invalid/malformed env strings don't override the built-in default
  if (appsScriptUrl) {
    try {
      const u = new URL(appsScriptUrl);
      if (u.protocol !== 'https:' || u.pathname.endsWith('/dev')) {
        appsScriptUrl = '';
      } else {
        appsScriptUrl = u.toString();
      }
    } catch {
      appsScriptUrl = '';
    }
  }

  const appsScriptSecret = pickEnv(
    'VITE_APPS_SCRIPT_SECRET',
    'APPS_SCRIPT_SECRET',
  );

  if (command === 'build') {
    console.info(
      appsScriptUrl
        ? '[SpeedNet Build] Google Apps Script URL detected from environment and bundled for all devices.'
        : '[SpeedNet Build] Using built-in default Google Apps Script URL for all devices.',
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
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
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
