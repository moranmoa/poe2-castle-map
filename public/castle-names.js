/* Official in-game castle names (Trade league only — other leagues use a different castle layout).
 * Each entry: index → [name, block_x, block_y, source]. A name is only shown when the castle at that index is
 * still at the same atlas block, so a change of indexes by GGG can never mislabel a castle.
 * Sources (cross-checked):
 *   wa     – names matched in-game by wraeclastatlas.com (castle-names.js); all 44 also appear in the
 *            in-game castle name list on exalted.gg/poe2/castles and match the API block coordinates.
 *   ingame – read directly from the in-game castle tooltip (screenshot, 2026-12-23).
 * Names are proper nouns and are shown in English in every UI language. */
'use strict';
const CASTLE_NAMES = {
  trade: {
    0: ["Hinekora Hold",-2,12,"wa"],
    6: ["Khatal Bastion",-12,10,"wa"],
    7: ["Khatal Keep",7,4,"wa"],
    8: ["Weylin Bastion",6,1,"wa"],
    9: ["Tawhoa Keep",6,8,"wa"],
    12: ["Khatal Palace",-13,12,"wa"],
    13: ["Valako Stronghold",12,9,"wa"],
    14: ["Greatwolf Refuge",20,2,"wa"],
    17: ["Tukohama Acropolis",-16,14,"wa"],
    18: ["Valako Manor",4,2,"wa"],
    19: ["Craiceann Acropolis",-17,1,"wa"],
    20: ["Varashta Manor",-22,2,"wa"],
    21: ["Rongokurai Keep",-5,10,"wa"],
    22: ["Greatwolf Keep",10,9,"wa"],
    26: ["Weylin Stronghold",4,10,"wa"],
    29: ["Tasalio Manor",17,11,"wa"],
    35: ["Greatwolf Stronghold",7,15,"wa"],
    39: ["Rashi Manor",-21,4,"wa"],
    42: ["Solerai Keep",11,5,"wa"],
    43: ["Weylin Acropolis",-1,10,"wa"],
    47: ["Varashta Hold",-16,10,"wa"],
    48: ["Craiceann Refuge",1,8,"wa"],
    54: ["Tawhoa Manor",-22,1,"wa"],
    55: ["Shakari Acropolis",1,10,"wa"],
    56: ["Rigwald Bastion",-6,9,"wa"],
    60: ["Shakari Redoubt",-8,10,"wa"],
    61: ["Kitava Hold",-18,12,"wa"],
    62: ["Asenath Keep",-6,3,"ingame"],
    65: ["Ngamahu Hold",8,18,"wa"],
    66: ["Greatwolf Acropolis",-12,6,"wa"],
    68: ["Greatwolf Fortress",-1,9,"wa"],
    69: ["Sione Manor",3,19,"wa"],
    70: ["Kitava Redoubt",-17,5,"wa"],
    73: ["Gull Keep",-10,9,"wa"],
    74: ["Lundara Redoubt",5,15,"wa"],
    77: ["Ngamahu Manor",-1,15,"wa"],
    80: ["Weylin Refuge",21,4,"wa"],
    83: ["Hinekora Redoubt",8,15,"wa"],
    84: ["Hrimnor Garrison",17,13,"wa"],
    87: ["Tawhoa Redoubt",7,17,"wa"],
    88: ["Tukohama Palace",10,16,"wa"],
    89: ["Fenumus Refuge",-12,12,"wa"],
    93: ["Greatwolf Garrison",9,3,"wa"],
    94: ["Lani Hua Palace",-20,5,"wa"],
    97: ["Khatal Redoubt",-18,7,"wa"],
  },
};
