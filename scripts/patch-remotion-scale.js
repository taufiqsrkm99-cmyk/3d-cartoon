// Remotion 4.0.x: --scale 1.3333 on 1080x1920 yields height 2559.936,
// and stitchFramesToVideo rejects non-integer dimensions.
// Round the scaled dimensions so 2K renders come out 1440x2560.
const fs = require("fs");
const path = require("path");

const target = path.join(
  __dirname,
  "..",
  "node_modules",
  "@remotion",
  "renderer",
  "dist",
  "render-media.js"
);

if (!fs.existsSync(target)) {
  console.log("[patch-remotion-scale] renderer not found, skipping");
  process.exit(0);
}

let src = fs.readFileSync(target, "utf8");
const replacements = [
  [
    "const actualWidth = widthEvenDimensions * scale;",
    "const actualWidth = Math.round(widthEvenDimensions * scale);",
  ],
  [
    "const actualHeight = heightEvenDimensions * scale;",
    "const actualHeight = Math.round(heightEvenDimensions * scale);",
  ],
];

let changed = false;
for (const [from, to] of replacements) {
  if (src.includes(to)) {
    console.log("[patch-remotion-scale] already applied:", to);
  } else if (src.includes(from)) {
    src = src.replace(from, to);
    changed = true;
    console.log("[patch-remotion-scale] applied:", to);
  } else {
    console.log("[patch-remotion-scale] pattern not found, skipping:", from);
  }
}

if (changed) {
  fs.writeFileSync(target, src);
}
