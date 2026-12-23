// Build static IPTV API from iptv-org upstream JSON.
// No dependencies: Node.js >= 20 (global fetch).
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UPSTREAM = (process.env.UPSTREAM_BASE || 'https://iptv-org.github.io/api').replace(/\/$/, '');
const OUT = process.env.OUT_DIR || 'dist';
const REPO = process.env.GITHUB_REPOSITORY || ''; // owner/repo, set by Actions
const [owner, repo] = REPO.split('/');
const BASE_URL = (process.env.BASE_URL || (owner && repo ? `https://${owner.toLowerCase()}.github.io/${repo}` : '')).replace(/\/$/, '');

const FILES = ['channels', 'feeds', 'logos', 'streams', 'guides', 'categories', 'languages', 'countries', 'regions', 'blocklist'];

async function fetchJson(name) {
  const url = `${UPSTREAM}/${name}.json`;
  const res = await fetch(url, { headers: { 'user-agent': 'demuvie-iptv-api-builder' } });
  if (!res.ok) throw new Error(`Fetch ${url} failed: HTTP ${res.status}`);
  return res.json();
}

const uniq = (arr) => [...new Set(arr.filter(Boolean))];
const slugSafe = (s) => String(s).replace(/[^A-Za-z0-9._-]/g, '_');

