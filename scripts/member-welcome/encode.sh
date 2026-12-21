set -e
cd /home/user/box
rm -rf seq && mkdir seq
n=1
for f in $(ls frames/f*.png | sort); do cp "$f" seq/s$(printf %04d $n).png; n=$((n+1)); done
last=$(ls frames/f*.png | sort | tail -1)
while [ $n -le 144 ]; do cp "$last" seq/s$(printf %04d $n).png; n=$((n+1)); done
OUT=/home/claude/sora-life-current/video
ffmpeg -y -loglevel error -framerate 24 -i seq/s%04d.png -c:v libx264 -crf 23 -preset slow -pix_fmt yuv420p -movflags +faststart -an $OUT/member-welcome-platinum.mp4
ffmpeg -y -loglevel error -framerate 24 -i seq/s%04d.png -c:v libvpx-vp9 -crf 33 -b:v 0 -row-mt 1 -deadline good -cpu-used 2 -pix_fmt yuv420p -an $OUT/member-welcome-platinum.webm
python3 -c "
from PIL import Image
Image.open('seq/s0001.png').convert('RGB').save('$OUT/member-welcome-platinum-start.jpg', quality=82, optimize=True, progressive=True)
Image.open('seq/s0144.png').convert('RGB').save('$OUT/member-welcome-platinum-end.jpg', quality=82, optimize=True, progressive=True)
"
ls -la $OUT | grep member-welcome
