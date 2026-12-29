'use strict';
// Which "world" each game's gallery is dressed as, and the place name over its entrance.
// Used by the Godot museum when themed galleries are switched on; nothing here runs before that.
//
// The first answer wins:
//   1. data/themes.json, the visitor's own corrections: { "Game title": { "world": "gothic", "place": "Yharnam" } }
//   2. SERIES below, chosen by hand
//   3. genres and tags from RAWG (needs RAWG_KEY) and genres and settings from Wikidata (no key), kept in cache/themes.json
//   4. the kind of game its title or console suggests
// The worlds themselves are drawn by scripts/worlds.gd in the Godot version.
const fs = require('fs'), path = require('path');
const WORLDS = ['derelict', 'starship', 'lab', 'bunker', 'warzone', 'wasteland', 'neon', 'gothic', 'castle', 'crypt', 'inferno',
  'manor', 'asylum', 'city', 'skyline', 'frontier', 'jungle', 'marble', 'desert', 'florence', 'harbour', 'north', 'japan',
  'victorian', 'deco', 'forest', 'rig', 'garage', 'stadium', 'toybox', 'arcade', 'casino', 'stage', 'office', 'split'];
// The toybox comes in many looks. Programs up to 1.12 only know the toybox itself, so they are told
// { world: 'toybox', look: 'hills' }; newer ones use the look. All of these names work in data/themes.json too.
const LOOKS = ['hills', 'hills_night', 'hills_chemical', 'kingdom', 'kingdom_under', 'craft', 'craft_felt',
  'brick', 'brick_space', 'brick_city', 'brick_forest', 'storybook', 'robots'];
// Newer worlds, with the one that programs up to 1.21 show instead: { world: 'castle', look: 'ashen' }.
const REALMS = { ashen: 'castle', crystal: 'castle', stained: 'castle', fairytale: 'castle', overgrown: 'jungle', island: 'jungle', nightrace: 'garage', fifties: 'garage',
  vault: 'wasteland', comic: 'wasteland', battlestation: 'starship', moonbase: 'starship', hologrid: 'starship' };

