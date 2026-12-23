import { createRavi, createMei, createNurul, createUncleLim, createZuri } from './locals.js';

/** The five plush locals who only walk and drive. by: how the picker introduces them. voice: pitch of the mumble. */
export const LOCALS = [
  { id: 'ravi', name: 'Ravi', by: 'delivers it, whatever it is', make: createRavi, voice: 1.05 },
  { id: 'mei', name: 'Mei', by: 'runs the kopi orders', make: createMei, voice: 1.65 },
  { id: 'nurul', name: 'Nurul', by: 'is waiting for the good light', make: createNurul, voice: 1.5 },
  { id: 'uncle-lim', name: 'Uncle Lim', by: 'remembers when this was sea', make: createUncleLim, voice: 0.85 },
  { id: 'zuri', name: 'Zuri', by: 'is on her second lap', make: createZuri, voice: 1.4 },
];
