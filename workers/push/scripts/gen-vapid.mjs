/* Generates a VAPID key pair. Usage: npm run gen-vapid */
import { webcrypto as crypto } from 'node:crypto';
const b64u = (b) => Buffer.from(b).toString('base64url');
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const pub = new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey));
const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
const key = b64u(crypto.getRandomValues(new Uint8Array(24)));
console.log('VAPID_PUBLIC  =', b64u(pub));
console.log('VAPID_PRIVATE =', jwk.d);
console.log('PUSH_KEY      =', key, '   (a password you will type into the app)');
console.log('\nSave them as Worker secrets:\n  npx wrangler secret put VAPID_PUBLIC\n  npx wrangler secret put VAPID_PRIVATE\n  npx wrangler secret put PUSH_KEY');
