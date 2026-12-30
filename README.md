# Trophy & Achievement Halls

Walk around a 3D museum of your own PlayStation trophies and Steam, Xbox and RetroAchievements achievements.

**Two museums in one program.** Choose when it starts, and change your mind at any time from the menu:
- **The Plaza:** a hall of its own for PlayStation, Steam, Xbox and RetroAchievements, round a plaza in the city.
- **The Ring** (new in 2.0): all your games in one round building, sorted by what they are about, with a courtyard in the middle and Perfection Hall, for your finished games, underneath. It grows as your collection does.

Both use the same accounts and show the same games.

## [⬇ Download for Windows](https://github.com/andusro5-sketch/trophy-achievement-halls-public/releases/latest/download/Trophy.and.Achievement.Halls.exe)

1. **Download** the program with the link above. It is one file, with nothing to install.
2. **Double-click it.** Windows may say it "protected your PC", because the program is not signed. Click **More info**, then **Run anyway**.
3. **Fill in one account.** The welcome screen shows where to find each code or key.
4. **Walk in.** Your museum opens as soon as your games have arrived. A big PlayStation library can take a while.

Needs Windows 10 or 11 and a reasonably modern graphics card. Press **H** inside for the keys, and **P** to add or change accounts. **C** is a camera: fly about, zoom and save a picture to your Pictures folder.

**Updates:** when a newer version is out, the museum says so on the starting screen and on the plaza. Press **U** and it updates itself and starts again. Your accounts and games are kept.

## [⬇ Download for Android](https://github.com/andusro5-sketch/trophy-achievement-halls-public/releases/latest/download/Trophy.Halls.apk) (first public test)

The same museum with lighter graphics, held sideways. It is new, so expect a rough edge or two. The Plaza has been tried on one phone so far, a Pixel 9 Pro. The Ring has only been tested on a PC with a phone's settings, so please report anything odd.

1. **Download** the app on your phone with the link above and open the file.
2. Android asks whether your browser may install apps, because this one is not from the Play Store. Allow it, then press **Install**.
3. **Fill in one account**, or have a look round the creator's museum first.

**Updates:** when a newer version is out, the museum says so on the starting screen and on the plaza. Tap the message: it downloads the new version, and Android asks whether to install it. The first time, Android also wants you to allow the museum to install apps. Your accounts and settings are kept. (Version 1.45 could not do this yet: download the newer one here and install it over the old one.)

## Something wrong?
Open the menu, choose **Help** and then **Report a problem**. After a crash, the museum offers it by itself at the next start. You can write what happened, and you need no account. The report goes privately to me: your PC or phone model, the version, settings, speed, and what went wrong. It holds no account names, folders or keys, you see all of it first, and nothing is sent until you press **Send report**. It travels through Cloudflare, whose technical log may keep your internet address for a few days.

**Speed test**, under **Graphics** in the menu, takes a minute or two and ends with a report you can send the same way.

## Themed galleries
Press **G** to dress every gallery as its game's world: dungeons, starships, neon cities, haunted manors and more. It is off until you switch it on, and asks more of your graphics card. To find out what an unfamiliar game is about, the museum looks its title up on Wikidata, and on RAWG if you added a key.

## Use your own models
Press **P**, then **Models**, to use your own 3D models for the trophies. Pick any `.glb` file: it is made to fit, and you can turn it if it faces the wrong way.

You can also put files in the `mods` folder next to the program yourself. **Open the mods folder** makes it, with a note inside that lists the names to use. Updates leave it alone. Check a model's licence before you share it.

**Your details stay on your PC.** Names and keys are kept in `%APPDATA%\Godot\app_userdata\Trophy & Achievement Halls\server\my-settings.txt` and are only used to ask PlayStation, Steam, OpenXBL or RetroAchievements for your games. Never share that file. To remove everything, delete that `Trophy & Achievement Halls` folder and the program.

## About me
Hi, I'm Andy! I'm a lifelong gamer with 99 platinum trophies, and I got tired of them just sitting in a list. So I'm building a free 3D museum you can walk around, filled with your own achievements.

It's free to download. If it makes you smile, a coffee helps me keep adding to it. Thank you!

### [☕ Buy me a coffee](https://buymeacoffee.com/andusro)

*An unofficial fan project, not connected with Sony, Valve, Microsoft or RetroAchievements.*