// [title, world, place]. Matched against the title in lower case with accents, marks and punctuation removed.
const SERIES = [
  // horror and science fiction
  [/^dead space 2/, 'derelict', 'The Sprawl, Titan Station'], [/^dead space 3/, 'derelict', 'Tau Volantis'], [/^dead space/, 'derelict', 'USG Ishimura'],
  [/^callisto protocol/, 'derelict', 'Black Iron Prison, Callisto'], [/^alien isolation/, 'derelict', 'Sevastopol Station'], [/^aliens/, 'derelict', 'Hadley\'s Hope'],
  [/^still wakes the deep/, 'rig', 'Beira D oil rig, the North Sea'], [/^soma/, 'derelict', 'PATHOS-II'], [/^prey/, 'starship', 'Talos I'], [/^system shock/, 'derelict', 'Citadel Station'],
  [/^bioshock infinite/, 'florence', 'Columbia, 1912'], [/^bioshock/, 'deco', 'Rapture'],
  [/^resident evil (hd|0|zero|1)\b|^resident evil$/, 'manor', 'The Arklay Mountains'], [/^resident evil (2|3)\b/, 'asylum', 'Raccoon City, 1998'], [/^resident evil 4/, 'crypt', 'Valdelobos, Spain'],
  [/^resident evil 5/, 'desert', 'Kijuju, West Africa'], [/^resident evil 6/, 'city', 'Tall Oaks'], [/^resident evil 7/, 'manor', 'The Baker estate, Louisiana'], [/^resident evil village/, 'gothic', 'Castle Dimitrescu'], [/^resident evil/, 'asylum', 'Raccoon City'],
  [/^until dawn rush/, 'asylum', 'The carnival'], [/^until dawn/, 'manor', 'Blackwood Mountain'], [/^phasmophobia/, 'manor', ''], [/^gone home/, 'manor', 'Arbor Hill, Oregon, 1995'], [/^medievil/, 'crypt', 'Gallowmere'], [/^little nightmares/, 'manor', 'The Maw'],
  [/^(the )?last of us (part ii|2)/, 'overgrown', 'Seattle'], [/^last of us/, 'overgrown', 'Boston, twenty years on'], [/^days gone/, 'wasteland', 'Oregon'], [/^walking dead/, 'wasteland', 'Georgia'],
  [/^left 4 dead 2/, 'wasteland', 'New Orleans'], [/^left 4 dead|^back 4 blood|^dead nation|^zombi\b|^state of decay|^7 days to die/, 'wasteland', ''], [/^dead rising/, 'casino', 'Fortune City'], [/^forest$/, 'crypt', 'The peninsula'],
  [/^dead by|^darkest dungeon/, 'crypt', 'The Hamlet'], [/^dredge/, 'harbour', 'The Marrows'], [/^limbo/, 'crypt', ''],
  [/^mass effect andromeda/, 'starship', 'The Tempest, Andromeda'], [/^mass effect/, 'starship', 'SSV Normandy'], [/^star trek/, 'starship', 'USS Voyager'], [/^halo wars/, 'starship', 'The Ark'], [/^halo/, 'starship', 'Installation 04'],
  [/^star wars knights/, 'starship', 'The Ebon Hawk'], [/^star wars the force/, 'battlestation', 'The Death Star'], [/^star wars/, 'battlestation', 'A galaxy far, far away'], [/^starfield/, 'starship', 'New Atlantis'], [/^chorus/, 'starship', 'Stega'], [/^resogun|^super stardust|^galak z|^r type|^star fox|^space megaforce|^strike gunner|^geometry wars|^velocity|^pixeljunk shooter|^gradius|^galaga|^asteroids|^space invaders/, 'hologrid', ''], [/^homeworld|^stellaris|^endless space|^sins of a solar|^ftl|^universe sandbox|^space run|^r type|^star fox|^super stardust|^resogun|^space megaforce|^galak z|^velocity|^strike gunner|^savage moon|^ashes of the singularity|^pixeljunk shooter/, 'starship', ''],
  [/^killzone shadow/, 'starship', 'Vekta City'], [/^killzone/, 'warzone', 'Helghan'], [/^resistance/, 'warzone', 'America, 1953'], [/^titanfall/, 'bunker', 'Typhon'], [/^destiny/, 'starship', 'The Tower'], [/^ratchet clank/, 'starship', 'Solana Galaxy'],
  [/^borderlands/, 'comic', 'Pandora'], [/^red faction/, 'moonbase', 'Mars'], [/^bulletstorm/, 'wasteland', 'Stygia'], [/^deliver us the moon/, 'moonbase', 'The Moon'], [/^deliver us mars/, 'moonbase', 'Mars'], [/^surge/, 'rig', 'CREO complex'],
  [/^portal/, 'lab', 'Aperture Science Enrichment Center'], [/^turing test/, 'lab', 'Europa'], [/^statik/, 'lab', ''], [/^q u b e/, 'lab', ''], [/^stanley parable/, 'office', 'Room 427'], [/^half life/, 'bunker', 'City 17'],
  [/^metroid/, 'derelict', 'Planet Zebes'], [/^another world/, 'crypt', ''], [/^xcom 2/, 'bunker', 'The Avenger'], [/^xcom/, 'bunker', 'XCOM headquarters'], [/^gears/, 'warzone', 'Sera'], [/^arc raiders/, 'wasteland', 'Speranza'], [/^remnant/, 'wasteland', 'Ward 13'],
  [/^deep rock/, 'crypt', 'Hoxxes IV'], [/^lord of the rings return to moria/, 'crypt', 'Moria'], [/^enslaved/, 'overgrown', 'New York, 150 years on'], [/^stray/, 'neon', 'Walled City 99'], [/^nier/, 'overgrown', 'The City Ruins, 11945'], [/^stellar blade/, 'wasteland', 'Xion'], [/^horizon forbidden/, 'forest', 'The Forbidden West'], [/^horizon zero/, 'forest', 'The Sacred Land'], [/^lego horizon/, 'brick_forest', 'Mother\'s Heart'],
  [/^death stranding 2/, 'desert', 'Australia'], [/^death stranding/, 'bunker', 'United Cities of America'], [/^first descendant|^shatterline/, 'starship', ''],
  // cities and crime
  [/^cyberpunk/, 'neon', 'Night City'], [/^deus ex/, 'neon', 'Detroit, 2027'], [/^detroit/, 'neon', 'Detroit, 2038'], [/^watch dogs/, 'neon', 'San Francisco'], [/^ruiner|^ghostrunner/, 'neon', ''],
  [/^batman return to arkham arkham asylum|^batman arkham asylum/, 'asylum', 'Arkham Asylum'], [/^batman (return to arkham )?arkham city/, 'city', 'Arkham City'], [/^lego batman|^lego dc/, 'brick_city', 'Gotham City'], [/^adventures of batman/, 'city', 'Gotham City'], [/^batman/, 'city', 'Gotham City'],
  [/^grand theft auto (v|5)\b/, 'skyline', 'Los Santos'], [/^grand theft auto/, 'city', 'Liberty City'], [/^l a noire/, 'city', 'Los Angeles, 1947'], [/^heavy rain/, 'city', 'Philadelphia'], [/^payday/, 'city', 'Washington DC'], [/^sleeping dogs|^yakuza/, 'neon', ''], [/^streets of rage|^final fight/, 'neon', 'The mean streets'], [/^comix zone/, 'city', 'New York City'], [/^sly spy/, 'city', 'Washington DC'],
  [/^robocop/, 'city', 'Old Detroit'], [/^beyond two souls/, 'lab', 'Department of Paranormal Activity'], [/^twelve minutes/, 'city', ''], [/^wolf among us/, 'city', 'Fabletown, New York'],
  [/^(marvel s )?spider man/, 'skyline', 'New York City'], [/^marvel s (spider man|avengers)/, 'skyline', 'New York City'], [/^injustice/, 'skyline', 'Metropolis'], [/^infamous (second|first)/, 'skyline', 'Seattle'], [/^infamous 2/, 'jungle', 'New Marais'], [/^infamous/, 'city', 'Empire City'], [/^mirror s edge/, 'lab', 'City of Glass'],
  // war
  [/^metal gear solid (d |delta )?(3|snake eater)/, 'jungle', 'Tselinoyarsk, 1964'], [/^metal gear solid 2/, 'rig', 'Big Shell, New York'], [/^metal gear solid 4/, 'warzone', 'The Middle East'], [/^metal gear solid (v|peace)/, 'rig', 'Mother Base'], [/^metal gear solid/, 'bunker', 'Shadow Moses, Alaska'],
  [/^call of duty black ops/, 'bunker', 'The Cold War'], [/^call of duty world at war/, 'warzone', 'Berlin, 1945'], [/^call of duty|^battlefield|^counter strike|^pubg|^warhawk|^unreal/, 'warzone', ''], [/^wolfenstein the old blood/, 'castle', 'Castle Wolfenstein, 1946'], [/^wolfenstein/, 'bunker', 'The Kreisau Circle'], [/^sniper elite/, 'warzone', 'Berlin, 1945'], [/^company of heroes/, 'warzone', 'The Eastern Front'], [/^1941/, 'warzone', 'The Pacific, 1941'], [/^command conquer/, 'bunker', ''], [/^metal slug|^bionic commando/, 'warzone', ''],
  [/^warhammer 40 000 (darktide|inquisitor)/, 'inferno', 'Tertium Hive'], [/^warhammer 40/, 'warzone', 'The 41st Millennium'], [/^warhammer survivors/, 'warzone', ''], [/^warhammer/, 'castle', 'The Old World'], [/^metro/, 'bunker', 'The Moscow Metro'], [/^far cry 2/, 'desert', 'Central Africa'], [/^far cry/, 'island', ''], [/^just cause/, 'island', 'The islands'],
  [/^fallout new vegas/, 'vault', 'The Mojave Wasteland, 2281'], [/^fallout 3/, 'vault', 'The Capital Wasteland, 2277'], [/^fallout 4/, 'vault', 'The Commonwealth, 2287'], [/^fallout 76/, 'vault', 'Appalachia, 2102'], [/^fallout shelter/, 'vault', 'The Vault'],
  // dark fantasy and fantasy
  [/^bloodborne/, 'gothic', 'Yharnam'], [/^lies of p/, 'gothic', 'Krat'], [/^castlevania/, 'gothic', 'Dracula\'s castle'], [/^vampire (survivors|crawlers)/, 'gothic', 'The Mad Forest'], [/^dark souls (iii|3)/, 'gothic', 'Lothric'], [/^dark souls (ii|2)/, 'ashen', 'Drangleic'], [/^dark souls/, 'ashen', 'Lordran'], [/^demon s souls/, 'ashen', 'Boletaria'], [/^elden ring/, 'ashen', 'The Lands Between'], [/^lords of the fallen/, 'ashen', ''],
  [/^diablo (iii|3)/, 'inferno', 'Sanctuary'], [/^diablo|^torchlight|^halls of torment|^soulstone|^devious dungeon/, 'crypt', ''], [/^doom|^dante s inferno|^metal hellsinger/, 'inferno', 'Hell'], [/^quake/, 'inferno', 'Slipgate Complex'], [/^clair obscur/, 'deco', 'Lumière'], [/^shadow of the beast/, 'crypt', 'Karamoon'],
  [/^elder scrolls v|^skyrim/, 'north', 'Skyrim'], [/^god of war (iii|ii|iii?|ascension)|^god of war (2|3)/, 'marble', 'Mount Olympus'], [/^god of war/, 'north', 'Midgard'], [/^never alone/, 'north', 'Alaska'], [/^game of thrones/, 'castle', 'Westeros'], [/^(middle earth|the lord|lord of the rings|guardians of middle)/, 'castle', 'Mordor'], [/^dragon age/, 'castle', 'Thedas'], [/^hogwarts|^lego harry/, 'castle', 'Hogwarts'], [/^(trine|moss|tunic|ni no kuni|3d dot)/, 'fairytale', ''], [/^golden axe|^soulcalibur|^dragon s crown/, 'castle', ''], [/^shadow of the colossus/, 'marble', 'The Forbidden Lands'], [/^brothers/, 'north', ''],
  [/^final fantasy (vii|7)\b|^crisis core/, 'rig', 'Midgar'], [/^final fantasy (xiii|13)/, 'crystal', 'Cocoon'], [/^final fantasy (x|10)\b/, 'island', 'Spira'], [/^final fantasy (xv\b|15)/, 'desert', 'Lucis'], [/^final fantasy (xvi|16)/, 'crystal', 'Valisthea'], [/^final fantasy (xii|12)/, 'desert', 'Dalmasca'], [/^final fantasy (viii|8)/, 'marble', 'Balamb Garden'], [/^final fantasy tactics/, 'crystal', 'Ivalice'], [/^(world of )?final fantasy|^chrono trigger|^crystal defenders/, 'crystal', ''],
  [/^kingdom hearts melody/, 'stage', ''], [/^kingdom hearts/, 'stained', 'Traverse Town'], [/^dishonored 2/, 'victorian', 'Karnaca'], [/^dishonored/, 'victorian', 'Dunwall'], [/^two point hospital/, 'asylum', 'Two Point County'],
  // history and adventure
  [/^assassin s creed (ii|2)$/, 'florence', 'Florence, 1476'], [/^assassin s creed brotherhood/, 'florence', 'Rome, 1500'], [/^assassin s creed revelations/, 'desert', 'Constantinople, 1511'], [/^assassin s creed (iv|4|black|rogue)/, 'harbour', 'The Caribbean, 1715'], [/^assassin s creed (iii|3)/, 'frontier', 'Boston, 1773'], [/^assassin s creed unity/, 'gothic', 'Paris, 1789'], [/^assassin s creed syndicate/, 'victorian', 'London, 1868'], [/^assassin s creed origins/, 'desert', 'Egypt, 49 BC'], [/^assassin s creed odyssey/, 'marble', 'Greece, 431 BC'], [/^assassin s creed valhalla/, 'north', 'England, 873'], [/^assassin s creed mirage/, 'desert', 'Baghdad, 861'], [/^assassin s creed shadows/, 'japan', 'Japan, 1579'], [/^assassin s creed chronicles china/, 'japan', 'China, 1526'], [/^assassin s creed$/, 'desert', 'The Holy Land, 1191'],
  [/^uncharted 2/, 'north', 'Shambhala, Tibet'], [/^uncharted 3/, 'desert', 'Rub al Khali'], [/^uncharted (4|legacy)/, 'island', 'Libertalia, Madagascar'], [/^uncharted/, 'jungle', 'The lost island'], [/^tomb raider/, 'jungle', ''], [/^prince of persia/, 'desert', 'Persia'], [/^red dead/, 'frontier', 'The American frontier, 1911'], [/^sea of thieves/, 'harbour', 'The Sea of Thieves'], [/^lego pirates|^age of booty|^hook/, 'harbour', 'The Caribbean'], [/^ghost of/, 'japan', 'Tsushima, 1274'], [/^sekiro|^nioh|^okami/, 'japan', ''],
  [/^total war|^age of empires|^rise of nations/, 'castle', ''], [/^(sid meier s )?civilization/, 'marble', ''], [/^tropico/, 'island', 'Tropico'], [/^jurassic|^lego jurassic/, 'jungle', 'Isla Nublar'], [/^ori /, 'forest', 'Nibel'], [/^kena/, 'forest', ''], [/^legend of zelda/, 'forest', 'Hyrule'], [/^split fiction/, 'split', 'Fantasy meets science fiction'], [/^it takes two/, 'forest', ''], [/^pok mon|^pokemon/, 'forest', ''], [/^ghostbusters/, 'city', 'New York City'], [/^back to the future/, 'fifties', 'Hill Valley'], [/^life is strange/, 'office', 'Arcadia Bay'], [/^blue prince/, 'manor', 'Mt. Holly'], [/^maquette|^viewfinder|^humanity|^hue\b|^braid/, 'lab', ''], [/^teslagrad/, 'victorian', ''], [/^scythe/, 'warzone', 'Europa, 1920'],
  // machines, sport and play
  [/^(burnout|need for speed|onrush|driveclub|shift 2|f zero|wipeout|blur|split second|midnight club|ridge racer)/, 'nightrace', ''], [/^(burnout|need for speed|motorstorm|dirt|forza|trackmania|onrush|driveclub|shift 2|f zero|wipeout|trials|modnation|table top racing|hardware rivals)/, 'garage', ''], [/^warhammer 40 000 speed/, 'garage', ''], [/^pc building|^powerwash|^3dmark/, 'garage', ''],
  [/^(rocket league|ssx|super punch|ufc|golf with|dangerous golf|human fall|gang beasts|stumble|fall guys)/, 'stadium', ''], [/^planet coaster|^epic roller|^screamride|^disneyland/, 'stadium', ''],
  [/^(band hero|guitar hero|beatles|singstar|beat saber|gitaroo|michael jackson|sound shapes)/, 'stage', ''],
  [/^(balatro|poker|pure hold|microsoft solitaire|monopoly|prominence)/, 'casino', ''], [/^(peggle|pinball|marvel pinball|mario pinball|kirby s pinball|sonic spinball)/, 'arcade', ''],
  [/^(two point museum|a little to the left|unpacking|game dev|thank goodness|untitled goose|cities skylines|project highrise|simcity|knowledge is power|that s you|buzz|scene it|my name is mayo|south park)/, 'office', ''],
  [/^(arcade paradise|capcom arcade|sega mega|teenage mutant|mighty morphin|tetris|new tetris|virtual boy|ra roulette|achievement of the week|rad 20|bounty hunters|columns|klax|arkanoid|bomberman|super bomberman|lumines|marble madness|altered beast|alex kidd|street fighter|super street|virtua fighter|mortal kombat|killer instinct|ball x pit|shatter|comet crash|magic orbz|geometry)/, 'arcade', ''],
  [/^lego star wars/, 'brick_space', 'A galaxy far, far away'], [/^lego (marvel|city|incredibles)/, 'brick_city', ''], [/^lego/, 'brick', ''],
  [/^(team sonic|sonic racing|sonic (and )?(sega )?all stars|sonic the hedgehog 2|sonic riders)/, 'hills_night', ''],
  [/^(sonic cd|sonic 3|sonic (and )?knuckles|knuckles|sonic mania|sonic adventure 2|sonic the hedgehog megamix|sonic colou?rs|sonic forces)/, 'hills_chemical', ''], [/^sonic/, 'hills', ''],
  [/^(wario|virtual boy wario|super smash|super mario land|super mario bros$)/, 'kingdom_under', ''], [/^(super mario|mario|captain toad|yoshi)/, 'kingdom', ''],
  [/^(sackboy|noby|concrete genie)/, 'craft_felt', ''], [/^(littlebigplanet|plucky|tearaway)/, 'craft', ''],
  [/^(astro|playroom|welcome park)/, 'robots', ''], [/^(donkey kong|diddy kong)/, 'jungle', ''],
  [/^(rayman|castle of illusion|aladdin|kirby|rush a disney)/, 'storybook', ''],
  [/^(my friend peppa|my little pony|plants vs|worms|rabbids|chip n dale|captain planet|kid klown|overcooked|wobbly|flight control|kuru kuru|pid$|townscaper|playstation all stars|sly \d|avatar island|taco master|simpsons|super meat)/, 'toybox', ''],
];

