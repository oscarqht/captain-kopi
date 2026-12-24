import { createCaptain } from './captain.js';
import { createPirate, createSailorGirl, createSailorBoy } from './characters.js';

/**
 * Who can fly. by: how the pages behind the home screen introduce them. voice: pitch of the mumble, 1 is the captain's.
 * clear, iced, owes: what they say when the sky clears, when the lens freezes and at the end of the route. sights: their own words for a postcard, by sight id.
 */
export const CREW = [
  { id: 'captain', name: 'Captain Kopi', by: 'a very old, very soft sailor', make: createCaptain, voice: 1,
    clear: 'Blue sky at last. Somebody wring out my beard.', iced: 'Lens is icing over. My moustache too.', owes: 'The captain owes you a kopi.', sights: {} },
  { id: 'pirate', name: 'Pirate', by: 'a very loud, very soft pirate', make: createPirate, voice: 0.8,
    clear: 'Blue sky at last. Somebody wring out my beard.', iced: 'Lens is icing over. My beard too.', owes: 'The pirate owes you a kopi. He will deny it.',
    sights: { mbs: 'A boat on three towers! Now how do I steal that?', port: 'So many boxes. One of them must be treasure.' } },
  { id: 'sailor-girl', name: 'Sailor girl', by: 'a very bright, very soft sailor', make: createSailorGirl, voice: 1.75,
    clear: 'Blue sky at last. Somebody wring out my bow.', iced: 'Lens is icing over. My bow too.', owes: 'The sailor girl owes you a kopi.',
    sights: { mbs: 'Three towers wearing one boat for a hat. Mine has a bow.', port: 'Look at all those boxes! Who stacks them?' } },
  { id: 'sailor-boy', name: 'Sailor boy', by: 'a very keen, very soft sailor', make: createSailorBoy, voice: 1.5,
    clear: 'Blue sky at last. Somebody wring out my cap.', iced: 'Lens is icing over. My ribbons too.', owes: 'The sailor boy owes you a kopi.',
    sights: { mbs: 'Three towers wearing one boat for a hat. I want one!', port: 'Look at all those boxes! Who stacks them?' } },
];
