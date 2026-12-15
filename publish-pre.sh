#!/bin/bash

SITEID="$1"
SLUG_OR_ALL="$2"

if [ -z "$SITEID" ]; then
  echo "Usage: $0 <siteid> [slug|all]"
  exit 1
fi

node generate-responsive-images.js "$SITEID"


npm run download-images:"$SITEID"

## Sync site images on VPS
ssh edgar@72.60.57.150 "cd /home/edgar/Repos/fastvistos && sudo ./sync-site-images.sh $SITEID"

npm run dev:watch:"$SITEID"