// Genres and tags, strongest first. Each needs its word in the RAWG tags, or in the Wikidata or RAWG genres.
const HINTS = [
  [/steampunk/, 'victorian'], [/cyberpunk/, 'neon'], [/post ?-?apocalyptic|zombies/, 'wasteland'], [/lovecraft|gothic|vampire/, 'gothic'], [/western\b/, 'frontier'], [/pirates|naval/, 'harbour'],
  [/ninja|samurai|feudal japan/, 'japan'], [/viking|norse/, 'north'], [/mytholog|ancient|rome|greek/, 'marble'], [/world-war|military|^war\b|\bwar$/, 'warzone'], [/superhero/, 'skyline'], [/noir|detective|crime|heist/, 'city'],
  [/space.*horror|horror.*space/, 'derelict'], [/survival-horror|survival horror|psychological-horror|psychological horror/, 'asylum'], [/\bhorror/, 'manor'], [/demons|\bhell/, 'inferno'], [/dark-fantasy|dark fantasy|souls-?like|dungeon-crawler|dungeon crawl/, 'crypt'],
  [/\bspace\b|spaceship/, 'starship'], [/sci-fi|science fiction|futuristic|robots|mechs/, 'starship'], [/medieval|dragons|magic|\bfantasy/, 'castle'], [/historical/, 'florence'], [/jungle|dinosaurs|parkour/, 'jungle'],
  [/racing|driving|vehicular/, 'garage'], [/music|rhythm/, 'stage'], [/(?<!steam-trading-)\bcards?\b|\bpoker|\bgambling|\bboard\b/, 'casino'], [/fighting|beat-em-up|shoot-em-up|arcade|pinball/, 'arcade'], [/sport|football|golf|party/, 'stadium'],
  [/city-builder|management|simulation/, 'office'], [/puzzle/, 'lab'], [/cute|family|cartoon|platform/, 'toybox'], [/shooter/, 'bunker'], [/role-playing|rpg/, 'castle'], [/strategy/, 'bunker'], [/adventure/, 'jungle'],
];
// Galleries that should look bright and playful, not worn.
const BRIGHT = new Set(['toybox', 'stadium', 'arcade', 'lab', 'office', 'stage', 'casino', 'skyline', 'starship', 'florence', 'marble', 'forest']);

