import { mkdirSync, writeFileSync } from 'node:fs';
const raw = process.env['KARTI_APP_SIGNING_CERT_SHA256']?.trim();
if (!raw) throw new Error('أضف بصمة شهادة App signing من Play، وليس مجرد شهادة الرفع');
const fingerprints = raw.split(',').map(value => {
  const clean = value.replaceAll(':', '').trim().toUpperCase();
  if (!/^[A-F0-9]{64}$/.test(clean)) throw new Error('بصمة App signing غير صالحة');
  return clean.match(/.{2}/g).join(':');
});
mkdirSync('public/.well-known', { recursive: true });
writeFileSync('public/.well-known/assetlinks.json', JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'com.mofeed.karti', sha256_cert_fingerprints: fingerprints } }], null, 2));
console.log('تم إنشاء App Links بالشهادة المقدمة؛ انشر الموقع وتحقق من الرابط العام.');
