// Daylight estimates from the reference streets in outputs/island-flight/sources.md.
// Group neighbouring addresses by town, street and block series. Completion
// year affects the structure, never the colour. No paint dates are implied.
const streets = {
  'BISHAN ST 13': 'claret', 'WOODLANDS RING RD': 'porcelain', 'TAMPINES ST 81': 'shell',
  'PUNGGOL WALK': 'reed', 'CLEMENTI AVE 3': 'apple', 'JURONG WEST ST 65': 'hibiscus',
  'BT BATOK WEST AVE 8': 'paprika', 'STIRLING RD': 'buff', 'BEDOK NTH ST 3': 'sienna',
  'ANG MO KIO AVE 10': 'oxide', 'PASIR RIS ST 71': 'mulberry',
  'REDHILL CL': 'shell', 'LIM LIAK ST': 'pearl', 'TIONG POH RD': 'buff',
  'RIVERVALE DR': 'mulberry', 'JURONG EAST ST 21': 'oxide', 'CHOA CHU KANG CRES': 'vanilla',
  'SEMBAWANG DR': 'vanilla', 'HOUGANG AVE 8': 'lotus', 'MARINE TER': 'pearl',
  'WHAMPOA DR': 'harbour', 'CIRCUIT RD': 'slate', 'TOH YI DR': 'shell',
};
// The town council's repainting photos identify more precise ranges.
// Do not colour the intervening blocks, e.g. 311B, by extrapolation.
const ranges = {
  'GANGSA RD': [[101, 129, 'prism']],
  'PETIR RD': [[201, 233, 'shell']],
  'PENDING RD': [[201, 233, 'shell']],
  'SEGAR RD': [[465, 484, 'stone']],
  'BT PANJANG RING RD': [[613, 624, 'porcelain']],
  'SENJA RD': [[613, 624, 'porcelain']],
  'GHIM MOH RD': [[7, 15, 'honey']],
  'GHIM MOH LINK': [[29, 33, 'aqua']],
  'CLEMENTI AVE 6': [[201, 206, 'porcelain']],
  'CLEMENTI AVE 4': [[301, 310, 'mint'], [315, 320, 'rose']],
};
const series = {
  'BEDOK RESERVOIR RD/6': 'citrine', 'BISHAN ST 12/1': 'vanilla', 'BUANGKOK CRES/9': 'vanilla',
  'CHOA CHU KANG AVE 4/4': 'vanilla', 'FAJAR RD/4': 'lemon', 'HOUGANG AVE 1/1': 'honey',
  'JURONG WEST ST 41/4': 'mulberry', 'JURONG WEST ST 61/6': 'citrine', 'JURONG WEST ST 64/6': 'sienna',
  'JURONG WEST ST 81/8': 'sienna', 'JURONG WEST ST 91/9': 'oxide', 'PASIR RIS DR 6/4': 'lilac',
  'PASIR RIS ST 11/1': 'aqua', 'PASIR RIS ST 21/2': 'rose', 'POTONG PASIR AVE 1/1': 'rose',
  'WOODLANDS CRES/7': 'turquoise', 'WOODLANDS DR 14/5': 'porcelain', 'WOODLANDS DR 16/5': 'mint',
  'WOODLANDS DR 50/8': 'porcelain', 'WOODLANDS ST 41/4': 'honey', 'WOODLANDS ST 82/8': 'claret',
  'WOODLANDS ST 83/8': 'claret', 'YISHUN ST 11/1': 'claret', 'YISHUN ST 21/2': 'sienna',
  'YISHUN ST 61/6': 'buff',
};
const towns = {
  AMK: ['sienna', 'lotus', 'claret'], BB: ['paprika', 'vanilla', 'slate'],
  BD: ['sienna', 'shell', 'pearl'], BH: ['claret', 'buff', 'porcelain'],
  BM: ['buff', 'paprika', 'pearl'], BP: ['vanilla', 'reed', 'porcelain'],
  BT: ['oxide', 'sienna'], CCK: ['vanilla', 'porcelain', 'paprika'],
  CL: ['apple', 'pearl', 'vanilla'], CT: ['slate', 'buff'], GL: ['slate', 'harbour', 'pearl'],
  HG: ['lotus', 'harbour', 'claret'], JE: ['oxide', 'porcelain', 'apple'],
  JW: ['hibiscus', 'porcelain', 'sienna'], KWN: ['harbour', 'pearl', 'lotus'],
  MP: ['pearl', 'harbour'], PG: ['reed', 'vanilla', 'slate'], PRC: ['shell', 'lotus', 'harbour'],
  QT: ['buff', 'apple', 'sienna'], SB: ['vanilla', 'slate', 'porcelain'],
  SGN: ['shell', 'lotus', 'claret'], SK: ['mulberry', 'reed', 'shell'],
  TAP: ['shell', 'apple', 'sienna'], TG: ['reed', 'slate'], TP: ['porcelain', 'harbour', 'apple'],
  WL: ['porcelain', 'harbour', 'hibiscus'], YS: ['porcelain', 'vanilla', 'harbour'],
};

export function paintRule(street, n) {
  const block = parseInt(n, 10);
  const repaint = ranges[street]?.find(([low, high]) => block >= low && block <= high);
  return repaint?.[2] || series[street + '/' + Math.floor(block / 100)] || streets[street];
}

export function paintFor({ street, n, town }) {
  const paint = paintRule(street, n);
  if (paint) return paint;
  const options = towns[town];
  let code = 0;
  for (const char of street) code += char.charCodeAt(0);
  return options[(code + Math.floor(parseInt(n, 10) / 100)) % options.length];
}
