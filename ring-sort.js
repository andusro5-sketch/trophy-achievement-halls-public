'use strict';
// Version 2 of the museum: sorts the games of all halls into the wings of one building.
// The first rule that fits a title wins; otherwise the room that suits the world its gallery is dressed as.
// libs: [{ src: 'ps' | 'steam' | 'xbox' | 'retro', lib }], themes: themes.js, ready to use. Gives { wings, trails, games }.
const plain = s => String(s).toLowerCase().replace(/[™®©]/g, '').replace(/ⅻ/g, 'xii').replace(/ⅲ/g, 'iii').replace(/ⅱ/g, 'ii').replace(/δ/g, 'delta').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '').replace(/^hack /, '');

// [wing, its name, a line for its gate, [[room, worlds that belong there], ...]]. In the order one walks: left from the door, then right.
const WINGS = [
  ['lost', 'Lost Worlds', 'Gods, ruins, treasure and dinosaurs', [['Gods and pharaohs', 'marble'], ['Treasure hunters', 'desert island'], ['Dinosaurs and wild places', 'jungle']]],
  ['ages', 'Ages of Adventure', 'From the Vikings to the age of steam', [['Vikings and knights', 'north'], ['Florence to Paris', 'florence'], ['Samurai', 'japan'], ['Pirates', 'harbour'], ['The frontier', 'frontier'], ['The age of steam', 'victorian']]],
  ['war', 'Theatres of War', 'From Berlin 1945 to the 41st millennium', [['World wars', ''], ['Soldiers of today', 'warzone'], ['Spies and secret bases', 'bunker rig'], ['Wars to come', '']]],
  ['city', 'The Big City', 'Heroes, crooks and neon', [['Gotham', ''], ['Heroes', 'skyline'], ['Crime and mystery', 'city'], ['Everyday lives', 'fifties office'], ['Neon', 'neon']]],
  ['space', 'Space', 'The Moon, Mars and far beyond', [['Moon and Mars', 'moonbase'], ['A galaxy far, far away', 'battlestation'], ['Explorers', 'starship'], ['Fleets and empires', ''], ['Halo', ''], ['Ratchet and Clank', ''], ['Star fighters', 'hologrid']]],
  ['after', 'After the End', 'Who is left, and what they do next', [['The last of us', 'overgrown'], ['The dead walk', 'wasteland'], ['Fallout', 'vault'], ['Outlaws and strange new worlds', 'comic']]],
  ['magic', 'Realms of Magic', 'Swords, crystals and dragons', [['Final Fantasy', 'crystal'], ['Souls', 'ashen'], ['Kingdoms and quests', 'castle'], ['Kingdom Hearts', 'stained'], ['Woods and fairy tales', 'forest fairytale split'], ['Dungeons', 'crypt']]],
  ['horror', 'House of Horrors', 'Keep the lights on', [['Resident Evil', ''], ['Something on the ship', 'derelict'], ['Rapture', 'deco'], ['Vampires', 'gothic'], ['Hell', 'inferno'], ['Other nightmares', 'manor asylum']]],
  ['toys', 'Toy Town', 'Bricks, hedgehogs and plumbers', [['Bricks', 'brick brick_city brick_forest brick_space'], ['Made by hand', 'craft craft_felt'], ['Little robots', 'robots'], ['Sonic', 'hills hills_night hills_chemical'], ['Mario and friends', 'kingdom kingdom_under'], ['Cartoons', 'storybook toybox']]],
  ['arcade', 'The Arcade', 'One more go', [['Fighters', ''], ['Coin-ops and pinball', 'arcade'], ['Shoot, dodge, repeat', ''], ['Stage and party', 'stage']]],
  ['speed', 'Speed and Sport', 'Wheels, boards and balls', [['Racing', 'garage nightrace'], ['Karts', ''], ['Sport and stunts', 'stadium']]],
  ['mind', 'The Thinking Rooms', 'Puzzles, cities and cards', [['Puzzle rooms', 'lab'], ['Builders and bosses', ''], ['Cards and boards', 'casino'], ['Quiet stories', '']]],
];

