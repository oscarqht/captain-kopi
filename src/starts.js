import { ROUTES } from './island/scenery/routes.js';

/**
 * Where a free flight can start. at: x, height and z in the frame of world.js, and the heading. Each faces what it is named after and leaves the way
 * ahead clear for a minute, should nobody touch the controls. far: beyond the middle of town, so only there with the map of the island (island/index.js).
 * hello: what whoever flies says on setting out. Over the bay it is the vehicle's own, see FLEET.
 */
export const STARTS = [
  { id: 'bay', name: 'Marina Bay', at: [-950, 230, 2350, 0.42] },
  { id: 'sentosa', name: 'Sentosa', at: [-4450, 320, 5650, 0.3], hello: 'Sentosa. Even the sand came here on holiday.' },
  { id: 'orchard', name: 'Orchard Road', at: [-4300, 330, -2790, 1.99], hello: 'Orchard Road. It used to grow nutmeg. Now it grows malls.' },
  { id: 'east-coast', name: 'East Coast Park', at: [9500, 240, -2150, -1.8], far: true, hello: 'East Coast Park. Keep the beach on your right, and the satay in mind.' },
  { id: 'changi', name: 'Changi Airport', at: [13450, 320, -5600, 0.36], far: true, hello: 'Changi, the airport with a waterfall. Mind the big planes!' },
  { id: 'ubin', name: 'Pulau Ubin', at: [11150, 300, -11700, 0.3], far: true, hello: 'Pulau Ubin. More bicycles than cars, just how I like it.' },
  { id: 'zoo', name: 'Singapore Zoo', at: [-5300, 300, -12000, -0.9], far: true, hello: 'The zoo, by the reservoir. Shh, the orangutans are having their kopi.' },
  { id: 'jurong', name: 'Jurong Lake', at: [-13550, 300, -3700, -0.07], far: true, hello: 'Jurong Lake. Gardens on the left, trains on the right.' },
  { id: 'holland-village', name: 'Holland Village', at: [-7017, 116, -3517, -2.596], far: true, hello: 'Red market roof on the left! Straight past Buona Vista to one-north.' },
  { id: 'buona-vista', name: 'Buona Vista', at: [-7470, 172, -2370, -1.14], far: true, hello: 'The Star Vista on the right. Look for the orange fins at Ghim Moh!' },
  { id: 'one-north', name: 'one-north', at: [-8260, 116, -1471, Math.PI - 2.596], far: true, hello: 'Fusionopolis on the right. That silver ball is a theatre! On to Holland Village.' },
  { id: 'toa-payoh', name: 'Toa Payoh', at: [-1322, 105, -5175, 0.085], far: true, hello: 'Toa Payoh. Between the towers and over the old neighbourhood!' },
  { id: 'yishun', name: 'Yishun St 72', at: [-2960, 72, -16445, Math.PI - 0.37], far: true, hello: 'Yishun Street 72. Coffee shops under the blue balconies!' },
  ...ROUTES.map(route => ({ id: route.id.toLowerCase(), name: route.id + ' · ' + route.start,
    at: route.at, hello: route.climb ? `Climb to ${route.climb} m. ${route.hello}` : route.hello, route, far: true })),
  { id: 'tuas', name: 'Tuas Ave 12', at: [-23797, 64, -5560, 1.7179], far: true, hello: 'Tuas. Spot the skylights and solar panels on the factory roofs.' },
  { id: 'marine-drive', name: 'Marine Drive', at: [5738, 87, -2186, -0.3505], far: true, hello: 'Over the old terraces and five-foot ways of the east.' },
  { id: 'macpherson', name: 'MacPherson', at: [3179, 92, -4576, 1.4382], far: true, hello: 'Circuit Road below. Head east past the offices and workshops towards Bedok.' },
  { id: 'seafront', name: 'East Coast shore', at: [7727, 43, -2285, 1.29], far: true, hello: 'Follow the coast. Cycle paths on your left, open water on the right!' },
];
