// Run ONCE on your own computer, in the folder that holds index.html:
//     node setup-dfn.js
// Needs Node.js 18+ and internet. It downloads the DeepFilterNet3 files from npm into a "dfn" folder.
// Then upload the "dfn" folder to your site next to index.html. Visitors install nothing.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(process.cwd(), 'dfn-tmp-'));
const fetchPackage = spec => {
  const file = execSync(`npm pack ${spec} --silent`, { cwd: tmp }).toString().trim().split('\n').pop();
  const dir = path.join(tmp, spec.split('@')[0]);
  fs.mkdirSync(dir, { recursive: true });
  execSync(`tar -xzf "${path.join(tmp, file)}" -C "${dir}"`);
  return path.join(dir, 'package');
};
const copy = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  console.log('  saved', path.relative(process.cwd(), to), '(' + (fs.statSync(to).size / 1e6).toFixed(1) + ' MB)');
};

try {
  console.log('Downloading DeepFilterNet3 model and engine from npm…');
  const assets = fetchPackage('deepfilternet3-assets@1.0.4');
  copy(path.join(assets, 'pkg', 'df_bg.wasm'), 'dfn/pkg/df_bg.wasm');
  copy(path.join(assets, 'models', 'DeepFilterNet3_onnx.tar.gz'), 'dfn/models/DeepFilterNet3_onnx.tar.gz');

  // Best effort: also host the JavaScript library itself. If this step fails, Orbit just loads it from jsDelivr instead.
  try {
    const lib = fetchPackage('deepfilternet3-noise-filter@1.1.2');
    const meta = JSON.parse(fs.readFileSync(path.join(lib, 'package.json'), 'utf8'));
    const pick = v => typeof v === 'string' ? v : v && (pick(v.import) || pick(v.default) || pick(v.module));
    const entry = meta.module || pick(meta.exports?.['.']) || meta.main;
    copy(path.join(lib, entry), 'dfn/lib.js');
  } catch (e) { console.log('  (library copy skipped: ' + e.message.split('\n')[0] + ')'); }

  console.log('\nDone. Upload the "dfn" folder next to index.html. Orbit finds it by itself.');
} catch (e) {
  console.error('\nFailed:', e.message);
  process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