// [wing, room number, titles]
const RULES = [
  ['toys', 0, /^lego (?!jurassic|horizon)/], ['lost', 2, /^lego (jurassic|horizon)/],
  ['speed', 1, /kart|^modnation|^sonic racing|^team sonic racing|all stars racing|^diddy kong racing|^table top racing|^hot wheels|^crash bandicoot/],
  // Lost Worlds
  ['lost', 0, /^god of war (ii|iii|ascension)|^apotheon|^assassin s creed (origins|odyssey)|^reus|^rock of ages|^shadow of the colossus|^ico$|^journey|^sword of the sea|^abzu|^sorcery/],
  ['lost', 1, /^uncharted|tomb raider|^indiana jones|^prince of persia|^just cause|^enslaved|^outland/],
  ['lost', 2, /^jurassic|^horizon (zero|forbidden)|^monster hunter|^far cry|^donkey kong country|^gravity rush|^sackboy s prehistoric|^planet zoo|^subnautica|^trove|^paper beast|^animal well|^dave the diver/],
  // Ages of Adventure
  ['ages', 0, /^assassin s creed valhalla|^god of war( ragnarok)?$|^never alone|^age of empires|^rise of nations|^total war|^brothers|^burly men/],
  ['ages', 1, /^assassin s creed (ii|brotherhood|revelations|unity|mirage)$/], ['ages', 2, /^okami|^ghost of|^assassin s creed (shadows|chronicles)|^sekiro|^nioh|^rag doll kung fu/],
  ['ages', 3, /black flag|^assassin s creed rogue|^assassin s creed liberation|^age of booty|^sea of thieves|^hook/], ['ages', 4, /^assassin s creed iii|^red dead/], ['ages', 5, /^dishonored|^assassin s creed syndicate|^teslagrad|^foul play/],
  // Theatres of War
  ['war', 0, /world at war|^wolfenstein|^sniper elite|^company of heroes|^1941|^rogue aces|^resistance/], ['war', 2, /^metal gear|^call of duty black ops|^sly spy|^counter spy|^command conquer|^ra3|^xcom/],
  ['war', 3, /^killzone|^gears|^warhammer 40|^warhammer survivors|^helldivers|^titanfall|^crysis|^vanquish|^zone of the enders|^fury unleashed|^halo wars(?! 2)|^supreme commander|^ashes of the singularity|^shatterline|^dreadnought|^unreal|^anthem|^starship troopers/],
  ['war', 1, /^call of duty|^battlefield|^counter strike|^pubg|^warhawk|^metal slug|^totally accurate|^broforce|^crash commando|^worms/],
  // The Big City
  ['city', 0, /batman/], ['city', 1, /spider man|avengers|^infamous|^injustice|^disney infinity|^captain planet|^ghostbusters|teenage mutant|mighty morphin|^robocop/],
  ['city', 2, /^grand theft|^payday|^l a noire|^heavy rain|^wolf among|^saints row|^hotline|^retro city|^twelve minutes|^sly \d|^hidden agenda|^final fight|^streets of rage|^comix zone|^shank|^my friend pedro|^simpsons hit/],
  ['city', 3, /^back to the future|^life is strange|^south park|^thank goodness|^coffee talk|^untitled goose|^wobbly life|^gone home|^catherine|^beyond two souls|^buzz lightyear/],
  ['city', 4, /^deus ex|^detroit|^watch dogs|^superhot|^stray|^ascent|^mirror s edge|^cyberpunk|^ruiner|^apex|^stellar blade|^control/],
  // Space
  ['space', 0, /^red faction|^deliver us|^observation/], ['space', 1, /^star wars/], ['space', 4, /^halo/], ['space', 5, /^ratchet/],
  ['space', 2, /mass effect|^star trek|^starfield|^outer worlds|^starlink|^nom nom|^returnal|^saros|^prey|^metroid|^first descendant|^duke nukem|^universe sandbox|^chrono cross x/],
  ['space', 3, /^homeworld|^stellaris|^endless space|^sins of a solar|^ftl|^space run|beyond earth|^savage moon/],
  ['space', 6, /^super stardust|^resogun|^star fox|^r type|^pixeljunk shooter|^velocity|^galak|^space megaforce|^strike gunner|^big sky|^chorus|^astro bot x/],
  // After the End
  ['after', 0, /last of us|^nier|^death stranding|^everybody s gone/], ['after', 2, /^fallout/], ['after', 3, /^borderlands|^bulletstorm|^surge|^remnant|^arc raiders|^metro/],
  ['after', 1, /^left 4|^dead nation|^dead island|^dead rising|^dying light|^days gone|^walking dead|^world war z|^zombi|^back 4|^state of decay|^7 days|^plague inc|^plants vs/],
  // Realms of Magic
  ['magic', 0, /final fantasy|^chrono|^crisis core|^crystal defenders/], ['magic', 1, /^dark souls|^demon s souls|^elden ring|^lords of the fallen|^mortal shell|^lies of p|^salt and|^bloodborne|^blasphemous/],
  ['magic', 3, /^kingdom hearts (?!melody)/], ['magic', 4, /^legend of zelda|^ori |^kena|^it takes two|^trine|^moss$|^ni no kuni|^3d dot|^tunic|^unravel|^split fiction|^pokemon|^sea of solitude|^minecraft( playstation|$)|^terraria|^medievil|^bluey/],
  ['magic', 5, /^torchlight|^darkest dungeon|^dungeon punks|^enter the gungeon|^endless dungeon|^minecraft dungeons|^devious|^halls of torment|^soulstone|^deep rock|return to moria|^anodyne/],
  ['magic', 2, /^dragon|^middle earth|^guardians of middle|^lord of the rings|^game of thrones|^hogwarts|^elder scrolls|^clair obscur|^castle crashers|^golden axe|^soulcalibur|^bayonetta|^spellbreak|^fallen legion|^a king s|^dark cloud|^guacamelee|^undertale|^magic the/],
  // House of Horrors
  ['horror', 0, /^resident evil/], ['horror', 1, /^dead space|^alien|^callisto|^soma|^still wakes|^system shock/], ['horror', 2, /^bioshock/], ['horror', 3, /vampir|^castlevania|^vampire/],
  ['horror', 4, /^doom|^diablo|^dante|^quake|^metal hellsinger|^devil may|^shadow of the beast|^thumper x/],
  ['horror', 5, /^until dawn|^alan wake|^evil within|^little nightmares|^friday the|^forest$|^phasmophobia|^dredge|^limbo|^call of cthulhu|^darkness|^exit 8|^plague tale|^singularity|^hydrophobia|^inside$|^another world|^fear/],
  // Toy Town
  ['toys', 1, /^littlebig|^sackboy|^run sackboy|^tearaway|^plucky|^noby|^concrete genie|^dreams|katamari|^knack/], ['toys', 2, /^astro|^playroom|^welcome park|^death squared|^i ai/], ['toys', 3, /sonic(?!.*spinball)/],
  ['toys', 4, /mario(?!.*(pinball))|^wario|virtual boy wario|smash bros|^kirby(?!.*pinball)/], ['toys', 5, /^rayman|^castle of illusion|^aladdin|^rush a disney|^my friend peppa|^my little pony|^ducktales|^chip n dale|^alex kidd|^eyepet|^locoroco|^bugsnax|^oddworld|^leo s fortune|^human fall|^super meat|^pid$|^nickelodeon|^action henk|^hue x/],
  // The Arcade
  ['arcade', 0, /street fighter|^mortal kombat|^tekken|^virtua fighter|^killer instinct|all stars battle|^gang beasts/], ['arcade', 2, /^sine mora|^minutes|^rez|^thumper|^geometry|^mighty no|^ball x pit|^aaaaa|^inksplosion|^ricochet/],
  ['arcade', 3, /^singstar|band hero|guitar hero|^beatles|^beat saber|^gitaroo|melody of memory|^moonwalker|jackson|^sound shapes|^entwined|^buzz|^scene it|^that s you|^knowledge is|^rabbids|^fall guys|^stumble|^overcooked|^moving out|^playstation vr worlds|^nour/],
  // Speed and Sport
  ['speed', 2, /^ssx|^ufc|^rocket league|^dangerous golf|^golf with|^super punch|^olliolli|^joe danger|^trials|^planet coaster|^epic roller|^screamride|^disneyland/], ['speed', 0, /^3dmark x|^hardware rivals|^destruction all/],
  // The Thinking Rooms
  ['mind', 1, /^cities|^sid meier|^civilization|^tropico|^two point|^simcity|^project highrise|^game dev|^townscaper|^pc building|^3dmark|^powerwash|^arcade paradise|^surgeon|^taco master|^flight control|^mushroom wars|^avatar island/],
  ['mind', 2, /poker|^monopoly|^balatro|solitaire|^scythe|^mahjong|^voodoo dice/],
  ['mind', 0, /^portal|^q u b e|^turing|^statik|^maquette|^viewfinder|^humanity|^hue|^braid|^bridge$|^fez|^quantum con|^thomas was|^lumines|^tetris|^tricky towers|^keep talking|^cuboid|^critter|^peggle x|^angry birds|^trash panic|^hamster|^mysteries of|^blue prince|^kuru|^comet crash x|^sparkle|^king oddball/],
  ['mind', 3, /^a little to|^unpacking|^last day of june|^stanley|^my name is mayo|^linger|^coloring|^i am bread|^day of the/],
];

