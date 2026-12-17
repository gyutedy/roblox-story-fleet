# Frame check brief: "In this town every mom wakes up at 6:66" (Roblox-style horror short, 56 s, 30 fps, 1680 frames)

You are the CHECKING AGENT. Look at EVERY frame. The contact sheets in `check/` cover all 1680 frames in order. Each sheet holds 30 consecutive frames, and every tile is labelled with its frame number. Do not sample. Open every sheet. Zoom into a frame (the full-size PNG is in `preview/f_XXXX.png`) whenever something looks off.

Report every problem as: `frame range | shot | category | what is wrong (precise) | how to fix (concrete)`.
Categories:
- **CLIP**: body parts passing through walls, furniture, blanket, other characters or the camera; hands inside heads; feet below the floor or floating.
- **POSE**: broken or unnatural poses (twisted limbs, arms in the torso, stiff T-pose, sliding feet, a jerky pop between two frames).
- **FACE**: the expression doesn't match the line or the moment (see the timeline), the face sticker is cut off, misplaced, or pokes below the chin or off the head.
- **DETAIL**: empty or bare areas such as blank walls, empty floors, plain boxes that read as unfinished, or missing props a real room or street would have. List exactly what to add and where.
- **CAMERA**: bad framing (subject cut off, a head covering the frame, the camera inside or behind an object, tilted horizon), a shot that doesn't show what the line says.
- **LIGHT**: too dark to read, blown out, flicker between frames, a colour cast that hides faces.
- **CONTINUITY**: a character or prop that changes or jumps between shots, wrong clock digits.

## Characters
- **Benny:** narrator kid, orange hoodie, golden hair.
- **Max:** older brother, teal hoodie, black hair.
- **Mom:** pink bathrobe, long brown hair.
- **The other moms:** the same pink robe, various hair colours.

All faces are classic Roblox faces swapped like stickers. The names used are smile, happy, angry, gritted, smug, nervous, scared, shocked, sad, cry, dizzy, evil, silly and sleepy.

## Timeline (seconds; frame = seconds x 30). Each entry gives what the voice says, then what must be on screen.
- **A 0-3.6** "In this town, every mom wakes up at exactly 6:66 AM."
  Dawn street, establishing shot. The bank sign shows 6:66.
- **B 3.6-7.0** "You've never seen that time on a clock? It only exists here."
  The red digital clock on the nightstand reads 6:66.
- **C 7.0-9.7** "For 66 seconds every mom in town makes breakfast."
  Mom flips pancakes, then turns her head to the camera with a frozen smile.
- **D 9.7-12.2** "Same pan, same smile, same song."
  Camera glides past the neighbours' lit kitchen windows. Moms cook in perfect sync and smile.
- **E 12.2-16.9** "And the rule is simple: kids stay asleep, no matter what you hear."
  Benny is asleep in bed at night. Face: sleepy.
- **F 16.9-19.1** "My brother Max says it's just a weird mom thing."
  Max is on the couch with a controller. He looks at the camera, smug, and shrugs.
- **G 19.1-23.9** "So last night I didn't sleep. I wanted to see it."
  Benny sits up in bed. Face: nervous, then looking at the clock, then determined.
- **H 23.9-27.6** "6:64... 6:65... 6:66."
  Clock close-up. The digits change on the words. The red glow grows.
- **I 27.6-30.8** "Mom's door opened. She walked past me, humming."
  Hallway. Benny peeks out of his door, scared. Mom's door swings open, and she walks toward the camera, past him, smiling.
- **J 30.8-32.4** "But she never blinked."
  Close-up of Mom walking. Unblinking smile.
- **K 32.4-34.0** "I looked outside."
  Benny at the living-room window, seen from behind.
- **L 34.0-38.3** "Every mom on the street was standing on the lawn, staring at the sky."
  The view through the window: about 8 moms with their backs to us, heads tilted up at the red sky.
- **M 38.3-41.4** "Then all at once they turned around and looked at me."
  The moms' heads drop at 38.5 and their bodies whip around at 40.4. The camera pushes in.
- **N 41.4-43.3** "...looked at me."
  Benny's face through the window, scared then shocked. Mom appears behind him, out of focus.
- **O 43.3-47.6** "Mom put her hand on my shoulder and whispered: you're not supposed to be awake."
  Her hand lands on his shoulder. Benny slowly turns his head. Her face changes from smile to evil at 46.0, with a red tint.
- **P 47.6-49.4** "I turned to run back to my room."
  Benny runs down the hallway toward the camera, scared.
- **Q 49.4-53.0** "...and I was still in my bed."
  Benny stops in his doorway, shocked. Another Benny is asleep in the bed. The camera pushes toward the bed.
- **R 53.0-56.0** "...sleeping." (horror ending)
  Close-up of the sleeping Benny. At 54.45 his face snaps to evil, with a red flash. Black from 55.35.

## Output
Write the full findings to `check/REPORT.md`, grouped by shot, worst first. At the top, give a count per category and the 10 most important fixes.
