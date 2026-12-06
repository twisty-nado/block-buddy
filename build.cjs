const { build } = require('esbuild');
build({ entryPoints: ['src/pet.js'], bundle: true, outfile: 'ui/pet.js', format: 'iife', sourcemap: false }).catch(() => process.exit(1));
