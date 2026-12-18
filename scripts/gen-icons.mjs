import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const src = "/home/user/uploads/file_0000000034bc8211949648d10fb9ed13.png";
const root = "/home/user/work/openmomo-user";

// 1) Square crop centred on the mascot (logo is 1673x940 on white).
const square = await sharp(src)
  .resize(1024, 1024, { fit: "cover", position: "centre" })
  .flatten({ background: "#ffffff" })
  .png()
  .toBuffer();

// App icon 512 (electron-builder derives ico/icns from this)
fs.mkdirSync(path.join(root, "electron/build-resources"), { recursive: true });
await sharp(square).resize(512, 512).png().toFile(path.join(root, "electron/build-resources/icon.png"));
await sharp(square).resize(256, 256).png().toFile(path.join(root, "electron/build-resources/icon-256.png"));

// Public assets: favicon + UI avatar (round-masked) + og image
fs.mkdirSync(path.join(root, "public"), { recursive: true });
await sharp(square).resize(64, 64).png().toFile(path.join(root, "public/favicon.png"));
await sharp(square).resize(180, 180).png().toFile(path.join(root, "public/apple-touch-icon.png"));
await sharp(square).resize(512, 512).png().toFile(path.join(root, "public/momo.png"));
// rounded avatar (circle) for the UI
const rounded = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><clipPath id="c"><circle cx="128" cy="128" r="128"/></clipPath><image href="data:image/png;base64,${square.toString("base64")}" width="256" height="256" clip-path="url(#c)"/></svg>`
);
await sharp(rounded).resize(256, 256).png().toFile(path.join(root, "public/momo-avatar.png"));

// Android launcher icons
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [dpi, px] of Object.entries(sizes)) {
  const dir = path.join(root, `android/app/src/main/res/mipmap-${dpi}`);
  fs.mkdirSync(dir, { recursive: true });
  await sharp(square).resize(px, px).png().toFile(path.join(dir, "ic_launcher.png"));
  await sharp(square).resize(px, px).png().toFile(path.join(dir, "ic_launcher_round.png"));
}
console.log("icons generated");
