const esbuild = require('esbuild');

const production = process.argv.includes('--production');

esbuild.build({
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.js',
  external: ['vscode'],  // CRITICAL: don't bundle vscode
  format: 'cjs',
  platform: 'node',
  sourcemap: !production,
  minify: production,
}).then(() => {
  console.log('Build complete');
}).catch(() => process.exit(1));