// Subjects too small, or too scattered, for a wing: lines on the floor that lead from one game to the next.
const TRAILS = [
  ['dino', 'Dinosaurs', 'and the machines that look like them', /jurassic|prehistoric|^horizon (zero|forbidden)|^lego horizon|^monster hunter/],
  ['ice', 'Ice and snow', 'as close to the ice age as your games get', /^uncharted 2|elder scrolls v|^god of war( ragnarok)?$|^never alone|^dead space 3|^assassin s creed (valhalla|rogue)|^until dawn( |$)(?!rush)|^ssx|^rise of the tomb|^metal gear solid( master|$)|^callisto|^wolfenstein the new|^company of heroes|^lost planet|^brothers|^metro/],
  ['sea', 'Under the sea', 'and on top of it', /^bioshock(?! infinite)|^abzu|^subnautica|^soma|^dredge|^dave the|^sea of|black flag|^assassin s creed rogue|^hydrophobia|^still wakes|^age of booty|^lego pirates|^burly|^sword of the sea/],
  ['dragon', 'Dragons', 'friendly ones too', /dragon|elder scrolls v|^dark souls|^game of thrones|^demon s souls|^elden|middle earth|^golden axe|^magic the/],
  ['robot', 'Robots', 'good, bad and made of cardboard', /^astro|^horizon (zero|forbidden)|^detroit|^nier|^stray|^portal|robocop|^ratchet|^enslaved|^titanfall|^death squared|^i ai|^turing|mega man|^mighty no|^playroom/],
  ['dead', 'The dead walk', 'every game with zombies in it', /^left 4|^dead (nation|island|rising)|^dying|^days gone|^walking dead|^world war z|^zombi|^back 4|^state of decay|^7 days|^plants vs|^resident evil (hd|0|zero|1|2|3|6)?|last of us|^medievil|world at war|^call of duty black/],
  ['steal', 'Heists and thieves', 'nothing here is nailed down', /^payday|^sly|^thief|^grand theft|^uncharted|^poker night|^untitled goose|^dishonored|^monopoly|^persona 5|^saints row|^borderlands/],
  ['time', 'Time travel', 'you may have been here before', /^back to the future|^chrono|^life is strange|^singularity|^twelve minutes|^braid|^deathloop|^quantum|\btime|^assassin s creed (ii|brotherhood)?$|^day of the|^titanfall|^returnal|^outer wilds/],
  ['two', 'Better together', 'made to be played with somebody', /^it takes two|^split fiction|^overcooked|^left 4|^portal 2|^moving out|^brothers|^unravel two|^helldivers|^a way out|^gears|^lego|^back 4|^army of two|^trine|^castle crashers|^payday/],
];

