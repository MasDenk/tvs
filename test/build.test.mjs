import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeChannels } from '../scripts/build.mjs';

test('mergeChannels joins streams/logo/languages and drops nsfw/closed/blocked', () => {
  const rows = mergeChannels({
    channels: [
      { id: 'RCTI.id', name: 'RCTI', country: 'ID', categories: ['general'], is_nsfw: false },
      { id: 'Bad.xx', name: 'Bad', country: 'XX', categories: ['xxx'], is_nsfw: true },
      { id: 'Closed.id', name: 'Closed', country: 'ID', categories: [], closed: '2020-01-01' },
      { id: 'Blocked.id', name: 'Blocked', country: 'ID', categories: [] },
      { id: 'NoStream.id', name: 'NoStream', country: 'ID', categories: ['news'] },
    ],
    feeds: [{ channel: 'RCTI.id', languages: ['ind'] }],
    logos: [{ channel: 'RCTI.id', url: 'https://example.com/rcti.png' }],
    streams: [{ channel: 'RCTI.id', url: 'https://example.com/rcti.m3u8', quality: '720p' }],
    guides: [{ channel: 'RCTI.id', site: 'example.com', site_id: 'rcti', site_name: 'RCTI', lang: 'id' }],
    blocklist: [{ channel: 'Blocked.id' }],
  });
  assert.deepEqual(rows.map((r) => r.id), ['NoStream.id', 'RCTI.id']);
  const rcti = rows.find((r) => r.id === 'RCTI.id');
  assert.equal(rcti.playable, true);
  assert.equal(rcti.stream_url, 'https://example.com/rcti.m3u8');
  assert.deepEqual(rcti.languages, ['ind']);
  assert.equal(rcti.logo, 'https://example.com/rcti.png');
  assert.equal(rcti.guides[0].site_id, 'rcti');
});
