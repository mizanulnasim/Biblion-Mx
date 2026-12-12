#!/bin/sh
# Builds index.html and the test page (index.html with the test hook just before the script's closing brace).
cd "$(dirname "$0")"
cat _head.html _a.js _t.js _k.js _b.js _c.js _e.js _s.js _d.js > index.html
python3 - <<'PY'
s = open('index.html').read(); h = open('shots/hook.js').read().strip()
i = s.rindex('}\n</script>'); open('shots/test.html', 'w').write(s[:i] + h + '\n' + s[i:])
PY
