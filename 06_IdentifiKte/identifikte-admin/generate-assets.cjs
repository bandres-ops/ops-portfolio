const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const svgPath = path.join(__dirname, 'src', 'assets', 'logo.svg');
const assetsDir = path.join(__dirname, 'assets');

if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir);
}

const svgBuffer = fs.readFileSync(svgPath);

async function generateAssets() {
  console.log('Generating icon...');
  await sharp(svgBuffer)
    .resize(1024, 1024)
    .png()
    .toFile(path.join(assetsDir, 'icon.png'));
    
  console.log('Generating icon-only...');
  await sharp(svgBuffer)
    .resize(1024, 1024)
    .png()
    .toFile(path.join(assetsDir, 'icon-only.png'));
    
  console.log('Generating icon-foreground...');
  await sharp(svgBuffer)
    .resize(1024, 1024)
    .png()
    .toFile(path.join(assetsDir, 'icon-foreground.png'));

  console.log('Generating icon-background...');
  await sharp({
    create: {
      width: 1024,
      height: 1024,
      channels: 4,
      background: { r: 27, g: 158, b: 114, alpha: 1 } // #1B9E72
    }
  })
    .png()
    .toFile(path.join(assetsDir, 'icon-background.png'));

  console.log('Generating splash...');
  await sharp(svgBuffer)
    .resize(1024, 1024, { fit: 'contain' })
    .extend({
      top: 854,
      bottom: 854,
      left: 854,
      right: 854,
      background: { r: 27, g: 158, b: 114, alpha: 1 }
    })
    .png()
    .toFile(path.join(assetsDir, 'splash.png'));

  console.log('Assets generated successfully!');
}

generateAssets().catch(console.error);
