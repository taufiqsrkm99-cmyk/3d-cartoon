// Render preview stills (10 scenes, versi 1 menit) + cover + motion strips in one bundle.
// Usage: node scripts/render-stills.mjs [--scale 0.5]
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition, ensureBrowser} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const words = JSON.parse(fs.readFileSync(path.join(root, 'src/videos/hajatan/words.json'), 'utf8'));
const SCENE_WORDS = [0, 13, 22, 31, 42, 56, 70, 75, 91, 97, 108, 119, 130];
const NAMES = ['01-hook-bubar-jam-6', '02-dedi-job', '03-untungnya-ramai', '04-aturan-baru',
  '05-keringat-lomba-matahari', '06-lagu-dipotong-patung', '06b-razia-jam', '07-kampung-dipaksa-pesta',
  '07b-cuma-100-orang', '08-tidur-vs-setengah-lagu', '09-kabel-dicabut', '10-mc-terakhir', '10b-satpol-pp'];
const starts = SCENE_WORDS.map((w) => Math.round(words[w].s * 30));
const total = Math.ceil((words[words.length - 1].e + 1) * 30);
const stillFrames = starts.map((s, i) => {
  const end = i + 1 < starts.length ? starts[i + 1] : total;
  return i === 0 ? 18 : Math.round(s + (end - s) * 0.45);
});
const outDir = path.join(root, '..', 'preview-v2', 'stills');
const gerakDir = path.join(root, '..', 'preview-v2', 'gerak');
fs.mkdirSync(outDir, {recursive: true});
fs.mkdirSync(gerakDir, {recursive: true});

await ensureBrowser();
const serveUrl = await bundle({entryPoint: path.join(root, 'src/index.ts')});
const comp = await selectComposition({serveUrl, id: 'HajatanSarolangun'});
const cover = await selectComposition({serveUrl, id: 'HajatanCover'});
for (let i = 0; i < NAMES.length; i++) {
  const output = path.join(outDir, `${NAMES[i]}.png`);
  await renderStill({composition: comp, serveUrl, output, frame: stillFrames[i], scale: 0.5, imageFormat: 'png'});
  console.log(output, 'frame', stillFrames[i]);
}
await renderStill({composition: cover, serveUrl, output: path.join(root, '..', 'preview-v2', 'cover.png'), frame: 0, scale: 1, imageFormat: 'png'});
console.log('cover done');
// motion strips: freeze cut (scene8), dissolve into night (scene10), cable (scene12), hook push
const strips = {
  'gerak-hook': [0, 10, 20, 34, 52, 80],
  'gerak-patung': [starts[5] - 12, starts[5] - 4, starts[5], starts[5] + 8, starts[5] + 24],
  'gerak-dissolve-malam': [starts[7] - 2, starts[7] + 2, starts[7] + 5, starts[7] + 8, starts[7] + 20],
  'gerak-joget': [starts[2] + 24, starts[2] + 36, starts[2] + 48, starts[2] + 60, starts[5] + 30],
  'gerak-kabel': [starts[10] + 10, starts[10] + 60, starts[10] + 130, starts[11] + 160],
  'gerak-sambungan': [starts[6] - 2, starts[6] + 2, starts[9] - 2, starts[9] + 2, starts[12] - 2, starts[12] + 2],
};
for (const [name, frames] of Object.entries(strips)) {
  for (let i = 0; i < frames.length; i++) {
    await renderStill({composition: comp, serveUrl, output: path.join(gerakDir, `${name}-${i}.png`),
      frame: Math.max(0, Math.min(total - 1, frames[i])), scale: 0.35, imageFormat: 'png'});
  }
  console.log(name, frames.join(','));
}
console.log('starts', starts.join(','), 'total', total);
