import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let cacheDir;
let ContactInfo;
let AppContext;
let translations;

before(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), 'eodms-contact-test-'));
  server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    cacheDir, configFile: false, server: { middlewareMode: true }, appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  ({ default: ContactInfo } = await server.ssrLoadModule('/src/components/NaplContactInfo.tsx'));
  ({ AppContext } = await server.ssrLoadModule('/src/AppContext.tsx'));
  ({ translations } = await server.ssrLoadModule('/src/i18n.ts'));
});

after(async () => {
  await server?.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

test('shows localized information and price links alongside the contact details', () => {
  const expected = {
    en: ['Learn more', 'https://natural-resources.canada.ca/maps-tools-publications/satellite-elevation-air-photos/air-photos-library/national-air-photo-library', 'Price list'],
    fr: ['En savoir plus', 'https://ressources-naturelles.canada.ca/carte-outils-publications/imagerie-satellitaire-donnees-elevation-photos-aeriennes/photographies-aeriennes/phototheque-nationale-lair', 'Liste de prix'],
  };
  for (const language of ['en', 'fr']) {
    const markup = renderToStaticMarkup(createElement(AppContext.Provider,
      { value: { language, t: key => translations[language][key] } }, createElement(ContactInfo)));
    const [learn, url, price] = expected[language];
    assert.ok(markup.includes(`href="${url}"`));
    assert.ok(markup.includes(`>${learn}</a>`));
    assert.ok(markup.includes('href="https://www.eodms-sgdot.nrcan-rncan.gc.ca/napl_price_list_bilingue_2025.pdf"'));
    assert.ok(markup.includes(`>${price}</a>`));
    assert.ok(markup.includes('href="tel:+16139954560"'));
    assert.ok(markup.includes('href="mailto:napl-pna@nrcan-rncan.gc.ca"'));
    assert.match(markup, new RegExp(`>1-800-230-6275</a><br\\s*/>${translations[language].naplContactOr} .*?href="mailto:napl-pna@nrcan-rncan.gc.ca"`));
    assert.ok(!markup.includes('Contact NAPL') && !markup.includes('Communiquer avec la PHNA'));
  }
});
