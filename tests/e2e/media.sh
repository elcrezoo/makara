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
