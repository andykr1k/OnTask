import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
const buildDir = resolve(projectRoot, 'build');

const iconSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0%" x2="100%" y1="0%" y2="100%">
      <stop offset="0%" stop-color="#173735"/>
      <stop offset="55%" stop-color="#1f4a46"/>
      <stop offset="100%" stop-color="#275854"/>
    </linearGradient>
    <linearGradient id="glow" x1="0%" x2="100%" y1="0%" y2="100%">
      <stop offset="0%" stop-color="#f3d29a" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#f0b45f" stop-opacity="0.72"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" rx="244" fill="#efe3ca"/>
  <circle cx="206" cy="194" r="164" fill="url(#glow)" opacity="0.38"/>
  <circle cx="830" cy="830" r="210" fill="#8fd4b0" opacity="0.18"/>
  <rect x="112" y="118" width="800" height="788" rx="208" fill="url(#bg)"/>
  <rect x="208" y="232" width="608" height="114" rx="57" fill="#fff4dd"/>
  <rect x="208" y="414" width="368" height="110" rx="55" fill="#f0b45f"/>
  <rect x="208" y="596" width="266" height="96" rx="48" fill="#dbefe4" opacity="0.3"/>
  <path d="M364 664l108 110 232-286" fill="none" stroke="#7ee0ad" stroke-linecap="round" stroke-linejoin="round" stroke-width="82"/>
</svg>
`;

const dmgBackgroundSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="820" viewBox="0 0 1240 820">
  <defs>
    <linearGradient id="paper" x1="0%" x2="100%" y1="0%" y2="100%">
      <stop offset="0%" stop-color="#fbf3df"/>
      <stop offset="100%" stop-color="#ecdfc7"/>
    </linearGradient>
    <linearGradient id="panel" x1="0%" x2="100%" y1="0%" y2="100%">
      <stop offset="0%" stop-color="#153533"/>
      <stop offset="100%" stop-color="#254d49"/>
    </linearGradient>
  </defs>
  <rect width="1240" height="820" fill="url(#paper)"/>
  <circle cx="132" cy="126" r="162" fill="#f0b45f" opacity="0.22"/>
  <circle cx="1112" cy="714" r="188" fill="#6ab68c" opacity="0.18"/>
  <rect x="78" y="78" width="500" height="664" rx="42" fill="url(#panel)"/>
  <text x="132" y="188" fill="#f7eed8" font-family="Avenir Next, Segoe UI, sans-serif" font-size="34" letter-spacing="8">ONTASK</text>
  <text x="132" y="286" fill="#ffffff" font-family="Avenir Next, Segoe UI, sans-serif" font-size="82" font-weight="700">Stay focused</text>
  <text x="132" y="370" fill="#ffffff" font-family="Avenir Next, Segoe UI, sans-serif" font-size="82" font-weight="700">without the friction.</text>
  <text x="132" y="462" fill="#dbe9df" font-family="Avenir Next, Segoe UI, sans-serif" font-size="30">
    Create a short task list, start a focus session,
  </text>
  <text x="132" y="504" fill="#dbe9df" font-family="Avenir Next, Segoe UI, sans-serif" font-size="30">
    and let OnTask nudge you back when your screen drifts.
  </text>
  <rect x="132" y="566" width="220" height="18" rx="9" fill="#fff4dd"/>
  <rect x="132" y="612" width="156" height="18" rx="9" fill="#f0b45f"/>
  <rect x="132" y="658" width="290" height="18" rx="9" fill="#7ee0ad" opacity="0.66"/>
  <text x="770" y="690" fill="#173735" font-family="Avenir Next, Segoe UI, sans-serif" font-size="42" font-weight="600">
    Drag OnTask into Applications
  </text>
</svg>
`;

const writePng = async (outputPath, svg, width, height) => {
  const image = await sharp(Buffer.from(svg))
    .resize(width, height)
    .png()
    .toBuffer();
  await writeFile(outputPath, image);
};

await mkdir(buildDir, { recursive: true });
await writePng(resolve(buildDir, 'icon.png'), iconSvg, 1024, 1024);
await writePng(resolve(buildDir, 'dmg-background.png'), dmgBackgroundSvg, 1240, 820);
