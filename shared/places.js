// Kerala places used for synthetic demo data (approximate coordinates).
export const PLACES = [
  { name: "Chengannur", district: "Alappuzha", lat: 9.318, lon: 76.611, risk: 1.0 },
  { name: "Pandanad", district: "Alappuzha", lat: 9.336, lon: 76.585, risk: 0.95 },
  { name: "Kuttanad", district: "Alappuzha", lat: 9.383, lon: 76.457, risk: 0.9 },
  { name: "Ramankary", district: "Alappuzha", lat: 9.41, lon: 76.49, risk: 0.8 },
  { name: "Alappuzha town", district: "Alappuzha", lat: 9.498, lon: 76.339, risk: 0.5 },
  { name: "Ranni", district: "Pathanamthitta", lat: 9.383, lon: 76.783, risk: 0.9 },
  { name: "Aranmula", district: "Pathanamthitta", lat: 9.327, lon: 76.687, risk: 0.85 },
  { name: "Thiruvalla", district: "Pathanamthitta", lat: 9.385, lon: 76.575, risk: 0.75 },
  { name: "Kozhencherry", district: "Pathanamthitta", lat: 9.333, lon: 76.71, risk: 0.7 },
  { name: "Aluva", district: "Ernakulam", lat: 10.108, lon: 76.351, risk: 0.95 },
  { name: "Paravur", district: "Ernakulam", lat: 10.143, lon: 76.226, risk: 0.85 },
  { name: "Kalady", district: "Ernakulam", lat: 10.167, lon: 76.437, risk: 0.75 },
  { name: "Angamaly", district: "Ernakulam", lat: 10.196, lon: 76.386, risk: 0.6 },
  { name: "Chalakudy", district: "Thrissur", lat: 10.307, lon: 76.334, risk: 0.9 },
  { name: "Mala", district: "Thrissur", lat: 10.24, lon: 76.264, risk: 0.65 },
  { name: "Thrissur town", district: "Thrissur", lat: 10.527, lon: 76.214, risk: 0.4 },
  { name: "Kottayam town", district: "Kottayam", lat: 9.592, lon: 76.522, risk: 0.5 },
  { name: "Kumarakom", district: "Kottayam", lat: 9.617, lon: 76.43, risk: 0.65 },
  { name: "Vaikom", district: "Kottayam", lat: 9.75, lon: 76.393, risk: 0.55 },
  { name: "Idukki", district: "Idukki", lat: 9.85, lon: 76.97, risk: 0.6 },
  { name: "Munnar", district: "Idukki", lat: 10.089, lon: 77.06, risk: 0.45 },
  { name: "Adimali", district: "Idukki", lat: 10.012, lon: 76.952, risk: 0.55 },
  { name: "Nilambur", district: "Malappuram", lat: 11.276, lon: 76.226, risk: 0.5 },
  { name: "Kalpetta", district: "Wayanad", lat: 11.61, lon: 76.083, risk: 0.45 },
  { name: "Mananthavady", district: "Wayanad", lat: 11.8, lon: 76.0, risk: 0.4 },
  { name: "Kozhikode", district: "Kozhikode", lat: 11.258, lon: 75.78, risk: 0.3 },
  { name: "Palakkad", district: "Palakkad", lat: 10.786, lon: 76.654, risk: 0.3 },
  { name: "Kollam", district: "Kollam", lat: 8.893, lon: 76.614, risk: 0.25 },
];

export const DISTRICTS = [...new Set(PLACES.map((p) => p.district))];

// Simplified Kerala outline (lat, lon) used to draw the map.
export const KERALA_OUTLINE = [
  [12.79, 74.87], [12.5, 74.99], [12.2, 75.12], [11.87, 75.37], [11.55, 75.6], [11.25, 75.77],
  [10.95, 75.88], [10.77, 75.92], [10.5, 76.05], [10.22, 76.2], [9.96, 76.24], [9.7, 76.29],
  [9.49, 76.33], [9.2, 76.45], [8.89, 76.57], [8.7, 76.72], [8.5, 76.94], [8.3, 77.08],
  [8.18, 77.17], [8.3, 77.22], [8.6, 77.17], [9.0, 77.15], [9.35, 77.3], [9.6, 77.18],
  [9.85, 77.2], [10.1, 77.25], [10.3, 77.4], [10.4, 77.2], [10.55, 77.0], [10.75, 76.85],
  [10.9, 76.85], [11.1, 76.7], [11.3, 76.55], [11.5, 76.4], [11.7, 76.42], [11.85, 76.15],
  [11.97, 75.95], [12.1, 75.75], [12.3, 75.55], [12.5, 75.42], [12.7, 75.15], [12.79, 74.87],
];

export function insideKerala(lat, lon) {
  let inside = false;
  const poly = KERALA_OUTLINE;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