export function mergeChannels({ channels, feeds, logos, streams, guides, blocklist }) {
  const blocked = new Set((blocklist || []).map((b) => b.channel).filter(Boolean));
  const logoByChannel = new Map();
  for (const l of logos || []) {
    if (l.channel && l.url && !logoByChannel.has(l.channel)) logoByChannel.set(l.channel, l.url);
  }
  const feedsByChannel = groupBy(feeds || [], 'channel');
  const streamsByChannel = groupBy((streams || []).filter((s) => s.channel && s.url), 'channel');
  const guidesByChannel = groupBy((guides || []).filter((g) => g.channel), 'channel');

  return (channels || [])
    .filter((c) => c.id && !c.is_nsfw && !(c.categories || []).includes('xxx') && !c.closed && !blocked.has(c.id))
    .map((c) => {
      const chFeeds = feedsByChannel.get(c.id) || [];
      const chStreams = (streamsByChannel.get(c.id) || []).map((s) => ({
        url: s.url,
        title: s.title || null,
        quality: s.quality || null,
        referrer: s.referrer || null,
        user_agent: s.user_agent || null,
        feed: s.feed || null,
      }));
      return {
        id: c.id,
        name: c.name,
        alt_names: c.alt_names || [],
        network: c.network || null,
        owners: c.owners || [],
        country: c.country || null,
        categories: c.categories || [],
        languages: uniq(chFeeds.flatMap((f) => f.languages || [])),
        logo: logoByChannel.get(c.id) || null,
        website: c.website || null,
        launched: c.launched || null,
        streams: chStreams,
        stream_url: chStreams[0]?.url || null,
        playable: chStreams.length > 0,
        guides: (guidesByChannel.get(c.id) || []).map((g) => ({
          site: g.site, site_id: g.site_id, site_name: g.site_name, lang: g.lang,
        })),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function groupBy(rows, key) {
  const map = new Map();
  for (const r of rows) {
    if (!r[key]) continue;
    if (!map.has(r[key])) map.set(r[key], []);
    map.get(r[key]).push(r);
  }
  return map;
}

async function writeJson(rel, data) {
  const file = path.join(OUT, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data));
}

async function writeText(rel, text) {
  const file = path.join(OUT, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text);
}

function playlist(channels, bestOnly) {
  const lines = ['#EXTM3U'];
  for (const c of channels) {
    const streams = bestOnly ? c.streams.slice(0, 1) : c.streams;
    for (const s of streams) {
      const group = c.categories[0] || 'General';
      lines.push(`#EXTINF:-1 tvg-id="${c.id}" tvg-logo="${c.logo || ''}" group-title="${group}",${c.name}`);
      if (s.referrer) lines.push(`#EXTVLCOPT:http-referrer=${s.referrer}`);
      if (s.user_agent) lines.push(`#EXTVLCOPT:http-user-agent=${s.user_agent}`);
      lines.push(s.url);
    }
  }
  return lines.join('\n') + '\n';
}

export async function build() {
  const fetchedAt = new Date().toISOString();
  const data = {};
  for (const name of FILES) {
    data[name] = await fetchJson(name);
    console.log(`${name}: ${Array.isArray(data[name]) ? data[name].length : '?'}`);
  }

  const channels = mergeChannels(data);
  const playable = channels.filter((c) => c.playable);

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  const api = 'api/v1';
  await writeJson(`${api}/channels.json`, channels);
  await writeJson(`${api}/channels.playable.json`, playable);
  await writeJson(`${api}/streams.json`, data.streams);
  await writeJson(`${api}/countries.json`, data.countries);
  await writeJson(`${api}/languages.json`, data.languages);
  await writeJson(`${api}/categories.json`, data.categories);
  await writeJson(`${api}/regions.json`, data.regions);
  await writeJson(`${api}/guides.json`, data.guides);
  await writeJson(`${api}/search.json`, playable.map((c) => ({
    id: c.id, name: c.name, alt_names: c.alt_names, country: c.country,
    categories: c.categories, languages: c.languages, logo: c.logo,
  })));
  await writeJson(`${api}/health.json`, {
    generated_at: fetchedAt,
    note: 'Stream health is not probed by this builder; playable means at least one stream URL exists upstream.',
    counts: { channels: channels.length, playable_channels: playable.length, streams: data.streams.length },
  });

  for (const c of playable) await writeJson(`${api}/channels/${slugSafe(c.id)}.json`, c);

  const byCountry = groupBy(playable, 'country');
  for (const [code, rows] of byCountry) await writeJson(`${api}/by-country/${slugSafe(code)}.json`, rows);
  const byCategory = new Map();
  for (const c of playable) for (const cat of c.categories) {
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat).push(c);
  }
  for (const [cat, rows] of byCategory) await writeJson(`${api}/by-category/${slugSafe(cat)}.json`, rows);
  const byLanguage = new Map();
  for (const c of playable) for (const lang of c.languages) {
    if (!byLanguage.has(lang)) byLanguage.set(lang, []);
    byLanguage.get(lang).push(c);
  }
  for (const [lang, rows] of byLanguage) await writeJson(`${api}/by-language/${slugSafe(lang)}.json`, rows);

  await writeText('playlists/index.m3u', playlist(playable, false));
  await writeText('playlists/best.m3u', playlist(playable, true));

  const manifest = {
    name: 'DeMuvie IPTV API',
    version: '1.0.0',
    generated_at: fetchedAt,
    base_url: BASE_URL || null,
    counts: {
      channels: channels.length,
      playable_channels: playable.length,
      streams: data.streams.length,
      guides: data.guides.length,
      countries: data.countries.length,
      languages: data.languages.length,
      categories: data.categories.length,
    },
    endpoints: {
      manifest: `${BASE_URL}/${api}/index.json`,
      channels: `${BASE_URL}/${api}/channels.json`,
      channels_playable: `${BASE_URL}/${api}/channels.playable.json`,
      streams: `${BASE_URL}/${api}/streams.json`,
      countries: `${BASE_URL}/${api}/countries.json`,
      languages: `${BASE_URL}/${api}/languages.json`,
      categories: `${BASE_URL}/${api}/categories.json`,
      regions: `${BASE_URL}/${api}/regions.json`,
      guides: `${BASE_URL}/${api}/guides.json`,
      health: `${BASE_URL}/${api}/health.json`,
      search: `${BASE_URL}/${api}/search.json`,
      channel_detail: `${BASE_URL}/${api}/channels/{id}.json`,
      by_country: `${BASE_URL}/${api}/by-country/{code}.json`,
      by_category: `${BASE_URL}/${api}/by-category/{id}.json`,
      by_language: `${BASE_URL}/${api}/by-language/{code}.json`,
      playlist: `${BASE_URL}/playlists/index.m3u`,
      playlist_best: `${BASE_URL}/playlists/best.m3u`,
      epg_upstream: 'https://iptv-org.github.io/epg/guides/all.xml',
    },
    upstream: { source: UPSTREAM, fetched_at: fetchedAt },
  };
  await writeJson(`${api}/index.json`, manifest);
  await writeText('index.html', `<!doctype html><meta charset="utf-8"><title>DeMuvie IPTV API</title><h1>DeMuvie IPTV API</h1><p>Generated ${fetchedAt}</p><p><a href="api/v1/index.json">api/v1/index.json</a></p>\n`);
  await writeText('.nojekyll', '');
  console.log(`Done: ${channels.length} channels, ${playable.length} playable -> ${OUT}/`);
  return manifest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build().catch((err) => { console.error(err); process.exit(1); });
}
