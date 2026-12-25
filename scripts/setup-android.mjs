import fs from 'node:fs';
import path from 'node:path';

/**
 * Configures generated Capacitor Android project with Stiltwood's
 * icons, immersive background color, and hardware-accelerated manifest flags.
 */
const root = process.cwd();
const androidRes = path.join(root, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const sourceIcon = path.join(root, 'public', 'icons', 'pwa-512x512.png');

if (!fs.existsSync(androidRes)) {
  console.log('android/ folder not found. Run `npx cap add android` first.');
  process.exit(0);
}

const maskableIcon = path.join(root, 'public', 'icons', 'pwa-maskable-512x512.png');

// Copy Stiltwood icon into standard Android mipmap slots if present
if (fs.existsSync(sourceIcon)) {
  const mipmapDirs = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
  for (const dir of mipmapDirs) {
    const targetDir = path.join(androidRes, dir);
    if (fs.existsSync(targetDir)) {
      fs.copyFileSync(sourceIcon, path.join(targetDir, 'ic_launcher.png'));
      fs.copyFileSync(sourceIcon, path.join(targetDir, 'ic_launcher_round.png'));
      if (fs.existsSync(maskableIcon)) {
        fs.copyFileSync(maskableIcon, path.join(targetDir, 'ic_launcher_foreground.png'));
      }
    }
  }
  // Tint Android adaptive icon background to match pine green #1E352F
  const bgPath = path.join(androidRes, 'values', 'ic_launcher_background.xml');
  if (fs.existsSync(bgPath)) {
    const xml = fs.readFileSync(bgPath, 'utf8').replace(/#[0-9a-fA-F]{6}/, '#1E352F');
    fs.writeFileSync(bgPath, xml, 'utf8');
  }
  console.log('Copied Stiltwood app icon into Android mipmap resources.');
}

// Ensure hardware acceleration & fullscreen theme friendly flags in AndroidManifest.xml
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android:hardwareAccelerated')) {
    manifest = manifest.replace('<application', '<application android:hardwareAccelerated="true"');
  }
  // Prefer user-selected orientation so both portrait and landscape phones feel crisp
  if (!manifest.includes('android:screenOrientation')) {
    manifest = manifest.replace(
      'android:name=".MainActivity"',
      'android:name=".MainActivity" android:screenOrientation="fullUser"'
    );
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Updated AndroidManifest.xml for hardware acceleration and flexible orientation.');
}
