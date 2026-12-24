TROPHY & ACHIEVEMENT HALLS - YOUR OWN MUSIC
==============================
Drop audio files (mp3, m4a, ogg, wav, flac, opus, aac) in this folder. Reload the museum
(or switch back to its browser tab) and they are picked up. Without files, each gallery
plays its own quiet generated music.

HOW NAMES ARE MATCHED (loose on purpose)
- A file or folder name matches every game whose title contains all of its words.
  Case, punctuation, accents and Roman numerals do not matter.
    "Assassins Creed.mp3"  ->  plays in every Assassin's Creed gallery
    "Assassins Creed 2.mp3"  ->  only the game with a 2 in its title
- The most specific name wins. "Assassins Creed Odyssey.mp3" beats "Assassins Creed.mp3"
  inside the Odyssey gallery; the other Assassin's Creed games keep the general one.
- A FOLDER is a playlist. Put several tunes in "Assassins Creed/" and they play one after
  another, then repeat. Walking between two Assassin's Creed galleries does not restart
  the music, and leaving and coming back resumes the same tune.
- Flat files ending in a small number ("Assassins Creed 1.mp3", "... 2.mp3") count as
  tracks of one playlist for games whose title has no such number.
- Words like theme, soundtrack, ost, music, main, track are ignored.

SPECIAL NAMES (file or folder)
- "Hall of Platinums"  music for the Hall of Platinums (replaces the ethereal music)
- "Wall of Shame"      music for the Wall of Shame
- "Atrium"             music for the central atrium
- "Default"            plays in any gallery that has no match
