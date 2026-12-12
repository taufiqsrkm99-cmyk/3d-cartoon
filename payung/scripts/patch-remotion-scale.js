// Remotion 4.0.549: --scale 1.3333 on 1080x1920 yields 2559.936 height and
// stitchFramesToVideo rejects non-integer dimensions. Round scaled dims.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'node_modules', '@remotion', 'renderer', 'dist', 'render-media.js');
if (!fs.existsSync(file)) { console.log('patch-remotion-scale: renderer not found, skipping'); process.exit(0); }
let src = fs.readFileSync(file, 'utf8');
const before = src;
src = src.replace('const actualWidth = widthEvenDimensions * scale;', 'const actualWidth = Math.round(widthEvenDimensions * scale);');
src = src.replace('const actualHeight = heightEvenDimensions * scale;', 'const actualHeight = Math.round(heightEvenDimensions * scale);');
if (src !== before) { fs.writeFileSync(file, src); console.log('patch-remotion-scale: applied'); }
else console.log('patch-remotion-scale: already applied or pattern changed');
