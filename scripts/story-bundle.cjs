const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');

const [mode, ...extra] = process.argv.slice(2);
if (!['build', 'check'].includes(mode) || extra.length) {
  console.error('Usage: node scripts/story-bundle.cjs build|check');
  process.exit(1);
}

const outfile = 'game/generated/story-player.js';
const { outputFiles } = buildSync({
  absWorkingDir: path.resolve(__dirname, '..'),
  entryPoints: ['src/story/player.jsx'],
  bundle: true,
  minify: true,
  legalComments: 'eof',
  outfile,
  write: mode === 'build',
});

if (mode === 'build') {
  console.log(`已生成 ${outfile}`);
} else {
  const [output] = outputFiles;
  if (existsSync(output.path) && readFileSync(output.path).equals(output.contents)) {
    console.log(`${outfile} 与当前源码构建结果一致。`);
  } else {
    console.error(`${outfile} 缺失或与当前源码构建结果不同。请运行 npm run build:story。`);
    process.exitCode = 1;
  }
}
