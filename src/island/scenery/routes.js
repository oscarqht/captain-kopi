// Station centres (metres east/south), as in src/data/stations.json.
// The first batch also covers the rest of the 28 neighbourhood sectors.
// Redhill to Outram crosses the existing city. Only trim its façades there.
// Where the yellow line crosses taller roofs, brief a climb using the
// flight HUD height. The guide is advisory and never steers the plane.
export const ROUTES = [
  { id: 'R1', name: 'Toa Payoh → Bishan → Ang Mo Kio',
    start: 'Toa Payoh', at: [-1187, 92, -5130, 0.0322],
    climb: 140, hello: 'Junction 8 at Bishan, then on to Ang Mo Kio!',
    path: [[-1208, -5401], [-1140, -7514], [-999, -9572]] },
  { id: 'R2', name: 'Yishun → Sembawang → Woodlands',
    start: 'Yishun', at: [-2447, 84, -15917, -0.6528],
    hello: 'Northwest to Sembawang. Turn left at Sun Plaza for Woodlands.',
    path: [[-2611, -16131], [-4278, -18311], [-8020, -16971]] },
  { id: 'R3', name: 'Bedok → Tampines → Pasir Ris',
    start: 'Bedok', at: [7856, 98, -4238, 0.4763],
    hello: 'Tampines Mall by the tracks. Bear left there for Pasir Ris.',
    path: [[7980, -4478], [9648, -7711], [10102, -9900]] },
  { id: 'R4', name: 'Hougang → Sengkang → Punggol',
    start: 'Hougang', at: [3730, 93, -9481, 0.1524],
    hello: 'Along the estates to Sengkang. A little right at Compass One for Punggol.',
    path: [[3771, -9748], [4110, -11955], [4886, -13455]] },
  { id: 'R5', name: 'Buona Vista → Dover → Clementi → Jurong East',
    start: 'Buona Vista', at: [-7414, 112, -2456, -1.2358],
    climb: 145, hello: 'Past the Star and Dover, turn at Clementi for Jurong East.',
    path: [[-7639, -2630], [-8891, -3087], [-10380, -3494], [-12939, -5481]] },
  { id: 'R6', name: 'Jurong East → Chinese Garden → Lakeside → Boon Lay',
    start: 'Jurong East W', at: [-12723, 104, -5316, -0.8072],
    climb: 130, hello: 'Fly west past Chinese Garden and Lakeside to Boon Lay.',
    path: [[-12939, -5481], [-14018, -6514], [-15337, -6717], [-16993, -6087]] },
  { id: 'R7', name: 'Jurong East → Bukit Batok → Bukit Gombak → Choa Chu Kang',
    start: 'Jurong East N', at: [-12916, 118, -5173, 0.434],
    climb: 150, hello: 'Pass West Mall and Bukit Gombak for Choa Chu Kang.',
    path: [[-12939, -5481], [-12120, -7248], [-11872, -8336], [-12695, -11224]] },
  { id: 'R8', name: 'Queenstown → Redhill → Tiong Bahru → Outram Park',
    start: 'Queenstown', at: [-6133, 157, -1243, 2.0335],
    climb: 210, hello: 'Over Redhill and Tiong Bahru to Outram Park.',
    path: [[-5838, -1230], [-4645, -679], [-3486, -296], [-2115, 287]] },
];

const neighbourhoods = new Set([
  '8,1', '9,1', '10,1', '8,2', '10,2', '11,2', '13,3', '14,3',
  '6,4', '7,4', '11,4', '13,4', '15,4', '16,4', '5,5', '6,5', '7,5',
  '11,5', '15,5', '5,6', '6,6', '7,6', '11,6', '15,6', '7,7', '8,7', '9,7', '9,8',
]);

export const onRoute = (c, r) => neighbourhoods.has([c, r].join());

export function along({ path }, x, z, radius = 350) {
  for (let i = 1; i < path.length; i++) {
    const [a, b] = path[i - 1], u = path[i][0] - a, v = path[i][1] - b;
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v)));
    if ((x - a - u * t) ** 2 + (z - b - v * t) ** 2 <= radius ** 2) return true;
  }
  return false;
}

// Paint on the two existing maps in world metres. This is a visual guide,
// leaving targets, navigation and flight controls to the player.
export function drawSceneryRoute(g, route, unit, large = false) {
  if (!route) return;
  const { path } = route, ink = '#102b51', sun = '#ffce37';
  g.save();
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  g.moveTo(...path[0]);
  for (let i = 1; i < path.length; i++) g.lineTo(...path[i]);
  g.strokeStyle = ink;
  g.lineWidth = (large ? 7.5 : 5) * unit;
  g.stroke();
  g.strokeStyle = sun;
  g.lineWidth = (large ? 4.4 : 2.6) * unit;
  g.stroke();
  for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i];
    g.beginPath();
    // Leave a gold ring around the station circles drawn on top by the atlas.
    g.arc(x, z, (i === path.length - 1 ? 5.6 : 4.3) * unit * (large ? 2.1 : 1), 0, Math.PI * 2);
    g.fillStyle = sun;
    g.fill();
    g.strokeStyle = ink;
    g.lineWidth = 1.7 * unit;
    g.stroke();
    if (!i) continue;
    const [a, b] = path[i - 1];
    if (Math.hypot(x - a, z - b) < 32 * unit) continue;
    g.save();
    g.translate((a + x) / 2, (b + z) / 2);
    g.rotate(Math.atan2(z - b, x - a));
    const scale = unit * (large ? 1.48 : 1);
    g.scale(scale, scale);
    g.beginPath();
    g.moveTo(-2.8, -4.5); g.lineTo(3.6, 0); g.lineTo(-2.8, 4.5);
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.stroke();
    g.strokeStyle = sun;
    g.lineWidth = 1.65;
    g.stroke();
    g.restore();
  }
  g.restore();
}
