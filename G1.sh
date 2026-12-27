find . -type f -not -path '*/.*' -size -99M -print0 \
  | xargs -0 git add -- \
  && git commit -q -m "Added all videos < 99mb" \
  && git push