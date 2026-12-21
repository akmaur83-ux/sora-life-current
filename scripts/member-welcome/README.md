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
