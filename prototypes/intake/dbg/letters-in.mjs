// Which books a cache from B.mjs holds. CACHE=<file>
import fs from 'node:fs';
import v8 from 'node:v8';
const { firsts } = v8.deserialize(fs.readFileSync(new URL('./out/' + (process.env.CACHE || 'B-st.bin'), import.meta.url)));
console.log(firsts.map((b) => b.id).join(' '));
for (const b of firsts) if (b.id === 'letters' || b.id === 'rooftop') console.log(b.id, JSON.stringify(b.poses.spine, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)));
