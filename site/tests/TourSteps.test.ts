import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getTourSteps } from '../src/config/tourSteps.config.ts';

test('download panel tour step is localized in both languages', () => {
  const english = getTourSteps('eodms', 'en').find(step => step.id === 'downloads-panel');
  const french = getTourSteps('eodms', 'fr').find(step => step.id === 'downloads-panel');
  assert.equal(english?.title, 'Downloads, Preferences & Profile');
  assert.equal(french?.title, 'Téléchargements, préférences et profil');
  assert.match(english.description, /view downloads/);
  assert.match(french.description, /aux téléchargements/);
});

test('French tour steps keep stable references and preserve the EODMS search action data', () => {
  const steps = getTourSteps('eodms', 'fr');
  const searchStep = steps.find((step) => step.id === 'search-button');

  assert.strictEqual(getTourSteps('eodms', 'fr'), steps);
  assert.equal(searchStep?.title, 'Lancer votre recherche');
  assert.equal(searchStep?.collectionId, 'RCMImageProducts');
  assert.equal(searchStep?.temporalOption, '1');
});

test('French NAPL steps also keep stable references', () => {
  const steps = getTourSteps('napl', 'fr');
  assert.strictEqual(getTourSteps('napl', 'fr'), steps);
  assert.equal(steps[4].title, 'Panier - votre sélection');
});