#!/bin/bash
# Every still of every scanned book, into final/<id>-<view>.png: the cover and back, and for each spread shown, its two
# pages and the whole spread. Each book's backdrop colour goes into final/<id>.json. Stills already made are kept, so a
# stopped run picks up where it left off; one that stalls is stopped after 30 minutes and tried once more.
cd "$(dirname "$0")"
mkdir -p final
# The page server the renderer reads from (it stops when the machine restarts).
curl -s -o /dev/null 127.0.0.1:8765 || { setsid python3 -m http.server 8765 --bind 127.0.0.1 --directory / > /dev/null 2>&1 < /dev/null & sleep 1; }
one() {
  local id=$1 v=$2 n r
  case $v in front|back) n=256;; s*) n=128;; *) n=160;; esac
  [ -s final/$id-$v.png ] && return
  for try in 1 2; do
    r=$(timeout 1800 node trace.mjs $id $v $n final/$id-$v.png 2>&1 | grep '"ms"')
    [ -n "$r" ] && break
  done
  echo "$id $v $r"
  [ "$v" = front ] && echo "$r" | python3 -c "import json,sys; d=json.loads(sys.stdin.read()); json.dump({'backdrop': d['backdrop']}, open('final/$id.json','w'))"
}
export -f one
for d in in/*/; do
  id=$(basename "$d"); [ "$id" = chart ] && continue
  shown=$(python3 -c "import json; print(json.load(open('$d/book.json'))['pagesShown'])")
  echo "$id front"; echo "$id back"
  for ((s = 0; s < shown; s++)); do echo "$id p${s}0"; echo "$id p${s}1"; echo "$id s$s"; done
done | xargs -P 3 -L 1 bash -c 'one "$0" "$1"'
echo ALLDONE
