import test from 'node:test';
import assert from 'node:assert/strict';
import { connectionForProperty, createSettingsStore, eligibleTagHost, formatWorkspaceDate, generalDefaults, validateAnalytics, validateGeneral, validateTagManager } from '../lib/settings/model.ts';

test('tracking settings accept a container ID and reject scripts or an enabled empty container', () => {
  assert.deepEqual(validateTagManager({ containerId: ' gtm-t6jh7klt ', enabled: true }), { containerId: 'GTM-T6JH7KLT', enabled: true });
  assert.deepEqual(validateTagManager({ containerId: '', enabled: false }), { containerId: '', enabled: false });
  assert.throws(() => validateTagManager({ containerId: '', enabled: true }), /GTM container ID/);
  assert.throws(() => validateTagManager({ containerId: 'GTM-12345;alert(1)', enabled: true }), /GTM container ID/);
  assert.throws(() => validateTagManager({ containerId: 'GTM-12345', enabled: true, snippet: '<script>' }), /Unexpected settings fields/);
});

test('public tags are limited to the configured HTTPS hostname', () => {
  assert.equal(eligibleTagHost('https://flipbook.scribedigest.com', 'flipbook.scribedigest.com:443'), true);
  assert.equal(eligibleTagHost('https://flipbook.scribedigest.com', 'flipbook.scribedigest.com.example.com'), false);
  assert.equal(eligibleTagHost('https://flipbook.scribedigest.com', 'flipbook.scribedigest.com, arbitrary.example'), false);
  assert.equal(eligibleTagHost('http://flipbook.scribedigest.com', 'flipbook.scribedigest.com'), false);
  assert.equal(eligibleTagHost('https://localhost', 'localhost:3001'), false);
});

test('GA4 accepts numeric IDs while credential data stays outside settings', () => {
  const settings = { propertyId: '123456789', flipbookStreamId: '00001234' };
  assert.deepEqual(validateAnalytics(settings), settings);
  assert.throws(() => validateAnalytics({ ...settings, propertyId: 'G-ANALYTICS' }), /numeric GA4 property ID/);
  assert.throws(() => validateAnalytics({ ...settings, mainStreamId: '99999999' }), /Unexpected settings fields/);
  assert.throws(() => validateAnalytics({ ...settings, privateKey: 'secret' }), /Unexpected settings fields/);
});

test('workspace preferences validate and respect date-only values and named time zones', () => {
  const saved = validateGeneral({ ...generalDefaults, dateFormat: 'YYYY-MM-DD' });
  assert.equal(formatWorkspaceDate('2026-01-02', saved), '2026-01-02');
  assert.equal(formatWorkspaceDate('2026-01-01T17:00:00Z', saved), '2026-01-02');
  assert.throws(() => validateGeneral({ ...saved, website: 'all' }), /Unexpected settings fields/);
  assert.throws(() => validateGeneral({ ...saved, timezone: 'Asia/Unknown' }), /IANA time zone/);
});

test('legacy successful GA4 checks carry over to the flipbook property', () => {
  const connection = { target: '12345678/87654321', status: 'connected', checkedAt: '2026-12-01T00:00:00Z' };
  assert.deepEqual(connectionForProperty('87654321', connection), { ...connection, target: '87654321' });
  assert.equal(connectionForProperty('12345678', connection), undefined);
  assert.equal(connectionForProperty('87654321', { ...connection, status: 'failed' }), undefined);
});

test('concurrent settings updates preserve changes to separate sections', async () => {
  let stored = { appearance: 'light', tracking: false };
  let writes = 0;
  const update = createSettingsStore(async () => ({ ...stored }), async value => {
    await Promise.resolve();
    stored = value;
    writes++;
  });
  await Promise.all([
    update(current => ({ ...current, appearance: 'dark' })),
    update(current => ({ ...current, tracking: true })),
  ]);
  assert.deepEqual(stored, { appearance: 'dark', tracking: true });
  assert.equal(writes, 2);
});
