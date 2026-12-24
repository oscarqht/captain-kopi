#!/bin/sh
# Cuts the home screen's trailer and the README's cover from the finished film. Needs ffmpeg with libx264 and libsvtav1.
#   public/trailer.mp4         the whole film, light enough to stream, without the black bars above and below
#   public/trailer-teaser.mp4  eleven silent seconds of play for the button; it ends where it began, so it can go round
#   src/data/trailer.jpg       the still on the button until then: the teaser's first frame
#   docs/cover.avif            the whole film as a silent picture that moves, since GitHub does not play video files in a README
#   docs/cover.jpg             the still in its place for browsers that cannot show it, and for anyone who prefers less motion: the title card
set -e
cd "$(dirname "$0")/.."
FILM=${1:-outputs/promo/the-kopi-job-landscape.mp4}
BARS=crop=1920:804:0:138
X264="-c:v libx264 -preset veryslow -profile:v high -level:v 4.1 -refs 5 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart"
mkdir -p public

ffmpeg -v error -y -i "$FILM" -vf $BARS $X264 -crf 27 -maxrate 6M -bufsize 12M -g 60 -c:a copy public/trailer.mp4

# by frame, in between the film's titles: the drift, the night run, the delivery, the flight, and the road up to the drift again
part() { echo "[$1]trim=start_frame=$2:end_frame=$3,setpts=PTS-STARTPTS[$1$1];"; }
ffmpeg -v error -y -i "$FILM" -filter_complex "[0:v]$BARS,scale=720:302:flags=lanczos,split=5[a][b][c][d][e];$(part a 816 874)$(part b 1039 1106)$(part c 1212 1250)$(part d 568 698)$(part e 778 816)[aa][bb][cc][dd][ee]concat=n=5" $X264 -crf 26 -g 60 -an public/trailer-teaser.mp4
ffmpeg -v error -y -i public/trailer-teaser.mp4 -frames:v 1 -q:v 3 src/data/trailer.jpg

# A key frame every half second: Safari goes back to the last one for every picture it draws, and with fewer the film runs slow there.
SVT_LOG=1 ffmpeg -v error -y -i "$FILM" -an -vf "$BARS,scale=1280:536:flags=lanczos:out_color_matrix=bt709:out_range=pc,format=yuv420p,setparams=range=pc:color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709" -c:v libsvtav1 -preset 3 -crf 52 -g 15 -svtav1-params fast-decode=2 -loop 0 docs/cover.avif
ffmpeg -v error -y -i "$FILM" -vf "$BARS,select=eq(n\,1349),scale=out_color_matrix=bt601:out_range=pc" -frames:v 1 -q:v 2 docs/cover.jpg
ls -l public src/data/trailer.jpg docs/cover.*