const plain = s => String(s).toLowerCase().replace(/[™®©]/g, '').replace(/ⅻ/g, 'xii').replace(/[ⅲ]/g, 'iii').replace(/[ⅱ]/g, 'ii').replace(/δ/g, 'delta').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');
let file = null, own = null, found = {}, queue = [], running = false, done = 0;
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
function init(CACHE, DATA) { file = path.join(CACHE, 'themes.json'); own = path.join(DATA, 'themes.json'); found = read(file, {}); }
const save = () => { try { fs.writeFileSync(file, JSON.stringify(found)); } catch {} };

function series(title) {
  const t = plain(title).replace(/^hack /, '');
  const hit = SERIES.find(([re]) => re.test(t));
  return hit ? { world: hit[1], place: hit[2] } : null;
}
function fromFacts(f) {
  if (!f || f.none) return null;
  const words = [...(f.tags || []), ...(f.genres || [])].map(w => String(w).toLowerCase());
  const all = words.join(' ');
  for (const [re, world] of HINTS) if (words.some(w => re.test(w)) || (/\.\*/.test(re.source) && re.test(all))) return { world };
  return null;
}
// A setting is only worth a sign if it is one or two places, not a list of every stop on the way.
const placeOf = f => f && f.places && f.places.length && f.places.length <= 2 ? f.places.join(', ') : '';

