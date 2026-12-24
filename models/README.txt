CONSOLE MODELS
Drop binary glTF (.glb) files in this folder and restart nothing - just reload the museum.
Name them (case, dashes, spaces and underscores don't matter):
  ps3  ps3-slim  ps3-super-slim  psvita  psvita-slim
  ps4  ps4-slim  ps4-pro
  ps5  ps5-digital  ps5-slim  ps5-pro
Each model is scaled to about 0.9 m, stood on its plinth and given its colours (including texture colours).
Front of the model should face +Z (the usual glTF front). If one faces the wrong way, add models.json:
  { "ps5": { "yaw": 90, "scale": 1.1 } }     (yaw in degrees)
Tips: keep each model under ~100k triangles; Draco/meshopt-compressed files are not supported
(export as plain .glb). Check each model's licence (CC0 / CC-BY are fine for personal use; keep any attribution).
Consoles without a file keep the built-in stand-in shapes.

PHOTOS
You can also drop a photo (.png/.jpg/.webp) with the same names (ps3.jpg, ps4-pro.png, ...). It is shown on a card on the plinth.
Order of preference per console: .glb model, then your photo, then a built-in Wikimedia Commons photo, then the stand-in shape.

INCLUDED MODELS
None in this public copy: the halls use stand-in buildings and consoles until you add your own .glb files.