const same = t => plain(t).replace(/\b(goty edition|goty|game of the year edition|definitive edition|nintendo switch|xbox series x s pc|pc|ultimate edition for windows 10|remastered|the complete edition|2009|2011|digital|physical|discontinued)\b/g, ' ').replace(/ hd$/, '').replace(/\s+/g, ' ').trim();
module.exports = (libs, themes) => {
const games = new Map();
for (const { src, lib } of libs) {
  const looks = themes.forLibrary(lib).games;
  for (const g of lib.games) {
    const list = (g.trophies || []).map(t => ({ n: t.n, t: t.t || 'Bronze', goal: t.goal || '', art: t.art || '', e: +t.earned || 0, src, ...(t.rate ? { rate: t.rate } : {}) }));
    const won = list.filter(t => t.e); if (!won.length) continue;
    const p = plain(g.title), k = same(g.title) || p;
    let it = games.get(k);
    if (!it) {
      const look = looks[g.id], world = look.look || look.world, by = RULES.find(r => r[2].test(p));
      let wing, room;
      if (by) { [wing, room] = by; }
      else { for (const w of WINGS) { const i = w[3].findIndex(r => r[1].split(' ').includes(world)); if (i >= 0) { wing = w[0]; room = i; } } }
      if (!wing) { wing = 'mind'; room = 3; }
      games.set(k, it = { id: 'g' + games.size, title: g.title.replace(/[™®©]/g, '').trim(), wing, room, world, place: look.place || '', facts: g.facts || {}, cover: g.cover || '', copies: [], trails: TRAILS.filter(t => t[3].test(p)).map(t => t[0]) });
    }
    if (!it.facts.meta && g.facts && g.facts.meta) it.facts = g.facts;
    it.copies.push({ src, platform: g.platform, title: g.title, done: won.length, all: list.length, plat: won.some(t => t.t === 'Platinum'), trophies: list,
      // PlayStation lists often hold only what was earned: then nobody knows how many there are in all
      known: src !== 'ps' || won.some(t => t.t === 'Platinum') || won.length < list.length,
      full: won.some(t => t.t === 'Platinum') || !!g.mythic || (src !== 'ps' && list.length > 1 && won.length === list.length) });
  }
}
const all = [...games.values()]; for (const g of all) g.copies.sort((a, b) => b.done - a.done);
return { wings: WINGS.map(w => ({ key: w[0], name: w[1], line: w[2], rooms: w[3].map(r => r[0]) })), trails: TRAILS.map(t => ({ key: t[0], name: t[1], line: t[2] })), games: all };
};
