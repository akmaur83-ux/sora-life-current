# Platinum welcome film (Blender)

The film behind `src/components/MemberWelcomeFilm.jsx` (owner, 2026-12-21): a navy leather box with champagne-gold
trim on white marble; the lid opens on wine satin and the Platinum card rises out to face the member.

- `build_box.py OUT.blend` builds the scene with bpy 5.3 (`pip install bpy==5.3.1`). Needs beside it `bird.json`
  (the SORA bird outline) and `lux-platinum.png` (from `public/img/3d/lux-platinum.webp`), and the fonts
  Cinzel and Cormorant Garamond (Google Fonts, OFL) in `/home/user/fonts/`.
- It writes `card_rect.json`: where the card stops on screen, as fractions of the frame. The CSS lays the member's
  own card exactly there (`.mwv__card` in `src/styles/member-welcome.css`); change both together.
- `render_all.py` renders frames 1–121 (to 5 s, 24 fps, 720×1280, Cycles 28 samples, ~25 s a frame on 4 CPUs); nothing moves after 5 s, so frame 121 is held to 6 s when encoding.
- Encode: `ffmpeg -framerate 24 -i frames/f%04d.png -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -movflags +faststart video/member-welcome-platinum.mp4`
  and `-c:v libvpx-vp9 -crf 34 -b:v 0` for the `.webm`; first and last frames as `-start.jpg` / `-end.jpg`.

## v2 (2026-12-21): one card, two shots, sound

Owner: the name and points must land on the same card that came out of the box, two cinematic shots on the card
(on its side for the name, another angle for the points), sound effects, and no Skip.

- `shots.py OUT.blend` adds shot C to `box.blend`: the camera swings in from the side and settles on the hero frame
  (frames 248-267); `render_shotc.py` renders it. `render_plate.py` renders the hero frame with the card hidden:
  `video/member-welcome-platinum-v2-plate.jpg`, the room behind the member's HTML card from the hand-off on.
- The film is frames 1-121 of the box film, then shot C, then its last frame held: 150 frames, 6.25 s.
  The hero frame is on screen from 5.84 s (`HERO_T` in MemberWelcomeFilm.jsx).
- The two card shots, the laser, the count and the light are CSS 3D (`mw-shots` and friends in member-welcome.css).
- `make_sfx.py OUT.wav` synthesises the sound (nothing sampled); encode to `-v2-sound2.mp3` (libmp3lame 128k).
  Its hero is at 5.85 s; the component re-syncs to that at the hand-off.
- `preview_sim.py OUT.mp4` rebuilds the whole film as one video with sound for review (not a screen recording).
- The files are named `-v2` so a browser holding the first film for a week never pairs it with these timings.
