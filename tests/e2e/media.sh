#!/bin/sh
# Uçtan uca testin kullandığı küçük örnek dosyaları ffmpeg ile üretir.
set -e
mkdir -p "$1" && cd "$1"
ff() { ffmpeg -v error -y "$@"; }
ff -f lavfi -i testsrc2=s=1280x720:r=30:d=4 -f lavfi -i sine=440:d=4:r=48000 -pix_fmt yuv420p -c:v libx264 -c:a aac -shortest yatay.mp4
ff -f lavfi -i color=c=0x2060c0:s=720x1280:r=30:d=3 -pix_fmt yuv420p -c:v libx264 dikey.mp4
ff -f lavfi -i sine=880:d=20:r=44100 -c:a libmp3lame muzik.mp3
ff -f lavfi -i testsrc2=s=1600x1200 -frames:v 1 foto.jpg
echo bozuk > bozuk.mp4
# İki ton arasında iki saniye sessizlik; görüntü ortada kırmızıdan maviye döner.
ff -f lavfi -i color=c=red:s=640x360:r=30:d=3 -f lavfi -i color=c=blue:s=640x360:r=30:d=3 -f lavfi -i "sine=440:d=6:r=48000" -filter_complex "[0][1]concat=n=2[v];[2]volume=4,volume='if(between(t,2,4),0,1)':eval=frame[a]" -map "[v]" -map "[a]" -pix_fmt yuv420p -c:v libx264 -c:a aac konusma.mp4
O=../../../../public/ornek
ff -f lavfi -i "color=c=0xd0b8a0:s=800x600,noise=alls=12" -vf "drawbox=x=380:y=280:w=40:h=40:color=black:t=fill" -frames:v 1 leke.png
# Desenli bir kare, sabit zeminin üstünde soldan sağa gider.
ff -loop 1 -framerate 30 -t 3 -i "$O/kahve.jpg" -loop 1 -framerate 30 -t 3 -i "$O/kedi.jpg" -filter_complex "[0]scale=640:360:force_original_aspect_ratio=increase,crop=640:360[a];[1]crop=min(iw\,ih):min(iw\,ih),scale=90:90[b];[a][b]overlay=x='115+t*110':y=135" -pix_fmt yuv420p -c:v libx264 takip.mp4