[All versions](https://github.com/andusro5-sketch/trophy-achievement-halls-public/releases) · [Licences](LICENSES.txt)

---

# The browser version
The rest of this page is about the original version, which runs in a web browser and needs Node.js.

A walkable 3D museum of your PlayStation trophies and Steam, Xbox and RetroAchievements achievements: a plaza with a hall for each.

## About this public copy
This copy contains only original code and designs. To keep it free of anything that belongs to someone else, it leaves out:
- **Console and building 3D models** (`models/*.glb`). The halls use simple stand-in buildings and stand-in console shapes instead. Drop your own `.glb` files into `models/` (see `models/README.txt`) and they are used automatically. Check each model's licence.
- **Console and platform logos** (`public/logos/`). Hall posters show neon lettering with the system name instead; add your own `<key>.png` files there to use logos.
- **Any trophy data.** Build your own museum from the start screen with your PSN, Steam, Xbox or RetroAchievements account. Game art is fetched for you when the museum runs.
Names such as PlayStation, Xbox, Steam and RetroAchievements belong to their owners and are used only to describe what the museum works with.


Needs Node 18 or newer. No installs, no dependencies.

    node server.js        (or double-click start.bat on Windows)
    open http://localhost:3000

## What loads from the net
- Trophy icons: proxied from exophase / PSN through /img (cached in cache/)
- Game cover and wall art: looked up per game by /api/art (`covers.js`: Steam, then Wikipedia; only the right game's own cover counts), cached 60 days
- Library: data/snapshot.json by default (your current 5 games, no token needed)

## Live PSN data (optional, untested)
1. Sign in at https://www.playstation.com
2. In the same browser open https://ca.account.sony.com/api/v1/ssocookie and copy the npsso value
3. Set it locally only: `set NPSSO=...` (Windows) or `NPSSO=... node server.js`
   Never paste it into chat or commit it. Optional: MAX_GAMES (default 2000), PSN_NAME.
If the PSN call fails the server falls back to the snapshot and logs why.

## Wings
data/layout.json maps a game title to "E" or "W" to put it in the east/west wing off the first junction room.

## Known limits
- The art lookup and PSN code were written without network access to test them, so expect to adjust selectors if Steam or the Store change shape. Server console logs each lookup.
- Games with no art found show the procedural poster instead.

## The halls
Open http://localhost:3000/ (start.bat does this for you). You arrive on a plaza with four buildings: the PlayStation trophy museum, and the Steam, Xbox and RetroAchievements halls. Each hall is a multi-floor building with free-standing wall rows and round booths, plinths on both faces, and lifts and stairs around a central atrium.

## Building your own museum
1. Double-click `start.bat` (needs Node 18+). Your browser opens the museum.
2. Enter your PSN ID and your access code (NPSSO): sign in at playstation.com, open https://ca.account.sony.com/api/v1/ssocookie and copy the code after "npsso". It is used only in memory while building and is never saved.
3. Press Build. The museum reads your trophies straight from Sony. Big libraries take a while (Sony rate-limits requests; the screen shows progress and pauses automatically). It is resumable: if it stops, build again and finished games are reused.
4. The result is saved in `data/users/`, so next time it opens instantly. "Change player" switches between saved museums.
5. Optional: "Preload art" caches all trophy icons for smooth walking.

The code expires after about two months; just fetch a new one.

## Tower layout
The museum is now a multi-floor tower sized to your collection (roughly a cube). Each floor holds four districts around an open central atrium with a zig-zag glass-sided staircase and two all-glass cylindrical lifts. Walk onto a lift pad and pick a floor from the panel; the lift also comes to you when you approach. The minimap shows the current floor.

## Sound
Sound is generated in the browser (Web Audio), with no files needed: footsteps that change with the surface, reverb that follows the space (atrium, hall), lift hum and chimes, a chime for each trophy tier when you inspect one, and quiet generative music for every gallery (each floor has its own key). The Hall of Platinums has a 40 m hallway (about a ten second walk) during which the gallery music fades into ethereal music; inside, every platinum you pass plays a note and the giant platinum hums.

To use your own music, drop audio files or folders into the `music` folder (see `music/README.txt`). Names are matched loosely to game titles, so one file or folder called "Assassins Creed" plays in every Assassin's Creed gallery, and a folder with several tunes cycles through them. Special names: "Hall of Platinums", "Wall of Shame", "Atrium", "Default". Use the Sound button and slider in the toolbar to mute or change the volume.

## Floors, wayfinding and stats (new)
- Each platform starts on its own floor: PS3 + Vita at the bottom, then PS4, then PS5; a "Roof garden" on top holds six stat boards (overview, per-year, earning heat map, streaks and records, this year, rarest or latest trophies).
- Floor signs hang at the atrium edge on every level; the tower diagram on the left jumps to any floor; lifts and the Directory show floor names.
- Stairs use two side-by-side lanes with a landing between flights, so you never walk under the next flight.
- Square glass-railed holes in the floor along both arms give views to the floor below (not on the roof).
- Directory: filter (platform, platinum, completed, in progress), "Recently played" sort, "Surprise me", "Next unfinished".
- Rarity: `psn.js` now stores `rate` per trophy. Rebuild with your NPSSO to get the "Rarest trophies" board (until then it shows your latest trophies).

## Console plinths and real models
Each floor sign has plinths beside it (PS3/Slim/Super Slim/Vita/Vita Slim; PS4/Slim/Pro; PS5/Digital/Slim/Pro). They start as built-in stand-in shapes; to use real 3D models drop `.glb` files into `./models` (see `models/README.txt` for names and tips) and reload.
Console photos: PS3, PS3 Slim, PS3 Super Slim, Vita, Vita Slim, PS4, PS4 Pro and PS5 load from Wikimedia Commons through the image proxy (like trophy art). Your own photos in ./models override them.


## PlayStation VR floor
Games on the PS4/PS5 lists that are VR-only (PSVR / PSVR2) are tagged by name (vr.js, from the Wikipedia PSVR and PSVR2 lists) and get their own "PS VR" floor with PSVR and PSVR2 plinths. Flat games with an optional VR mode (Skyrim, Resident Evil 7, Rez...) stay on their normal floor. Correct any mistake in data/vr.json:
  { "include": ["Some Game"], "exclude": ["Moss"] }
The directory has a "PS VR" filter. Drop psvr.glb / psvr2.glb in ./models to change the headset models.


Sharing with a friend: send them this whole folder and point them at FRIENDS-START-HERE.md.

## Performance and sound (round two)
- **Quality** (Low/Medium/High) now also scales draw distance (60% / 85% / 110% of the default) and the distance console models are drawn at. Low skips console models over 4 MB (they keep their stand-ins).
- **Automatic resolution scaling:** if the frame rate stays under ~30 fps the picture is rendered at a lower resolution (down to 60%) and recovers when the machine keeps up.
- Console models load nearest-floor first, one at a time, so the museum is usable while they stream in.
- **Sound:** the nearest neighbouring gallery's music now leaks through the glass, muffled, getting clearer as you approach its wall. Each floor group has its own faint "air" layer (warmer low on PS3 floors, brighter higher up); none in the Hall of Platinums.

## The grounds and the building (stage 1)
You now start at the gate. A gently curving avenue (hedges, terraced lawns, lamps) leads to a plaza with a fountain and a giant platinum trophy, then the glass-and-steel portal. The doors slide open as you approach. The building is a stack of consoles: black PS3 slab, blue-lit PS4 slab, white PS5 slab, VR visor on top. Press T to jump the time of day (dawn, noon, dusk, night); it also drifts on its own. A stylised PS2 stands in the grounds as a landmark. Reserved plots for the Steam, Xbox and RetroAchievements buildings are still to come.

The giant PS2 beside the plaza is `models/ps2-tower.glb`, made from your OBJ and textures (stood on its side). Colours are baked per vertex, so the small PS2 logo is blurred; swap in your own `ps2-tower.glb` to change it.

## Plots, garden and walk of fame
From the plaza a paved path runs west and east. West: a court with the giant PS2, then the **Steam** plot and the **RetroAchievements** plot. East: the **Console Garden** (your console models, 5x size, on plinths) then the **Xbox** plot. The three plots are empty pads with signs and corner pylons, ready for their buildings.

Platinum plaques (game, date) are set into every path. The oldest platinum is at the fountain; they continue along the plaza, down the avenue, then the west and east paths.

## RetroAchievements
1. Create `data/ra.json` on your machine: `{"user":"<your username>","key":"<your web API key>"}` (log in at retroachievements.org > Settings > Applications > Web API Key). Never share or zip this file.
Or skip the file: type the RA username and key on the start screen next to your PSN ID (both optional; neither is saved).
2. Command line: run `node ra.js` — it writes `data/users/retro-<your username>.json` (one game per set; "Mastered" shows as Platinum; points map to Bronze/Silver/Gold).
3. Pick that player in the museum. (Tested against a mock API only; the first real run may need small field fixes.)

## RetroAchievements building
The whole building is now a giant arcade cabinet (`models/arcade-cabinet.glb`, converted from the supplied USDZ, by Lluc Guardiola, CC-BY-NC 4.0 via Sketchfab), with the door at its base. Its credit must stay if the museum is shared.
The far-west plot is now a stacked-retro-console building (NES, SNES, Genesis and Atari tiers, a giant cartridge with a pixel invader on top). The path leads to its front door. It is exterior only for now; there is no interior yet.

## Start screen memory
Your PSN ID and RetroAchievements username are remembered in the browser and pre-filled next time (Change player no longer blanks them). The access code and API key are never stored: leave them empty to open a museum that is already built, and only paste them when you want to refresh it.

## Steam
1. Get a Web API key at https://steamcommunity.com/dev/apikey (any domain name works).
2. In Steam, set Privacy > Game details to Public.
3. On the start screen, fill in the Steam section (Steam ID or profile name, plus the key) and press Build, or run `node steam.js` with `data/steam.json` = `{"id":"7656...","key":"..."}` (keep that file private).
Games you have played and unlocked at least one achievement in become galleries. Rarity sets the tier (under 10% Gold, under 30% Silver, otherwise Bronze); every achievement unlocked = Platinum. Walk into the Steam building's door (the far west plot) to open it; leaving puts you back at its forecourt.

## Xbox (OpenXBL)
On the start screen add your gamertag and an OpenXBL key (get one free at xbl.io after signing in with your Microsoft account). The key is used for the import only and is never saved; only the gamertag is remembered. Everything downloaded is cached in `data/cache/xbox/` (gamertag lookups kept, achievement lists 6 hours, each game refetched only when its progress changes), because the free tier is rate limited. If the limit is hit the import stops and keeps what it has; press Build again later and it continues from the cache. Tiers come from rarity (or gamerscore when rarity is missing); a game with every achievement earned becomes a Platinum. The Xbox plot is the giant Series X on the east side of the courtyard; its door opens the Xbox hall (one floor, same rules as the Retro hall). The Series X model is `models/xbox-series-x.glb`, converted from the supplied FBX.

## Hall interiors
Each visitor hall has its own theme. **Steam**: slate-blue walls and steel, Steam-blue glow trim, a slate panel floor with hex grilles and a piston emblem. **Xbox**: matte green-black walls with green trim, a circuit-board floor with vent panels and a ring emblem. **Retro**: an arcade at night, with dark indigo walls, neon trim and a carpet of classic game icons. The PlayStation museum keeps its own look. Colours live in `IVP()` and each hall's `HALLCFG` block, and the floors in `xboxFloor()`, `retroFloor()` and `steamFloor()` in `public/grand2.html`.

## Layout note
The Steam building is a gate across the north end of the plaza, directly opposite the PlayStation museum: the approach avenue runs through the arch, and the Steam door is on the left wing, facing the fountain. RetroAchievements (west) and Xbox (east) stay on the side path. All three buildings are solid; you enter only through their doors.

## System logos
Posters in the Steam, Xbox and Retro halls use the images in `public/logos/` (steam, xbox, snes, nes, ps1, gb, gbc, gba, sms, sat, dc, psp, n64, gc, md, ps2, ps3, ps4, ps5, vita). Systems without a logo get neon lettering with the system name. To add one, drop `<key>.png` in that folder and add its key to `sysLoad()` and a name match to `sysKey()` in `public/grand2.html`.

## Score boards
Galleries in all four halls show a board with the game's Metacritic score (or GameRankings for older games), developer and
release date. If the score belongs to another version of the game, the board says so. The Windows program has a list of scores
built in, and looks for a newer one when it starts. The list comes from [Wikipedia](https://en.wikipedia.org)
([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)) and [Wikidata](https://www.wikidata.org) (CC0).

With a free [RAWG](https://rawg.io/apidocs) key the museum uses RAWG's scores first, which also covers more games. Fill it in on
the Scores page of the program, or put `RAWG_KEY=yourkey` in `my-settings.txt` (never share that file). Each game is looked up
once, in the background, and kept in `cache/rawg.json`. With a large collection that takes about ten minutes; open the hall
again to see the new boards.

## The Ring in VR
On Windows, **Enter The Ring in VR** on the starting screen opens the museum again in a headset that is connected to the PC. A Quest needs Meta's app for the PC, or Steam Link with SteamVR; other headsets need SteamVR. This is new and has not been tried in every headset, so please report anything odd. The Plaza is for the screen only.

## Friends' museums
**Friends' museums** in the menu saves your museum as one file to send to a friend, and opens the file a friend has sent you. The file holds games, trophies, the addresses of pictures and the name over the door, and the dates unless you leave them out. It never holds keys or account names. A loaded museum is only a visit: your own stays as it is.

## The creator's museum
The Windows program comes with a copy of the creator's halls to walk through. When it starts, it looks for a newer copy at
[trophy-museum-live](https://github.com/andusro5-sketch/trophy-museum-live). It only reads there and never sends anything.

## Hosting it for yourself and friends (NAS or headless mini PC)
The museum is one Node program (Node 18 or newer, no packages to install). Run it on an always-on machine and
anyone who can reach it just opens the address in a browser and enters their own PSN ID and access code
(or Steam / Xbox / RetroAchievements details) on the start screen. Nobody needs a copy of the program.

- **Mini PC:** install Node, copy this folder over, run `node server.js` (set `PORT=3000` if you like).
  To keep it running, use a systemd service or `pm2 start server.js`.
- **QNAP NAS:** in Container Station, create an application from the included `docker-compose.yml`
  (or `docker build -t trophy-achievement-halls .` then run it with ports 3000:3000 and the `data` and `cache` folders mounted).
- **Reaching it:** on your home network use `http://<nas-or-pc-ip>:3000`. For friends outside the house, put it
  behind something that gives HTTPS, for example Tailscale (private, easiest), a Cloudflare Tunnel, or a reverse proxy
  with a certificate. Do not just forward port 3000 on your router.

Security notes: there is no password on the site itself, so anyone who can reach the address can open the museums
stored on it. The PSN access code travels from the visitor's browser to your server, so use HTTPS for anyone off your
own network. Access codes and API keys are not saved by the server, only the museum data it builds from them.


## Your names and keys (my-settings.txt)
`my-settings.txt` is created in this folder the first time the museum runs, with a blank entry for everything it can use. Everything in it is optional.

- **Start screen:** fill in the accounts you have and tick **Skip** for the rest. One account is enough to get in.
- **Adding one later:** open `my-settings.txt` in Notepad, fill in that account's two lines, save, and refresh the museum page. The new hall is built in the background while you walk around. The entries under EXTRAS (posters and lights) need a restart instead.
- **Updating:** if a newer version can use more settings, the missing entries are added to the end of your file. What you have typed is never changed.

Keys typed on the start screen are used once and not saved; keys in `my-settings.txt` stay on your computer. To share the program, leave `my-settings.txt` out. Never send that file to anyone.

## Lights that follow you (OpenRGB, optional)
Start OpenRGB, open its SDK Server tab and press Start Server. Then add this line to my-settings.txt:
`OPENRGB_PATH=C:\Program Files\OpenRGB\OpenRGB.exe` (use your own path). Walking into a building changes your lights:
PlayStation blue, Xbox green, Steam steel-blue, RetroAchievements amber, outside white.
To change a colour add a line such as `RGB_XBOX=00FF40` (hex, no #). Leave OPENRGB_PATH out and nothing happens.

Only fans changed? Static colour only reaches some devices. Instead save one OpenRGB profile per building (Profiles bar, Save Profile), then add lines to my-settings.txt using the profile names, for example:
`RGB_PS_PROFILE=Museum PlayStation`, `RGB_XBOX_PROFILE=Museum Xbox`, `RGB_STEAM_PROFILE=Museum Steam`, `RGB_RETRO_PROFILE=Museum Retro`, `RGB_OUTSIDE_PROFILE=Museum Outside`.
A building with a profile line loads that profile; the others fall back to the plain colour.