function themeOf(g, mine) {
  const fix = mine[g.title] || mine[plain(g.title)] || {};
  const f = found[plain(g.title)], s = series(g.title), t = fromFacts(f);
  const retro = !/^(ps|xbox|steam|pc)/i.test(g.platform || '');
  const name = WORLDS.includes(fix.world) || LOOKS.includes(fix.world) || Object.hasOwn(REALMS, fix.world) ? fix.world : s ? s.world : t ? t.world : retro ? 'arcade' : 'office';
  const place = typeof fix.place === 'string' ? fix.place : (s && s.place) || placeOf(f) || '';
  const look = LOOKS.includes(name) || Object.hasOwn(REALMS, name) ? name : undefined, world = REALMS[name] || (look ? 'toybox' : name);
  return { world, look, place: place.slice(0, 60), bright: BRIGHT.has(world), by: fix.world ? 'you' : s ? 'series' : t ? 'tags' : 'guess' };
}

/* ---- looking games up, only for titles nobody has chosen a world for ---- */
const UA = { 'user-agent': 'TrophyMuseum/1.0', accept: 'application/json' };
async function json(u) {
  const r = await fetch(u, { signal: AbortSignal.timeout(20000), headers: UA });
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json();
}
const variants = t => {
  const a = t.replace(/[™®©]/g, '').replace(/’/g, "'").trim(), b = a.toLowerCase().replace(/(^|[\s:(-])([a-z])/g, (m, p, c) => p + c.toUpperCase());
  return [...new Set([a, b, b.replace(/ (Of|The|And|In|To|A|For|On) /g, m => m.toLowerCase())])];
};
async function wikidata(titles) {
  const by = {}; for (const t of titles) for (const v of variants(t)) by[v] = plain(t);
  const q = 'SELECT ?t (GROUP_CONCAT(DISTINCT ?gl;separator="|") AS ?genre) (GROUP_CONCAT(DISTINCT ?pl;separator="|") AS ?place) WHERE{VALUES ?t {' + Object.keys(by).map(s => JSON.stringify(s) + '@en').join(' ') +
    '} ?g rdfs:label ?t; wdt:P31 wd:Q7889. OPTIONAL{?g wdt:P136 ?a. ?a rdfs:label ?gl. FILTER(lang(?gl)="en")} OPTIONAL{?g wdt:P840 ?b. ?b rdfs:label ?pl. FILTER(lang(?pl)="en")}} GROUP BY ?t';
  const d = await json('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q));
  const out = {}, list = x => x && x.value ? x.value.split('|').filter(Boolean) : [];
  for (const b of d.results.bindings) { const k = by[b.t.value]; if (k) out[k] = { genres: list(b.genre), places: list(b.place) }; }
  return out;
}
async function rawg(title) {
  const u = new URL((process.env.RAWG_BASE || 'https://api.rawg.io/api/') + 'games');
  u.searchParams.set('key', process.env.RAWG_KEY); u.searchParams.set('search', title.replace(/[™®©]/g, '')); u.searchParams.set('search_precise', 'true'); u.searchParams.set('page_size', '6');
  const rs = (await json(u)).results || [], n = plain(title);
  const hit = rs.find(r => plain(r.name) === n) || rs.find(r => { const m = plain(r.name); return m && (m.startsWith(n + ' ') || n.startsWith(m + ' ')); });
  return hit ? { tags: (hit.tags || []).filter(t => !t.language || t.language === 'eng').map(t => t.slug), genres: (hit.genres || []).map(x => x.name) } : null;
}
async function run() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const part = queue.splice(0, 50); let facts = {}, reached = true;
      try { facts = await wikidata(part); } catch (e) { reached = false; console.log('Themes: Wikidata:', e.message); }
      for (const t of part) {
        const k = plain(t), f = { ...(facts[k] || {}) };
        if (process.env.RAWG_KEY) {
          try { const r = await rawg(t); if (r) { f.tags = r.tags; f.genres = [...(f.genres || []), ...r.genres]; } } catch (e) { reached = false; if (/http 40[13]/.test(e.message)) { console.log('Themes: RAWG rejected the key'); queue = []; break; } }
          await new Promise(z => setTimeout(z, 260));
        }
        done++;
        if (f.genres || f.tags) found[k] = { ...f, t: Date.now() }; else if (reached) found[k] = { none: 1, t: Date.now() };
      }
      save();
    }
  } finally { running = false; }
}

/** Every game of a museum: { <game id>: { world, place, bright, by } }. Unknown games are looked up in the background. */
function forLibrary(lib) {
  const mine = {}; for (const [k, v] of Object.entries(read(own, {}))) if (v && typeof v === 'object') { mine[k] = v; mine[plain(k)] = v; }
  const games = {}, ask = new Set();
  for (const g of lib.games || []) {
    games[g.id] = themeOf(g, mine);
    const f = found[plain(g.title)], old = f && f.none && Date.now() - f.t > 30 * 864e5;
    if (games[g.id].by !== 'you' && games[g.id].by !== 'series' && (!f || old)) ask.add(g.title);
  }
  const waiting = new Set(queue.map(plain));
  for (const t of ask) if (!waiting.has(plain(t))) queue.push(t);
  if (queue.length) run().catch(e => console.log('Themes:', e.message));
  return { games, looking: queue.length + (running ? 1 : 0) };
}
module.exports = { init, forLibrary, series, WORLDS, LOOKS, REALMS, status: () => ({ queued: queue.length, running, done, cached: Object.keys(found).length }) };
