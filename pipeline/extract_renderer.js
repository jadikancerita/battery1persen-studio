const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const refPath = path.resolve(process.argv[2] || 'reference/battery1persen_Master_Base_Studio_v6.html');
const outPath = path.resolve(process.argv[3] || 'master-base/renderer.js');

if (!fs.existsSync(refPath)) {
  throw new Error(`File referensi tidak ditemukan: ${refPath}`);
}

const refHtml = fs.readFileSync(refPath, 'utf8');
const startMarker = '<script>\n';
const endMarker = '\n</script>';
const sIdx = refHtml.indexOf(startMarker);
const eIdx = refHtml.lastIndexOf(endMarker);

if (sIdx === -1 || eIdx === -1 || eIdx <= sIdx) {
  throw new Error('Blok <script>...</script> tidak ditemukan pada HTML referensi.');
}

const rawScript = refHtml.slice(sIdx + startMarker.length, eIdx);
const origBuf = Buffer.from(rawScript, 'utf8');

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, origBuf);

const writtenBuf = fs.readFileSync(outPath);
const shaOrig = crypto.createHash('sha256').update(origBuf).digest('hex');
const shaOut = crypto.createHash('sha256').update(writtenBuf).digest('hex');

console.log(`SHA-256 blok <script> asli : ${shaOrig}`);
console.log(`SHA-256 ${outPath} : ${shaOut}`);

if (shaOrig !== shaOut || !origBuf.equals(writtenBuf)) {
  throw new Error('FATAL: Checksum SHA-256 tidak identik byte-per-byte!');
}
console.log('PASS: renderer.js 100% identik byte-per-byte dengan referensi.');
