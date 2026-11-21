'use strict';
// Finds nearby emergency facilities from OpenStreetMap via the Overpass API.
// One server-side query (instead of many browser calls), cached to respect the public API's fair-use policy.
const config = require('../config/env');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE = 200;
const cache = new Map();
let fetchImpl = (...args) => fetch(...args); // replaceable in tests

const TYPE_OF = (tags) => {
  if (tags.amenity === 'hospital') return 'hospital';
  if (tags.amenity === 'clinic' || tags.amenity === 'doctors') return 'clinic';
  if (tags.amenity === 'police') return 'police';
  if (tags.amenity === 'fire_station') return 'fire_station';
  if (tags.amenity === 'pharmacy') return 'pharmacy';
  if (tags.amenity === 'blood_bank' || tags.healthcare === 'blood_donation') return 'blood_bank';
  return null;
};

function haversineKm(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildQuery(lat, lng, radius) {
  const around = `(around:${radius},${lat},${lng})`;
  return `[out:json][timeout:20];(
    nwr["amenity"~"^(hospital|clinic|doctors|police|fire_station|pharmacy|blood_bank)$"]${around};
    nwr["healthcare"="blood_donation"]${around};
  );out center 200;`;
}

function parseElements(elements, lat, lng) {
  const seen = new Set();
  const out = [];
  for (const el of elements || []) {
    const tags = el.tags || {};
    const type = TYPE_OF(tags);
    const elLat = el.lat ?? el.center?.lat; const elLng = el.lon ?? el.center?.lon;
    if (!type || elLat == null || elLng == null) continue;
    const name = tags.name || tags['name:en'];
    if (!name) continue; // unnamed features are not actionable for someone in an emergency
    const key = `${type}:${name}:${elLat.toFixed(3)}:${elLng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'] || tags['addr:city']].filter(Boolean).join(', ') || null;
    out.push({
      id: `${el.type}/${el.id}`, type, name, address,
      phone: tags.phone || tags['contact:phone'] || null,
      openingHours: tags.opening_hours || null,
      emergency: tags.emergency === 'yes' || undefined,
      latitude: elLat, longitude: elLng,
      distanceKm: Math.round(haversineKm(lat, lng, elLat, elLng) * 10) / 10,
    });
  }
  return out.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 80);
}

async function search(lat, lng, radius) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)},${radius}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return { places: parseElements(hit.elements, lat, lng), cached: true };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetchImpl(config.overpassUrl, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Helpmate/2.0 (emergency assistance platform)' },
      body: `data=${encodeURIComponent(buildQuery(lat, lng, radius))}`,
    });
    if (!res.ok) throw new Error(`Overpass responded ${res.status}`);
    const json = await res.json();
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
    cache.set(key, { at: Date.now(), elements: json.elements || [] });
    return { places: parseElements(json.elements, lat, lng), cached: false };
  } catch (err) {
    logger.warn('Nearby search failed', { err });
    throw new AppError(502, 'Nearby search is temporarily unavailable. Please try again shortly.', 'upstream_unavailable');
  } finally { clearTimeout(timer); }
}

module.exports = { search, parseElements, buildQuery, haversineKm, _setFetch: (f) => { fetchImpl = f; }, _clearCache: () => cache.clear() };
