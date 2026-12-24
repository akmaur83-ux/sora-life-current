# The Ruby welcome film (video/member-welcome-ruby-v3.*)
Three.js scene filmed frame by frame (1080x1920, 30 fps, 11.3 s, eight shots cut from one story clock (SHOTS); the hero frame, 11.1 s, is held to the end).
`tex.py` makes the textures, `build.sh` packs the scene (pack.bin), `t.py SCALE SAMPLES t1 t2 ...` draws stills (`11.1p` = the
hall without the card, used as -plate.jpg). `window.film(40)` in a browser with a GPU films it (WebCodecs); then ffmpeg:
`hqdn3d=2:1.6:5:5,scale=720:1280`, x264 crf 28 and VP9 crf 43. `make_sfx.py` makes the sound; `gem.py` the small green stones.
The card stops at left 11%, width 78%, top 13.6% of the frame, where the member's own HTML card takes over.
