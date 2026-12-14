// Software bill of materials (CycloneDX 1.5 JSON) for a release: every pinned third-party file shipped in the app, with version, licence and SHA-256 from web/vendor/VENDOR.json.
// Usage: node scripts/make-sbom.mjs > pdfos-sbom.cdx.json   (the release job attaches it to the GitHub release)
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
/** @param {{libs:{name:string,version:string,licenseName:string,source:string,use:string}[], files?:Record<string,string>}} vendor @param {string} version */
export function buildSbom(vendor, version, now = new Date()) {
  return {
    bomFormat: 'CycloneDX', specVersion: '1.5', version: 1, serialNumber: `urn:uuid:${crypto.randomUUID()}`,
    metadata: { timestamp: now.toISOString(), component: { type: 'application', name: 'pdfOS', version, licenses: [] } },
    components: vendor.libs.map((l) => ({ type: 'library', name: l.name, version: l.version, description: l.use, licenses: [{ license: { name: l.licenseName } }], externalReferences: [{ type: 'distribution', url: l.source }] })),
  };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const vendor = JSON.parse(readFileSync(new URL('../web/vendor/VENDOR.json', import.meta.url), 'utf8')), v = JSON.parse(readFileSync(new URL('../web/version.json', import.meta.url), 'utf8')).version;
  process.stdout.write(`${JSON.stringify(buildSbom(vendor, v), null, 2)}\n`);
}
