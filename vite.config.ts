import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({command}) => {
  return {
    base: command === 'build' ? './' : '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'strip-github-pages-raw-redirect',
        apply: 'build',
        transformIndexHtml(html: string): string {
          return html.replace(
            /\s*<!-- GH_PAGES_RAW_START -->[\s\S]*?<!-- GH_PAGES_RAW_END -->\s*/g,
            '\n',
          );
        },
      },
      // Copies src/assets into dist/ so paths like "./src/assets/images/..."
      // still resolve in production builds, copies neutral /m/ cover art for
      // static hosting, and mirrors dist/ into docs/ for GitHub Pages branch deploys.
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
          if (fs.existsSync(distDir)) {
            const neutralArtCopies: Array<[string, string]> = [
              ['public/games/dirtillion/assets/og.jpg', 'm/dt1/assets/og.jpg'],
              ['public/games/shiesty/shiesty-key-art.jpg', 'm/s1/shiesty-key-art.jpg'],
            ];
            for (const [srcRel, dstRel] of neutralArtCopies) {
              const srcPath = path.resolve(__dirname, srcRel);
              const dstPath = path.resolve(distDir, dstRel);
              if (fs.existsSync(srcPath)) {
                fs.mkdirSync(path.dirname(dstPath), {recursive: true});
                fs.copyFileSync(srcPath, dstPath);
              }
            }
            fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
            const docsDir = path.resolve(__dirname, 'docs');
            fs.rmSync(docsDir, {recursive: true, force: true});
            fs.cpSync(distDir, docsDir, {recursive: true, force: true});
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
