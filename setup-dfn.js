// Runs during your Cloudflare build (build command: node setup-dfn.js), or once on your own computer.
// Downloads the DeepFilterNet3 engine and model into a "dfn" folder that gets published with your site.
// Needs Node.js 18+ (built-in fetch). Every attempt is printed so a failure shows exactly what went wrong.
const fs = require('fs');
const path = require('path');

const NPM = 'deepfilternet3-assets';
const FILES = [
  {
    name: 'engine (df_bg.wasm)',
    dest: 'dfn/pkg/df_bg.wasm',
    check: b => b.length > 1e6 && b[0] === 0x00 && b[1] === 0x61 && b[2] === 0x73 && b[3] === 0x6d,   // "\0asm"
    urls: [
      `https://cdn.jsdelivr.net/npm/${NPM}@1.0.4/pkg/df_bg.wasm`,
      `https://unpkg.com/${NPM}@1.0.4/pkg/df_bg.wasm`,
      `https://cdn.jsdelivr.net/npm/${NPM}@latest/pkg/df_bg.wasm`,
      `https://unpkg.com/${NPM}@latest/pkg/df_bg.wasm`
    ]
  },
  {
    name: 'model (DeepFilterNet3_onnx.tar.gz)',
    dest: 'dfn/models/DeepFilterNet3_onnx.tar.gz',
    check: b => b.length > 1e6 && b[0] === 0x1f && b[1] === 0x8b,                                        // gzip
    urls: [
      `https://cdn.jsdelivr.net/npm/${NPM}@1.0.4/models/DeepFilterNet3_onnx.tar.gz`,
      `https://unpkg.com/${NPM}@1.0.4/models/DeepFilterNet3_onnx.tar.gz`,
      'https://github.com/Rikorose/DeepFilterNet/raw/main/models/DeepFilterNet3_onnx.tar.gz',
      `https://cdn.jsdelivr.net/npm/${NPM}@latest/models/DeepFilterNet3_onnx.tar.gz`
    ]
  }
];

async function download(file) {
  console.log('\n' + file.name);
  for (const url of file.urls) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) { console.log('  x ' + res.status + '  ' + url); continue; }
      const bytes = Buffer.from(await res.arrayBuffer());
      if (!file.check(bytes)) { console.log('  x not the right kind of file (' + bytes.length + ' bytes)  ' + url); continue; }
      fs.mkdirSync(path.dirname(file.dest), { recursive: true });
      fs.writeFileSync(file.dest, bytes);
      console.log('  ok saved ' + file.dest + ' (' + (bytes.length / 1e6).toFixed(1) + ' MB) from ' + new URL(url).host);
      return true;
    } catch (e) {
      console.log('  x ' + (e.cause?.code || e.message) + '  ' + url);
    }
  }
  return false;
}

(async () => {
  console.log('Node ' + process.version + ' downloading DeepFilterNet3 files…');
  const results = [];
  for (const f of FILES) results.push(await download(f));
  if (results.every(Boolean)) {
    // Collect everything the site needs in one folder, "site/", which wrangler.jsonc tells Cloudflare to publish.
    fs.mkdirSync('site/dfn/pkg', { recursive: true });
    fs.mkdirSync('site/dfn/models', { recursive: true });
    fs.copyFileSync('dfn/pkg/df_bg.wasm', 'site/dfn/pkg/df_bg.wasm');
    fs.copyFileSync('dfn/models/DeepFilterNet3_onnx.tar.gz', 'site/dfn/models/DeepFilterNet3_onnx.tar.gz');
    if (!fs.existsSync('index.html')) { console.error('\nFAILED: index.html is not in the repo root, so there is no page to publish.'); process.exit(1); }
    fs.copyFileSync('index.html', 'site/index.html');
    console.log('\nDone. Everything to publish is in the site/ folder (index.html + dfn/).');
  }
  else { console.error('\nFAILED: not every file could be downloaded. See the lines above.'); process.exit(1); }
})();
