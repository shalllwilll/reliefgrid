// Geography helpers for the 3D map: projection, a stylised Kerala relief model and
// mesh builders. The relief is illustrative (coastal lowlands rising to the Western
// Ghats in the east), not survey elevation data.
import * as THREE from "three";
import { KERALA_OUTLINE, insideKerala } from "@shared/places.js";

export const K = 4; // scene units per degree
export const CENTER = { lat: 10.5, lon: 76.15 };
export const BBOX = { minLat: 8.1, maxLat: 12.9, minLon: 74.8, maxLon: 77.5 };

export const project = (lat, lon) => [(lon - CENTER.lon) * K, -(lat - CENTER.lat) * K];

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// West (coast) and east (ridge) longitude of Kerala at a given latitude.
const spanCache = new Map();
export function span(lat) {
  const key = Math.round(lat * 200);
  if (spanCache.has(key)) return spanCache.get(key);
  const xs = [];
  const poly = KERALA_OUTLINE;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [la1, lo1] = poly[i], [la2, lo2] = poly[j];
    if ((la1 > lat) !== (la2 > lat)) xs.push(lo1 + ((lat - la1) / (la2 - la1)) * (lo2 - lo1));
  }
  const out = xs.length >= 2 ? [Math.min(...xs), Math.max(...xs)] : null;
  spanCache.set(key, out);
  return out;
}

export function heightAt(lat, lon) {
  if (!insideKerala(lat, lon)) return -0.06;
  const s = span(lat);
  if (!s) return -0.06;
  const t = Math.min(1, Math.max(0, (lon - s[0]) / Math.max(0.05, s[1] - s[0])));
  const ridge = Math.pow(smooth(0.42, 1, t), 1.25);
  const noise = 0.07 * Math.sin(lon * 23.1) * Math.cos(lat * 19.7) + 0.045 * Math.sin(lon * 51.3 + lat * 37.9) + 0.03 * Math.cos(lat * 71.0 - lon * 13.0);
  return 0.035 + 0.2 * smooth(0.1, 0.45, t) + 1.45 * ridge + noise * (0.25 + 1.6 * ridge) + (t < 0.12 ? -0.02 : 0);
}

const LOW = new THREE.Color("#0e131d");
const MID = new THREE.Color("#18202e");
const HIGH = new THREE.Color("#2a3448");

export function buildTerrain(cols = 130, rows = 240) {
  const positions = [];
  const colors = [];
  const inside = [];
  const dots = [];
  const dotColors = [];
  const c = new THREE.Color();
  for (let r = 0; r <= rows; r++) {
    const lat = BBOX.maxLat - (r / rows) * (BBOX.maxLat - BBOX.minLat);
    for (let q = 0; q <= cols; q++) {
      const lon = BBOX.minLon + (q / cols) * (BBOX.maxLon - BBOX.minLon);
      const isIn = insideKerala(lat, lon);
      const h = isIn ? Math.max(0.02, heightAt(lat, lon)) : -0.06;
      const [x, z] = project(lat, lon);
      positions.push(x, h, z);
      const k = Math.min(1, h / 1.7);
      c.copy(LOW).lerp(MID, Math.min(1, k * 3)).lerp(HIGH, Math.max(0, k - 0.33) * 1.5);
      colors.push(c.r, c.g, c.b);
      inside.push(isIn);
      if (isIn && r % 2 === 0 && q % 2 === 0) {
        dots.push(x, h + 0.012, z);
        const a = 0.35 + 0.65 * (1 - k);
        dotColors.push(0.5 * a, 0.66 * a, 1 * a);
      }
    }
  }
  const index = [];
  const W = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const a = r * W + q, b = a + 1, d = a + W, e = d + 1;
      if (inside[a] && inside[d] && inside[b]) index.push(a, d, b);
      if (inside[b] && inside[d] && inside[e]) index.push(b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();

  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute("position", new THREE.Float32BufferAttribute(dots, 3));
  dotGeo.setAttribute("color", new THREE.Float32BufferAttribute(dotColors, 3));
  return { terrain: geo, dots: dotGeo };
}

export function outlinePoints(y = 0.03) {
  return KERALA_OUTLINE.map(([lat, lon]) => {
    const [x, z] = project(lat, lon);
    return new THREE.Vector3(x, y, z);
  });
}

// Rough travel speed by team type, for ETA estimates (km/h).
export const SPEED = { boat: 14, medical: 28, air: 140, ground: 22, supply: 24 };
