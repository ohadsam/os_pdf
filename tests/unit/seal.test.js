import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeal, checkSeal, sha256, fingerprint } from '../../web/js/seal.js';
const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
test('a seal verifies for the same bytes and fails for any change', async () => {
  const pdf = new TextEncoder().encode('%PDF-1.7 hello'), seal = await createSeal(pdf, 'a.pdf', kp, new Date('2026-01-01T00:00:00Z'));
  assert.equal(seal.sha256, await sha256(pdf)); assert.match(seal.fingerprint, /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/); const ok = await checkSeal(pdf, seal); assert.ok(ok.ok && ok.sameFile && ok.validSignature); assert.equal(ok.fingerprint, seal.fingerprint);
  const edited = pdf.slice(); edited[10] ^= 1; const bad = await checkSeal(edited, seal); assert.equal(bad.ok, false); assert.equal(bad.sameFile, false); assert.equal(bad.validSignature, true, 'the seal itself is still genuine');
  const forged = { ...seal, sha256: await sha256(edited), size: edited.length }; const f = await checkSeal(edited, forged); assert.equal(f.ok, false); assert.equal(f.validSignature, false, 'changing the hash breaks the signature');
  const other = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']); const sw = { ...seal, publicKey: (await createSeal(pdf, 'a', other)).publicKey }; assert.equal((await checkSeal(pdf, sw)).ok, false);
});
test('garbage seals never throw', async () => { for (const s of [null, {}, { app: 'pdfos', kind: 'seal', v: 1, signature: 'x', sha256: 'y', publicKey: {} }, 'text']) assert.equal((await checkSeal(new Uint8Array(3), s)).ok, false); assert.equal(typeof (await fingerprint({ x: 'a', y: 'b' })), 'string'); });
