
// ---------- Drawing on the graphics chip ----------
// The key light: a very large soft light from the front right, like a window, as in the owner's cream photo (owner's
// choice, 9 Dec 2026: follow the cream photo's light): 50° round from the camera, 30° up, its middle 1.1 m away, 2.2 m
// across (45° each way from its middle), so it wraps round the book, its shadows fall back and left, mostly hidden
// behind what casts them, and their edges are soft.
// A photo-studio scene may aim its own key (its sun), so these are changed in place by aimKey below.
const KEY0 = norm([0.663, 0.5, 0.557]), LIGHT = [...KEY0];
const WT = norm(cross(LIGHT, [0, 1, 0])), WB = cross(WT, LIGHT);
const WC = LIGHT.map((v) => v * 1100), WHX = 1100, WHY = 1100;
function aimKey(d) {
  if (d.every((v, i) => v === LIGHT[i])) return;
  LIGHT.splice(0, 3, ...d); WT.splice(0, 3, ...norm(cross(LIGHT, [0, 1, 0]))); WB.splice(0, 3, ...cross(WT, LIGHT)); WC.splice(0, 3, ...LIGHT.map((v) => v * 1100));
  FILL.splice(0, 3, ...fillFor(LIGHT)); RIM.splice(0, 3, ...rimFor(LIGHT));
  rigKey = ''; shapeKey = ''; BOUNCE.key = '';
  if (room.psh) { room.psh.vp = propVP(); room.psh.key = ''; }
}
const propVP = () => { const lc = [-150, 160, -80]; return M4.mul(M4.ortho(PROP_R, 600, 2400), M4.look(along(lc, LIGHT, 1500), lc, [0, 1, 0])); };
// How much of a large soft light a surface receives: all of it facing the light; part of it when turned away, until the
// light's far edge drops behind the surface. s is the sine of the light's half width.
const KEY_S = 0.7, FILL_S = 0.8;
const softD = (d, s) => (d >= s ? d : d > -s ? ((d + s) * (d + s)) / (4 * s) : 0);
// The book's own light, the same in every scene and room, so a cover always looks as it is printed: the key from the
// front right; a fill from the left side, as large and soft (53° each way from its middle) and without shadows; a rim from behind, low, stronger than the
// key, that outlines the top and side edges and makes glossy edges and the table behind the book shine; and a soft
// light from all round. High key, as in film: the fill (with the light from all round) is a half or a third of the key,
// a 1:2 or 1:3 ratio. The room in the 360° photo shows on the book only faintly: a quarter of the light from all round
// takes its colour and direction (see lit). Everything is then scaled so the middle of the front cover always receives
// exactly the light that shows its print at its own colours; across the cover the key falls off a little away from
// its side, as window light does.
// The rim stands low behind the book, as a photographer sets one, so it outlines edges without lighting every face
// that looks up: set high, it gave open pages twice the light of the cover and burned them out (9 Dec 2026).
// The fill and the rim stand on the side away from the key, wherever a scene aims it.
const fillFor = (k) => norm([k[0] < 0 ? 0.9 : -0.9, 0.2, 0.38]), rimFor = (k) => norm([k[0] < 0 ? 0.35 : -0.35, 0.22, -0.91]);
const FILL = fillFor(KEY0), RIM = rimFor(KEY0);
const RIG = { ratio: 3 };
// What a ray leaving the book brings back when it misses the book, in the book's own light (r from rig). Upwards: the soft
// light from all round, brighter above and towards the key, with a quarter of the room's own colour and direction.
// Downwards: the light from below, a quarter of it tinted by the table, dimmer where the book shades the table.
function skyRay(r, dx, dy, dz) {
  const e = smoothstep(-0.2, 0.6, dy), wl = 0.45 * Math.max(0, dx * LIGHT[0] + dy * LIGHT[1] + dz * LIGHT[2]), ph = irrJS(env.sh, turnY([dx, dy, dz], -env.turn));
  return [0, 1, 2].map((c) => (1 - r.P) * (r.G[c] + (r.S[c] * 1.2 - r.G[c]) * e + r.S[c] * wl) + r.P * ph[c] * r.A);
}
const tableRay = (r, lit) => r.G.map((g, c) => g * r.T[c] * (lit ? 1 : 0.6));
// The book's light for the ratio, room and scene in use, kept until one of them changes. The front cover is lit as the
// trace above lights it, open on every side with the table below; everything is scaled so that sum is exactly 1.
let rigKey = '', rigNow = null;
function rig() {
  const ratio = sceneOf(bg)?.ratio || RIG.ratio, key = [ratio, env.key, env.turn, env.strength, bg].join();
  if (key === rigKey) return rigNow;
  const f = 1 / (ratio - 1), fill = 0.7 * f, amb = 0.3 * f, a = amb / Math.max(lumOf(env.sh[0], env.sh[1], env.sh[2]), 1e-4);
  const tw = (TABLE_ALB[bg] || sceneOf(bg).table).map((v, i) => v * env.col[i]), tl = lumOf(...tw);
  const r = { P: 0.6 * env.strength / 100, S: [1.2 * amb, 1.2 * amb, 1.2 * amb], G: [0.8 * amb, 0.8 * amb, 0.8 * amb], A: a, T: tw.map((v) => 0.75 + (0.25 * v) / Math.max(tl, 1e-4)) };
  let round = 0;
  for (let i = 1; i <= 256; i++) {
    const u1 = halton(i, 2), u2 = halton(i, 3), rr = Math.sqrt(u1), ph = 6.2832 * u2, dx = rr * Math.cos(ph), dy = rr * Math.sin(ph), dz = Math.sqrt(1 - u1);
    round += lumOf(...(dy < 0 ? tableRay(r, true) : skyRay(r, dx, dy, dz))) / 256;
  }
  const k = 1 / (softD(LIGHT[2], KEY_S) + fill * softD(FILL[2], FILL_S) + round), v = (x) => [x * k, x * k, x * k];
  // The key takes the colour of the room's own light from its side (a warm lamp, a blue window), by the room's share.
  const kc = irrJS(env.sh, turnY(LIGHT, -env.turn)), kl = Math.max(lumOf(...kc), 1e-4), tint = kc.map((c) => 1 + (c / kl - 1) * r.P * 0.8);
  rigKey = key;
  return (rigNow = { K: tint.map((t) => t * k), F: v(fill), R: v(1.2), S: r.S.map((x) => x * k), G: r.G.map((x) => x * k), A: a * k, T: r.T, P: r.P });
}
// From light to the screen, as photo renderers do it (owner's choice, 9 Dec 2026: the brightness is constant, no colour
// clips, black print is black): a fixed exposure set by the light meter below, never by what the picture shows; then the
// Khronos PBR Neutral tone mapper, made for product photos, which keeps colours true up to bright paper and eases
// anything brighter towards white without clipping a channel or turning its hue; the standard sRGB encoding; and a
// subtle S-curve that leaves black and white where they are (a quarter tone of 64 goes to about 60).
const TONE = `vec3 tone(vec3 c){
  float x = min(c.r, min(c.g, c.b)), off = x < .08 ? x - 6.25*x*x : .04;
  c -= off;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < .76) return c;
  float np = 1. - .0576/(peak - .52), g = 1. - 1./(.15*(peak - np) + 1.);
  return mix(c*np/peak, vec3(np), g);
}
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
vec3 look(vec3 c){ return c - .1*sin(6.2832*c)/6.2832; }`;
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT; layout(location=3) in vec4 aF; layout(location=4) in vec4 aB;
uniform mat4 uModel, uVP;
out vec3 vP; out vec3 vN; out vec2 vT; out vec4 vF; out vec4 vB;
void main(){ vec4 w = uModel*vec4(aP, 1.); vP = w.xyz; vN = mat3(uModel)*aN; vT = aT; vF = aF; vB = aB; gl_Position = uVP*w; }`;
// Sizes of the shadow picture and of the book's averaged cover of it.
const SM = 2048, OM = 512;
const COMMON = `#version 300 es
precision highp float; precision highp int;
// The room's light on the table (the photo's brightest patch, along the key) and how bright the room is set.
uniform vec3 uL, uEye, uWC;
uniform float uKeyD;
// The book's light (see rig above): key, fill and rim colours, the fill's and rim's directions, the light from all round,
// and how much of the room's light from all round to take for a quarter of it.
uniform vec3 uKey, uFillC, uFillD, uRimC, uRimD, uRimP, uAmbS, uAmbG;
uniform float uAmbK, uRoomP;
uniform mat4 uLightVP;
uniform highp sampler2DShadow uShadow;
uniform highp sampler2D uShadowRaw;
// How much of each patch of the shadow picture the book covers (r) and that times its depth (g), averaged ever wider at
// each smaller size (FS_OCC).
uniform sampler2D uOcc;
// uSpin turns the soft-shadow pattern for each still frame the lens blends (0 while anything moves), so it averages away.
uniform float uSR, uDR, uExpo, uSpin;
uniform int uHDR;
// The scene's light: how soft its shadows are (1: the large soft window; less: harder, as low sun), how deep they are
// (0 soft and filled, 1 deep), and a cookie in front of the key (uGobo 1): a cut-out (window bars, a leafy branch, a
// cucoloris) whose shadow falls across everything, as photographers shape light. uWin: where its middle falls, across
// and up the light (mm), how wide it falls (mm), and how far its shadow is blurred.
uniform float uSoft, uDeep; uniform vec2 uSun; uniform int uGobo; uniform vec4 uWin; uniform sampler2D uCookie;
// The room, from a 360° photo: its light as nine numbers (already turned into what a surface facing each way receives),
// the photo itself for reflections and the backdrop, and how far the room is turned.
uniform vec3 uSH[9]; uniform sampler2D uEnvTex; uniform float uTurn;
// Scanned surfaces (see SCANS), two layers each: the oak (uWood), and linen, book cloth, paint, velvet and knit (uScan, 0
// to 4). scanC: its colour, the oak as scanned, the others against their own average, to be given each
// surface's own colour; scanN: its slope across and along (xy) and its roughness (z).
uniform mediump sampler2DArray uWood, uScan;
vec3 lin(vec3 c){ return mix(c/12.92, pow((c + .055)/1.055, vec3(2.4)), step(.04045, c)); }
vec3 scanC(int l, vec2 uv){ return l < 0 ? lin(texture(uWood, vec3(uv, 0)).rgb) : 2.*texture(uScan, vec3(uv, float(2*l))).rgb; }
vec3 scanN(int l, vec2 uv){ vec3 s = l < 0 ? texture(uWood, vec3(uv, 1)).rgb : texture(uScan, vec3(uv, float(2*l + 1))).rgb; return vec3(s.xy*2. - 1., s.z); }
// A normal map's slope t (as an OpenGL normal map: across, and up the picture) laid on a surface of normal n at p, along
// the picture's coordinates uv there, as worked out from how both change from one pixel to the next.
vec3 mapN(vec3 n, vec3 p, vec2 uv, vec2 t){
  vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 c1 = cross(n, dp1), c2 = cross(dp2, n), T = c2*du1.x + c1*du2.x, B = c2*du1.y + c1*du2.y;
  float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-24));
  vec3 m = T*iv*t.x - B*iv*t.y + n*sqrt(max(1. - dot(t, t), 0.));
  return dot(m, m) > 1e-12 ? normalize(m) : n;
}
// The Poly Haven models' own pictures (see readModel): for each material its colour, then its normal map, roughness and metal.
uniform mediump sampler2DArray uProp;
vec3 turnY(vec3 d, float a){ float c = cos(a), s = sin(a); return vec3(c*d.x + s*d.z, d.y, -s*d.x + c*d.z); }
vec2 eq(vec3 d){ d = turnY(d, -uTurn); return vec2(atan(d.x, -d.z)/6.2832 + .5, acos(clamp(d.y, -1., 1.))/3.14159); }
vec3 irr(vec3 n){
  n = turnY(n, -uTurn);
  return max(uSH[0] + uSH[1]*n.y + uSH[2]*n.z + uSH[3]*n.x + uSH[4]*n.x*n.y + uSH[5]*n.y*n.z + uSH[6]*(3.*n.z*n.z - 1.) + uSH[7]*n.x*n.z + uSH[8]*(n.x*n.x - n.y*n.y), 0.);
}
in vec3 vP; in vec3 vN; in vec2 vT; in vec4 vF; in vec4 vB; out vec4 o;
const vec2 PD[12] = vec2[12](vec2(-.326,-.406), vec2(-.840,-.074), vec2(-.696,.457), vec2(-.203,.621), vec2(.962,-.195), vec2(.473,-.480), vec2(.519,.767), vec2(.185,-.893), vec2(.507,.064), vec2(.896,.412), vec2(-.322,-.933), vec2(-.792,-.598));
float hash(vec2 p){ vec3 q = fract(p.xyx*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3. - 2.*f); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
// Soft shadows look round each point in a pattern turned a little differently from point to point. The turn belongs to
// the surface (one per 0.8 mm of table or page), not to the screen, so as a shadow or the view moves, nothing sparkles;
// once still, the whole pattern turns a little with each frame the lens blends, so the grain averages out.
vec2 gSeed;
mat2 turnAt(){ float a = ign(floor(gSeed/.8))*6.2832 + uSpin; return mat2(cos(a), sin(a), -sin(a), cos(a)); }
// Soft shadow from a large window: sharp where the book touches, softer the further the shadow falls.
// c is the point in the shadow picture; g how its depth changes across that picture, so a tilted page is
// compared with its own slope and never shadows itself in specks.
float shadowAt(vec3 c, vec2 g, float k){
  if (c.x <= 0. || c.y <= 0. || c.x >= 1. || c.y >= 1. || c.z >= 1.) return 1.;
  float bias = .0003 + .0008*k; mat2 r = turnAt();
  float sr = 20./(2.*uSR), bs = 0., bn = 0.;
  for (int i = 0; i < 8; i++){ vec2 o = r*PD[i]*sr; float d = texture(uShadowRaw, c.xy + o).r; if (d < c.z + dot(g, o) - bias){ bs += d; bn += 1.; } }
  if (bn < .5) return 1.;
  float pr = clamp((c.z - bs/bn)*uDR*.12*uSoft, .45, 30.)/(2.*uSR), s = 0.;
  for (int i = 0; i < 12; i++){ vec2 o = r*PD[i]*pr; s += texture(uShadow, vec3(c.xy + o, c.z + dot(g, o) - bias)); }
  return s/12.;
}
// The same shadow on the table, which lies below everything that casts one. How soft it is comes from how high above
// the table the book is, on average over the 24 cm round the point (the furthest a shadow spreads), read from the
// averaged shadow picture: it changes smoothly from point to point, where a few looks round each point would jump as
// they fall on the book or miss it, in dotted lines (seen by the owner, 10 Dec 2026).
float shadowTable(vec3 p){
  vec4 ls = uLightVP*vec4(p + vec3(0, .5, 0), 1.); vec3 c = ls.xyz/ls.w*.5 + .5;
  if (c.x <= 0. || c.y <= 0. || c.x >= 1. || c.y >= 1. || c.z >= 1.) return 1.;
  vec2 bm = textureLod(uOcc, c.xy, log2(240./(2.*uSR)*${OM}.)).rg;
  if (bm.r < 1e-4) return 1.;
  mat2 r = turnAt();
  float pr = clamp((c.z - bm.g/bm.r)*uDR*.7*uSoft, .45, 120.)/(2.*uSR), s = 1.;
  // Close to the book the shadow is looked up point by point, exact and crisp where the book touches. Further off, where
  // the large light spreads it wide, so few points would catch a thin edge (the book's top seen from the light) that some
  // land on it and the rest miss, in streaks and dots, it is read instead from the book's cover of the shadow picture
  // averaged over the whole spread: the faint, even shade a very large light gives.
  float wide = smoothstep(4., 10., pr*${SM}.);
  if (wide < 1.){
    // Two rings of looks, the second turned a quarter and drawn in, so a soft edge is smooth rather than grainy.
    mat2 r2 = r*mat2(0., 1., -1., 0.)*.62; s = 0.;
    for (int i = 0; i < 12; i++) s += texture(uShadow, vec3(c.xy + r*PD[i]*pr, c.z - .00025)) + texture(uShadow, vec3(c.xy + r2*PD[i]*pr, c.z - .00025));
    s /= 24.;
  }
  if (wide > 0.){
    // Four looks, each averaged over half the spread, round the point.
    float lod = log2(max(pr*${OM}., 1.)); vec2 h = r*vec2(pr*.5, 0.), h2 = vec2(-h.y, h.x);
    float occ = .25*(textureLod(uOcc, c.xy + h, lod).r + textureLod(uOcc, c.xy - h, lod).r + textureLod(uOcc, c.xy + h2, lod).r + textureLod(uOcc, c.xy - h2, lod).r);
    s = mix(s, 1. - occ, wide);
  }
  return s;
}
// Four panes in a wooden frame, in the frame's own units; soft by s.
// How much of a large soft light a surface receives (see softD above).
float soft(float d, float s){ return d >= s ? d : d > -s ? (d + s)*(d + s)/(4.*s) : 0.; }
// Shadow from the props and the books of a set, from their own shadow picture seen from the key light (uPropOn: there is one).
uniform int uPropOn;
uniform mat4 uPropVP; uniform highp sampler2DShadow uPropSh; uniform highp sampler2D uPropRaw; uniform float uPropR, uPropDR;
float propShadow(vec3 p, vec3 n){
  vec4 ls = uPropVP*vec4(p + n*1.2, 1.); vec3 c = ls.xyz/ls.w*.5 + .5;
  if (c.x <= 0. || c.y <= 0. || c.x >= 1. || c.y >= 1. || c.z >= 1.) return 1.;
  mat2 r = turnAt(); float sr = 25./(2.*uPropR), bs = 0., bn = 0.;
  for (int i = 0; i < 8; i++){ float d = texture(uPropRaw, c.xy + r*PD[i]*sr).r; if (d < c.z - .0005){ bs += d; bn += 1.; } }
  if (bn < .5) return 1.;
  // Sharp where a thing touches, softer the further its shadow falls, as under a very large soft light.
  float pr = clamp((c.z - bs/bn)*uPropDR*.12*uSoft, .6, 30.)/(2.*uPropR), s = 0.;
  for (int i = 0; i < 12; i++) s += texture(uPropSh, vec3(c.xy + r*PD[i]*pr, c.z - .0005));
  return s/12.;
}
// (The caller mixes it in, deeper in hard light.)
// What the props' glass does to the key's light, from the coloured picture made with their shadow (see propShadows): the
// light through it takes its colour, deeper through more glass, and gathers where the glass bends it together (a bright
// core in a bottle's shadow, its edges darker). Only behind the glass, seen from the light; four looks, a few mm apart.
uniform highp sampler2D uPropCol;
vec3 glassTint(vec3 p){
  vec4 ls = uPropVP*vec4(p, 1.); vec3 c = ls.xyz/ls.w*.5 + .5;
  if (c.x <= 0. || c.y <= 0. || c.x >= 1. || c.y >= 1.) return vec3(1);
  vec3 t = vec3(0); float sr = 6./(2.*uPropR);
  for (int i = 0; i < 4; i++){ vec4 g = texture(uPropCol, c.xy + PD[i]*sr); t += c.z > g.a + .006 ? g.rgb : vec3(1); }
  return t/4.;
}
float gSh = 1.;
// Cloth (woven covers, the knitted throw, linen) and wax, lit as they are: see lit.
float gCloth = 0., gWax = 0.;
// A model's metal (0 to 1), how much it mirrors face on (below 0: as every other surface), and the colour of what it mirrors.
float gMetal = 0., gF0 = -1.; vec3 gTint = vec3(1);
float deep(float k){ return mix(k, .9, uDeep); }
// The cookie's shadow, seen along the light, so every point on one ray of it gets the same share.
float gobo(vec3 p){
  vec3 t = normalize(cross(uL, vec3(0, 1, 0))), b = cross(t, uL);
  return texture(uCookie, (vec2(dot(p, t), dot(p, b)) - uWin.xy)/uWin.z + .5, uWin.w).r;
}
// amb: light from all round and from other surfaces. Where the book has traced its own (w below -.5), rgb is all of
// it; elsewhere w scales the light from all round as the fast picture guesses it. Direct key light always takes the
// shadow picture, which is exact from one frame to the next, so nothing brightens or dims when the book starts or stops.
// The book and whatever it stands on take the same light, the same in every scene, so the scene changes only what is
// seen, never how it is lit.
vec3 lit(vec3 a, vec3 n, vec3 p, float spec, float rough, vec4 amb, float trans, bool table){
  bool traced = amb.w < -.5;
  float ao = traced ? 0. : amb.w, open = traced ? -1. - amb.w : ao;
  vec3 W = uKey*(uPropOn == 1 ? glassTint(p) : vec3(1));
  vec3 V = normalize(uEye - p);
  float ndl = dot(n, uL), k = 1. - abs(ndl);
  // The point in the shadow picture, moved off the surface towards the light, more where the light grazes.
  vec4 ls = uLightVP*vec4(p + (ndl >= 0. ? n : -n)*(.4 + 1.6*k), 1.); vec3 lc = ls.xyz/ls.w*.5 + .5;
  vec3 dx = dFdx(lc), dy = dFdy(lc);
  mat2 J = mat2(dx.x, dy.x, dx.y, dy.y);
  float det = determinant(J);
  vec2 g = abs(det) > 1e-12 ? inverse(J)*vec2(dx.z, dy.z) : vec2(0);
  g *= min(1., 3./max(length(g), 1e-6));
  float sh;
  // Under a large soft light in a bright room, light from all round fills most of a shadow on the table.
  if (table) sh = mix(1., shadowTable(p), deep(.5));
  else {
    sh = (ndl > -.25 || trans > 0.) ? shadowAt(lc, g, k) : 0.;
    // Edge-on to the key, a page gets almost no direct light either way; its shadow test there is left out.
    sh = mix(1., sh, smoothstep(.06, .32, abs(ndl)));
  }
  sh *= gSh;
  // The key, a very large soft light, falling off with distance from its middle as window light does (1 at the book's
  // middle); across the table, more gently, as across the shelf in the owner's photo.
  float dif = uGobo == 1 ? 1.2*soft(ndl, .15)*mix(.55, 1., gobo(p)) : soft(ndl, .7)*min(pow(uKeyD/length(uWC - p), table ? 1. : 2.), 2.);
  // From round about: the set's own light, with a share of the room's colour and direction (a quarter at the usual room light).
  vec3 round = mix(mix(uAmbG, uAmbS, .5 + .5*n.y), irr(n)*uAmbK, uRoomP);
  vec3 rig = (uFillC*soft(dot(n, uFillD), .8) + (table ? vec3(0) : uRimC*max(dot(n, uRimD), 0.)))*open;
  // In sunlight (a cookie on the key) the sun is set brighter and the light from round about dimmer (uSun), as in a
  // sunny photo: lit white near full, shade about two thirds down.
  vec3 c = a*(W*(dif + trans*.3*clamp(-ndl, 0., 1.))*sh*uSun.x + (round*ao + amb.rgb + rig)*uSun.y);
  // How much a surface mirrors, more at a slant. A cover seen face on mirrors almost nothing, so black print stays black
  // (owner's choice, 9 Dec 2026); at a slant it shines as laminate does.
  float fr0 = gF0 >= 0. ? mix(gF0, 1., gMetal) : table ? .04 : .003, fr = fr0 + (1. - fr0)*pow(1. - clamp(dot(n, V), 0., 1.), 5.);
  vec3 R = reflect(-V, n), room = textureLod(uEnvTex, eq(R), 1. + rough*6.).rgb;
  // What a shiny surface mirrors: the set's soft light with a share of the room over it, so the room's window or lamps
  // show only as faint highlights, and the key as a soft round glint.
  vec3 env = mix(mix(uAmbG*.8, uAmbS, smoothstep(-.3, .5, R.y)), room*uAmbK, uRoomP*1.4);
  // Glints: the large key as a soft patch where the cover turns to mirror it at a slant, so dark print stays black; the rim,
  // from behind: a thin bright line along glossy cover edges that turn towards it, and a sheen on the table behind the
  // book, strongest seen low across the table.
  vec3 glint = table ? vec3(0) : W*.2*smoothstep(.88 - rough*.3, .995, dot(R, uL))*spec*mix(0., .8, fr)*sh;
  // On the table the rim is a light 0.9 m behind and above the book, mirrored as one soft patch behind it.
  vec3 rimG = uRimC*spec*(table ? .8*fr*smoothstep(.9, .99, dot(R, normalize(uRimP - p))) : smoothstep(.35, .95, dot(R, uRimD))*mix(.3, .8, fr));
  // Cloth: its threads catch the light at a slant, so it brightens towards its outline, a little whiter than itself.
  // Wax: light goes into it and comes out further on, warmer, so its shaded side glows and its shadows are softer.
  if (gCloth > 0.) c += gCloth*mix(a, vec3(1), .3)*pow(1. - clamp(dot(n, V), 0., 1.), 3.)*(W*soft(ndl, .5)*sh*uSun.x + round*ao*uSun.y)*.6;
  if (gWax > 0.) c += gWax*a*vec3(1., .86, .7)*W*(.12 + .2*(1. - abs(ndl)))*mix(1., sh, .5)*uSun.x;
  return c + gTint*(spec*mix(table ? .03 : 0., .55, fr)*env*max(ao, open) + glint + rimG*(table ? 1. : open));
}
${TONE}
vec4 post(vec3 c){ c = max(c, 0.)*uExpo; if (uHDR == 1) return vec4(c, length(vP - uEye)); return vec4(look(srgb(tone(c))) + (ign(gl_FragCoord.xy + 7.) - .5)/255., 1.); }
`;
const FS_BOOK = `${COMMON}
uniform int uMode, uSide, uN0, uN1, uP0, uP1;
uniform sampler2D uTex0, uTex1;
uniform float uUse0, uUse1, uGl0, uGl1, uTrans, uLines, uGrain, uAll, uPulse, uCloth;
uniform vec3 uCol0, uCol1;
uniform vec2 uMM0, uMM1;
uniform vec4 uMk[32];
// A cover's fine shape, drawn as light rather than as more triangles: uShape.x says which side is the spine (0: u = 0,
// 1: u = 1, below 0: not a cover), .y how far from the spine its hinge groove runs (mm), .z how wide its cut edges roll
// over (mm), .w how much its laminate ripples.
uniform vec4 uShape;
vec3 shaped(vec3 n, inout vec3 a){
  if (uShape.x < 0.) return n;
  vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 du1 = dFdx(vT), du2 = dFdy(vT);
  vec3 c1 = cross(n, dp1), c2 = cross(dp2, n);
  vec3 T = c2*du1.x + c1*du2.x, B = c2*du1.y + c1*du2.y;
  float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); T *= iv; B *= iv;
  vec2 mm = uMM0, p = vT*mm;
  // Towards the fore-edge, and how far from the spine.
  vec3 fore = uShape.x < .5 ? T : -T; float s = uShape.x < .5 ? p.x : mm.x - p.x;
  float px = length(fwidth(p)), w = uShape.z, show = 1. - smoothstep(w, w*3., px);
  // The cut edges round over a little and catch the light.
  float kf = 1. - smoothstep(0., w, mm.x - s), kh = 1. - smoothstep(0., w, mm.y - p.y), kt = 1. - smoothstep(0., w, p.y);
  n += (fore*kf + B*kh - B*kt)*.75*show;
  a *= 1. - .07*max(kf, max(kh, kt))*show;
  // The hinge: a soft groove where the cover folds open.
  float g = (s - uShape.y)/(w*1.6), gs = exp(-g*g);
  n += fore*(-2.*g*gs)*.32*show;
  a *= 1. - .06*gs*show;
  // Laminate is never perfectly flat: a faint, broad unevenness, seen only in reflections.
  vec2 q = p/7.; float h0 = vnoise(q), hx = vnoise(q + vec2(.25, 0.)) - h0, hy = vnoise(q + vec2(0., .25)) - h0;
  n -= (T*hx + B*hy)*uShape.w*.06;
  return normalize(n);
}
// Page edges: fine lines, one per few leaves, fading out before they could shimmer.
vec3 edges(vec2 t){
  float k = t.y*uLines, w = fwidth(k), f = fract(k), vis = 1. - smoothstep(.25, .7, w);
  float ln = 1. - smoothstep(0., w + .12, min(f, 1. - f));
  return mix(vec3(.89, .855, .78), vec3(.70, .65, .56), (ln*.5 + hash(vec2(floor(k), 3.))*.3)*vis + .14*(1. - vis));
}
// Green boxes round what the camera read; the asked-for ones pulse.
vec3 marks(vec3 a, vec2 t, bool bk){
  int n = bk ? uN1 : uN0, off = bk ? 16 : 0, bits = bk ? uP1 : uP0; vec2 mm = bk ? uMM1 : uMM0, p = t*mm;
  for (int i = 0; i < 16; i++){
    if (i >= n) break;
    bool pu = ((bits >> i) & 1) == 1 && uPulse > 0.;
    if (uAll < .5 && !pu) continue;
    vec4 r = uMk[off + i]; vec2 q = abs(p - (r.xy + r.zw*.5)*mm) - r.zw*.5*mm;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.), aa = fwidth(d)*.75 + .03, w = .9, halo = pu ? 2.2 + 3.*uPulse : 2.2;
    float ring = smoothstep(-aa, aa, d)*(1. - smoothstep(w - aa, w + aa, d));
    float glow = smoothstep(w - aa, w + aa, d)*(1. - smoothstep(halo - aa, halo + aa, d))*(pu ? .3 + .15*uPulse : .3);
    a = mix(a, vec3(.0097, .28, .114), max(ring, glow));
  }
  return a;
}
void main(){
  bool bk = uSide == 1 || (uSide < 0 && !gl_FrontFacing);
  vec3 n = normalize(vN)*(bk ? -1. : 1.);
  vec2 t = bk ? vec2(1. - vT.x, vT.y) : vT;
  vec3 a; float sp = 0., ro = 1.;
  if (uMode == 2) a = edges(vT);
  else {
    a = bk ? (uUse1 > .5 ? texture(uTex1, t).rgb : uCol1) : (uUse0 > .5 ? texture(uTex0, t).rgb : uCol0);
    if (uN0 + uN1 > 0) a = marks(a, t, bk);
    sp = bk ? uGl1 : uGl0; ro = mix(.6, .05, sp);
    if (!bk) n = shaped(n, a);
  }
  gSeed = (bk ? uMM1 : uMM0)*vT; gCloth = bk || uMode == 2 ? 0. : uCloth;
  if (uPropOn == 1) gSh = mix(1., propShadow(vP, n), deep(.75));
  vec2 gp = (bk ? uMM1 : uMM0)*t/.22;
  a *= 1. + (vnoise(gp) - .5)*uGrain*(1. - smoothstep(.5, 1.5, fwidth(gp.x)));
  // A cloth-bound cover: a scanned book cloth, its weave in the cover's own colour, its relief and roughness.
  if (gCloth > 0.){ vec2 cu = (bk ? uMM1 : uMM0)*t/300.; vec3 cs = scanN(1, cu); a *= scanC(1, cu); n = mapN(n, vP, cu, cs.xy); ro = cs.z; }
  o = post(lit(a, n, vP, sp, ro, bk ? vB : vF, uTrans, false));
}`;
// The cream shelf's front edge, 125 mm in front of the book, rounded over 8 mm.
const EDGE = 125, NOSE = 8;
const FS_ROOM = `${COMMON}
uniform int uBg, uWall;
// Glass (kind 6) is left out of the solid picture (0) and drawn after it in two passes: 1 dims what is behind by what
// the glass lets through, 2 adds what it mirrors.
uniform int uGlass;
uniform mat4 uVP; uniform sampler2D uBack; uniform vec2 uBackPx; uniform int uBackOn;
// The book in a photo picked on the phone (uPhoto): the photo is the backdrop, and the table only catches the book's
// shadow on it. The photo goes through the picture's light the other way first (the S-curve, sRGB and the tone mapper
// undone, the exposure divided out), so once finished it shows as it was; its whites come out a shade under full white,
// so they do not glow. uPhotoFit fills the stage with it, cut to fit; uFocusD keeps it out of the lens's blur and haze.
uniform int uPhoto; uniform sampler2D uPhotoTex; uniform vec4 uPhotoFit; uniform float uFocusD;
vec3 photoLight(){
  vec2 q = gl_FragCoord.xy*uPhotoFit.xy + uPhotoFit.zw;
  vec3 y = srgb(texture(uPhotoTex, vec2(q.x, 1. - q.y)).rgb), x = y;
  for (int i = 0; i < 3; i++) x -= (x - .1*sin(6.2832*x)/6.2832 - y)/(1. - .1*cos(6.2832*x));
  vec3 c = mix(x/12.92, pow((max(x, 0.) + .055)/1.055, vec3(2.4)), step(.04045, x));
  float np = max(c.r, max(c.g, c.b));
  if (np >= .76){ np = min(np, .9); float pk = .52 + .0576/(1. - np), g = 1. - 1./(.15*(pk - np) + 1.); c = max(min(c, np) - np*g, 0.)*pk/(np*(1. - g)); }
  float m = min(c.r, min(c.g, c.b));
  return (c + (m < .04 ? sqrt(m/6.25) : m + .04) - m)/uExpo;
}
vec4 photoOut(vec3 c){ c *= uExpo; return uHDR == 1 ? vec4(c, uFocusD) : vec4(look(srgb(tone(c))), 1.); }
// Where the wall of a photo-studio scene stands (z, mm): the corner where desk meets wall gets a little less light.
uniform float uWallZ;
uniform vec3 uWallC; uniform float uWallK;
// The cream shelf's props: where the vase, the throw and the succulent stand (middle and half size), the print's
// picture, and their shadow picture, seen from the key light, made once since neither they nor the light move.
uniform vec4 uFeet[16]; uniform vec2 uFeetR[16]; uniform int uNFeet; uniform sampler2D uArt;
uniform vec4 uFoot; uniform vec2 uFR; uniform float uFootH;
// Drawn detail finer than a pixel is left at its average: drawn, it would crawl and shimmer as the view moves.
// fw is how far the detail's own coordinates move from one pixel to the next.
float calm(float fw){ return 1. - smoothstep(.2, .5, fw); }
// The table darkens close round the book, where the book hides much of the large light and of the room. As measured at
// the foot of the 20 cm box in the owner's cream photo: a tenth of the light at the line where it stands, about two
// fifths 3 mm out, seven tenths at 9 mm, all of it by 13 mm; then a faint wider dimming. A lower thing hides less, so
// the band narrows with the book's height (an open book 2 cm thick: 2 mm). contact() is what reaches every light.
float footDist(vec2 p){
  vec2 d = p - uFoot.xy; d = vec2(d.x*uFR.x - d.y*uFR.y, d.x*uFR.y + d.y*uFR.x);
  vec2 q = abs(d) - uFoot.zw; return max(length(max(q, 0.)) + min(max(q.x, q.y), 0.), 0.);
}
float contact(float s){ return .1 + .9*pow(clamp(s/(13.*clamp(uFootH/200., .1, 1.)), 0., 1.), .8); }
float footAO(float s){ return contact(s)*(1. - .12*exp(-s/(22.*clamp(uFootH/200., .1, 1.)))); }
// Light the book's sides throw onto the table, as their own colour: each side is a lit wall standing on the table, and a
// point of the table gets from it the share of its view that wall fills, as a photo shows a red cover's glow on a white
// desk. Only the colour changes, not the brightness, so the shade at the book's foot stays as measured in the owner's
// photo. uBleed: front cover, back cover, spine, page edges, each its lit colour less its grey.
uniform vec3 uBleed[4];
// The book and the props mirrored in the table (see mirror below): the picture, 1 over its size, and how many of its
// pixels a millimetre takes.
uniform sampler2D uRefl; uniform vec2 uReflPx; uniform float uReflMM;
vec3 bleed(vec2 p){
  vec2 d = p - uFoot.xy; d = vec2(d.x*uFR.x - d.y*uFR.y, d.x*uFR.y + d.y*uFR.x);
  vec2 q = max(abs(d) - uFoot.zw, 0.); float r = length(q), sum = q.x + q.y + 1e-3;
  float F = .5*(1. - r/sqrt(r*r + uFootH*uFootH));
  return F*(q.y/sum*uBleed[d.y > 0. ? 0 : 1] + q.x/sum*uBleed[d.x < 0. ? 2 : 3]);
}
void main(){
  vec3 p = vP;
  if (uWall == 2){
    // A prop, lit as the book is. Thin things (leaves, petals, stems) are lit on the side that faces the eye.
    vec3 n = normalize(vN);
    if (vB.w > 0. && dot(n, uEye - p) < 0.) n = -n;
    vec3 a = vF.rgb; int kind = int(vB.z + .5);
    if ((kind == 6) != (uGlass > 0)) discard;
    if (kind == 6){
      // Seen from the front, the far wall of a glass shows its inside.
      bool far = dot(n, uEye - p) < 0.; if (far) n = -n;
      vec3 V = normalize(uEye - p); float c = clamp(dot(n, V), 0., 1.), F = .04 + .96*pow(1. - c, 5.);
      // Through each wall (both are drawn) the light crosses more glass at a slant, so the colour deepens towards the
      // edges, and less gets through where more is mirrored; at the very edge the glass bends in what is darker round
      // about, the dark outline glass has in a photo.
      // Through both walls, what is behind is seen moved, as the glass bends it: little where the glass faces the eye,
      // most towards its edges (uBack: the picture so far, when the lens keeps one).
      if (uGlass == 1){
        vec3 tr = pow(a, vec3(1./max(c, .15)))*(1. - F)*mix(1., .55, pow(1. - c, 3.));
        if (far && uBackOn == 1){
          vec2 uv = gl_FragCoord.xy*uBackPx; vec4 a0 = uVP*vec4(p, 1.), a1 = uVP*vec4(p - n*15., 1.);
          tr *= clamp(texture(uBack, uv + (a1.xy/a1.w - a0.xy/a0.w)*.5).rgb/max(texture(uBack, uv).rgb, vec3(.02)), 0., 2.);
        }
        o = vec4(tr, length(p - uEye)); return;
      }
      // What it mirrors: the set's soft light and the room, the large key as a broad soft patch (much brighter than lit
      // paper, as the light itself is), and the light from behind as a bright line down the edges.
      vec3 R = reflect(-V, n), room = textureLod(uEnvTex, eq(R), 1.).rgb;
      vec3 env = mix(mix(uAmbG*.8, uAmbS, smoothstep(-.3, .5, R.y)), room*uAmbK, uRoomP*1.4);
      vec3 m = F*(env + uKey*1.7*smoothstep(.84, .96, dot(R, uL)) + uRimC*1.5*smoothstep(.8, .95, dot(R, uRimD)));
      o = post(m); return;
    }
    float sp = vB.x, ro = vB.y;
    if (kind == 8){
      // A Poly Haven model, drawn as its file says: its colour; its normal map, roughness and metal; how much it
      // mirrors face on (vF.g); where a leaf is cut out (below vF.b); seen from behind, if it is two-sided (vB.y), its
      // other side, else nothing.
      if (!gl_FrontFacing){ if (vB.y < .5) discard; n = -n; }
      vec3 L0 = vec3(vT, vF.r*2.); vec4 c = texture(uProp, L0), q = texture(uProp, L0 + vec3(0, 0, 1));
      if (c.a < vF.b) discard;
      a = lin(c.rgb); n = mapN(n, p, vT, q.xy*2. - 1.); ro = q.z; sp = 1./.55;
      gMetal = q.w; gF0 = vF.g; gTint = mix(vec3(1), a, gMetal); a *= 1. - gMetal;
    }
    gCloth = kind == 1 || kind == 4 ? 1. : 0.; gWax = kind == 7 ? 1. : 0.;
    // A knitted throw and a linen runner: scanned knitted fleece and rough linen, in their own colours.
    if (kind == 1 || kind == 4){ int l = kind == 1 ? 4 : 0; vec2 cu = vT/(kind == 1 ? 266. : 270.); vec3 cs = scanN(l, cu); a *= scanC(l, cu); n = mapN(n, p, cu, cs.xy); ro = cs.z; }
    else if (kind == 2) a = texture(uArt, vT).rgb;
    // The cream shelf's front edge: painted like its top.
    else if (kind == 9){ vec2 cu = p.xy/3000.; vec3 cs = scanN(2, cu); a *= scanC(2, cu); n = mapN(n, p, cu, cs.xy); ro = cs.z; }
    gSeed = p.xz + p.y; gSh = mix(1., propShadow(p, n), deep(.6));
    o = post(lit(a, n, p, sp, ro, vec4(0, 0, 0, vF.a), vB.w, true)); return;
  }
  if (uWall == 1){
    // The wall is as bright in every scene as the cream wall in the owner's photo. Behind the table, the room in the 360°
    // photo, brought to that brightness and softened; behind the studio and the mat, a plain sweep; on the cream shelf,
    // a cream painted wall just behind, a little brighter towards the key, with the props' shadows on it.
    if (uPhoto == 1){ o = photoOut(photoLight()); return; }
    vec3 w;
    if (uBg == 0) w = mix(uWallC, textureLod(uEnvTex, eq(normalize(p - uEye)), uHDR == 1 ? 0. : 2.).rgb*uWallK, .7);
    else if (uBg == 3){ gSeed = p.xy; w = uWallC*mix(.95, 1.03, smoothstep(-500., 400., p.x))*mix(1., propShadow(p, vec3(0, 0, 1)), .5)*scanC(2, p.xy/3000.); }
    // In the photo-studio scenes the wall is lit as the desk is, the cookie's and the props' shadows on it.
    // The curtain: pleats about 7 cm apart, each a soft round fold, the hollows between them in shade; a scanned velvet.
    else if (uBg == 5){
      gSeed = p.xy; gCloth = 1.; float k = 6.2832/70., s = sin(k*p.x), fw = calm(fwidth(p.x*k));
      vec2 cu = p.xy/280.; vec3 cs = scanN(3, cu), n = mapN(normalize(vec3(-.55*cos(k*p.x)*fw, 0, 1)), p, cu, cs.xy);
      vec3 c = uWallC*scanC(3, cu);
      w = lit(c, n, p, .03, cs.z, vec4(0, 0, 0, (.62 + .38*(.5 + .5*s*fw))*(1. - .35*exp(-p.y/35.))), 0., true);
    }
    else if (uBg >= 4){ gSeed = p.xy; gSh = uPropOn == 1 ? mix(1., propShadow(p, vec3(0, 0, 1)), deep(.5)) : 1.; vec2 cu = p.xy/3000.; vec3 cs = scanN(2, cu); w = lit(uWallC*scanC(2, cu), mapN(vec3(0, 0, 1), p, cu, cs.xy), p, .02, cs.z, vec4(0, 0, 0, 1. - .35*exp(-p.y/35.)), 0., true); }
    else w = uWallC*mix(1., .94, smoothstep(0., 1200., p.y));
    o = post(w); return;
  }
  // Out of focus further from the book, as in a photo (with the lens at work, the lens does this from true distances).
  float det = uHDR == 1 ? 1. : 1. - smoothstep(220., 800., length(p.xz));
  vec3 a, tn = vec3(0, 1, 0); float sp = .03, ro = .7;
  if (uBg == 0){
    // Planks of scanned white oak, as scanned: its colour, the relief of its grain and its roughness, along each plank,
    // every plank cut from a different part of the scan; further off, its average.
    float pl = p.z/118., fp = fract(pl); vec2 cu = vec2(p.z, p.x)/500. + floor(pl)*vec2(.37, .61); vec3 cs = scanN(-1, cu);
    a = mix(lin(textureLod(uWood, vec3(cu, 0), 10.).rgb), scanC(-1, cu), det);
    a *= 1. - .45*det*(1. - smoothstep(0., fwidth(pl)*1.5 + .004, min(fp, 1. - fp)));
    tn = mapN(tn, p, cu, cs.xy*det); sp = .22; ro = cs.z;
  } else if (uBg == 1) a = vec3(.72, .72, .70);
  // The desks and the cream shelf: a scanned smooth paint in each one's own colour (white, pale grey, mid grey, cream),
  // its relief and roughness.
  else if (uBg >= 3 && uBg <= 6){
    vec2 cu = p.xz/3000.; vec3 cs = scanN(2, cu);
    a = (uBg == 4 ? vec3(.86, .86, .85) : uBg == 5 ? vec3(.64, .63, .61) : uBg == 6 ? vec3(.52, .53, .54) : vec3(.76, .66, .54))*scanC(2, cu);
    tn = mapN(tn, p, cu, cs.xy*det); sp = uBg == 4 ? .08 : .05; ro = cs.z;
  }
  else {
    // Biblion's A3 mat with 1 cm squares, on a pale table.
    vec2 g = abs(fract(p.xz/10. + .5) - .5)*10.; float w = fwidth(p.x/10.)*10.;
    float ln = (1. - smoothstep(.15, .15 + w*1.2 + .05, min(g.x, g.y)))*(1. - smoothstep(.6, 3., w));
    vec2 m = abs(p.xz) - vec2(210., 148.5); float inMat = 1. - smoothstep(-.5, .5, max(m.x, m.y));
    a = mix(vec3(.72, .72, .70), mix(vec3(.76, .83, .77), vec3(.48, .60, .50), ln), inMat);
  }
  gSeed = p.xz;
  float fs = footDist(p.xz), fo = footAO(fs), fd = fs;
  // Close round the vase and the succulent, little light reaches the shelf, as round the book; the props' shadows. Past the
  // shelf's rounded front edge there is no top.
  if (uBg == 3){
    if (p.z > float(${EDGE - NOSE})) discard;
  }
  // Round the foot of each prop and each book of a set (a turned box: middle, half size, turn), little light reaches the table.
  for (int i = 0; i < 16; i++){
    if (i >= uNFeet) break;
    vec2 d = p.xz - uFeet[i].xy, r = uFeetR[i]; d = vec2(dot(d, r), dot(d, vec2(-r.y, r.x)));
    float e = length(max(abs(d) - uFeet[i].zw, 0.));
    fo *= 1. - .3*exp(-e/5.); fd = min(fd, e);
  }
  if (uBg >= 4) fo *= 1. - .35*exp(-(p.z - uWallZ)/35.);
  if (uPropOn == 1) gSh = mix(1., propShadow(p, vec3(0, 1, 0)), deep(.55));
  gSh *= contact(fs);
  // In a photo: the photo, darkened as much as the book takes of the light here, the key by its shadow and the light from
  // round about at its foot, with the colour the book's sides throw.
  if (uPhoto == 1){
    float kd = dot(uKey, vec3(.2126, .7152, .0722))*soft(uL.y, .7), am = dot(uAmbS, vec3(.2126, .7152, .0722));
    float k = (kd*mix(1., shadowTable(p), deep(.5))*gSh + am*fo)/(kd + am);
    o = photoOut(photoLight()*k*max(vec3(1) + bleed(p.xz), 0.)); return;
  }
  vec3 c = lit(a, tn, p, sp, ro, vec4(0, 0, 0, fo), 0., true)*max(vec3(1) + bleed(p.xz), 0.);
  // What the table mirrors of the book and the props: as much as it is glossy, more at a slant; sharp where they stand
  // on it, blurring as the mirrored point lies further off (how far a point is from the nearest foot stands in for that).
  vec3 V = normalize(uEye - p); float fr = .04 + .96*pow(1. - clamp(V.y, 0., 1.), 5.);
  c += (1. - ro)*fr*textureLod(uRefl, gl_FragCoord.xy*uReflPx, log2(1. + (.6 + fd*ro*.6)*uReflMM)).rgb/uExpo;
  if (uBg == 1 || uBg == 2) c = mix(c, uWallC, smoothstep(250., 640., -p.z));
  // In a photo-studio scene the backdrop throws its own colour onto the desk the same way, most close below it: a red
  // curtain warms the grey desk pink towards the back.
  if (uBg >= 4){ float w = max(p.z - uWallZ, 0.), F = .5*(1. - w/sqrt(w*w + 360000.)); c *= max(vec3(1) + .5*F*(uWallC - dot(uWallC, vec3(.2126, .7152, .0722))), 0.); }
  o = post(c);
}`;
const FS_PICK = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec2 vT;
uniform float uId0, uId1; uniform int uSide; out vec4 o;
void main(){ bool bk = uSide == 1 || (uSide < 0 && !gl_FrontFacing); o = vec4((bk ? uId1 : uId0)/255., bk ? 1. - vT.x : vT.x, vT.y, 1.); }`;
// A picture over the whole target, for passes worked out point by point.
const VS_FULL = `#version 300 es
out vec2 vU;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vU = p; gl_Position = vec4(p*2. - 1., 0., 1.); }`;
// How much of each patch of the shadow picture (four by four of its points) has the book in it, and that times its depth.
const FS_OCC = `#version 300 es
precision highp float;
uniform highp sampler2D uShadowRaw; out vec4 o;
void main(){
  ivec2 b = ivec2(gl_FragCoord.xy)*${SM / OM}; float n = 0., z = 0.;
  for (int i = 0; i < ${SM / OM}; i++) for (int j = 0; j < ${SM / OM}; j++){ float d = texelFetch(uShadowRaw, b + ivec2(i, j), 0).r; if (d < .999){ n += 1.; z += d; } }
  o = vec4(n/${(SM / OM) ** 2}., z/${(SM / OM) ** 2}., 0, 1);
}`;
const FS_DEPTH = `#version 300 es
precision mediump float;
in vec3 vP; in vec3 vN; in vec2 vT; in vec4 vF; in vec4 vB;
// uCut: a prop's glass lets the light through: its shadow is the coloured one (see FS_TINT), not a dark one. A model's
// leaf casts no shadow where it is cut out.
uniform int uCut; uniform mediump sampler2DArray uProp;
void main(){
  int k = int(vB.z + .5);
  if ((uCut == 1 && k == 6) || (k == 8 && texture(uProp, vec3(vT, vF.r*2.)).a < vF.b)) discard;
}`;
// The props' glass seen from the key light: each wall it crosses multiplies the light by its colour, more at a slant,
// and by how it bends the light: together where the glass faces the light, away at its edges. The fourth number keeps
// the nearest glass's distance from the light, so only what lies behind it takes the colour.
const FS_TINT = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec2 vT; in vec4 vF; in vec4 vB;
uniform vec3 uL;
out vec4 o;
void main(){
  if (int(vB.z + .5) != 6) discard;
  float c = abs(dot(normalize(vN), uL));
  o = vec4(pow(vF.rgb, vec3(1./max(c, .15)))*mix(.55, 1.35, pow(c, 8.)), gl_FragCoord.z);
}`;

// 4×4 matrices, by column.
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(f, asp, n, fa) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0]); },
  ortho(r, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  look(e, c, u) { const z = norm(sub(e, c)), x = norm(cross(u, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); },
  move(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); },
  // Undoing a turn-and-move: the turn's mirror across its diagonal, then the move taken back.
  undo(m) {
    const o = new Float32Array(16);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 4 + r] = m[r * 4 + c];
    for (let r = 0; r < 3; r++) o[12 + r] = -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14]);
    o[15] = 1; return o;
  },
  rx(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  ry(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  id: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
};

let gl = null, P = {}, room = {}, mesh = {}, tex = {}, shadow = null, pk = null, frameState = null, aniso = null;
function program(fs, vs = VS) {
  const p = gl.createProgram(), logs = [];
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t);
    gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) logs.push(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`3D drawing could not start: ${logs.join(' ')} ${gl.getProgramInfoLog(p)}`);
  p.u = {};
  return p;
}
const U = (p, n) => (n in p.u ? p.u[n] : (p.u[n] = gl.getUniformLocation(p, n)));
// A mesh: positions, normals, picture coordinates, and for each side the light reaching it from the room and from
// other surfaces (see the bounce below; until that is worked out, the fast picture's own guess).
const VF = 16;
function makeMesh(nv, idx) {
  const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), data = new Float32Array(nv * VF);
  for (let i = 0; i < nv; i++) { data[i * VF + 11] = 1; data[i * VF + 15] = 1; }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 4, 8], [4, 4, 12]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, VF * 4, o * 4); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, vb, ib, data, idx, n: idx.length };
}
function freeMesh(m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); }
const send = (m) => { gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data); };
function put(m, i, p, n, u, v) { const d = m.data, o = i * VF; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = n[0]; d[o + 4] = n[1]; d[o + 5] = n[2]; d[o + 6] = u; d[o + 7] = v; }
function gridIdx(nu, nv) { const a = []; for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const p = i * nv + j, q = p + nv; a.push(p, q, p + 1, q, q + 1, p + 1); } return a; }
// A flat box face from four corners, wound to face along n.
function quads(list) { const idx = []; list.forEach((_, k) => idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3)); return idx; }

function texture(src, srgb = true) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  if (src) fill(t, src, srgb);
  return t;
}
function fill(t, src, srgb = true) {
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.generateMipmap(gl.TEXTURE_2D);
  lens.n = 0;
}
// How a texture array is read: repeating, smoothed between its smaller copies, sharp at a slant.
function arrayLook() {
  const T = gl.TEXTURE_2D_ARRAY;
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(T, k, v);
  if (aniso) gl.texParameterf(T, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
}
// The scanned surfaces (SCANS), two layers each (colour, then normal map and roughness): the oak on unit 16, the rest
// (SCAN_ROWS, in that order) on unit 17, past the 16 that the other pictures take turns on (a phone has at least 32).
// Until the pictures carried in the page are read, stand-ins leave every surface flat in its own plain colour.
const SCAN_ROWS = ['linen', 'bookcloth', 'paint', 'velvet', 'knit'];
function scans() {
  const sets = [[16, ['wood'], 1024, [167, 137, 103, 255]], [17, SCAN_ROWS, 512, [128, 128, 128, 255]]].map(([unit, names, S, c]) => {
    const t = gl.createTexture(), n = names.length * 2, flat = new Uint8Array(4 * n);
    for (let i = 0; i < n; i++) flat.set(i % 2 ? [128, 128, 128, 255] : c, 4 * i);
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); arrayLook();
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 1, 1, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, flat);
    return { unit, t, S, srcs: names.flatMap((k) => [SCANS[k + '_c'], SCANS[k + '_n']]) };
  });
  gl.activeTexture(gl.TEXTURE0);
  const read = (src) => { const i = new Image(); i.src = src; return i.decode().then(() => i); };
  Promise.all(sets.map((st) => Promise.all(st.srcs.map(read)))).then((all) => {
    if (gl.isContextLost()) return;
    all.forEach((ims, k) => {
      const { unit, t, S } = sets[k], c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = S; c.height = S * ims.length;
      ims.forEach((im, i) => x.drawImage(im, 0, S * i, S, S));
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, S, S, ims.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    });
    gl.activeTexture(gl.TEXTURE0);
    lens.n = 0; redraw();
  });
}

function initGL() {
  gl = cv.getContext('webgl2', { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return false;
  aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  P = { book: program(FS_BOOK), room: program(FS_ROOM), pick: program(FS_PICK), depth: program(FS_DEPTH), tint: program(FS_TINT), occ: program(FS_OCC, VS_FULL) };
  gl.useProgram(P.depth); gl.uniform1i(U(P.depth, 'uProp'), 18);
  lensInit();
  // The shadow seen from the window: one depth picture, read two ways.
  const st = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, st);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const cmp = gl.createSampler(), raw = gl.createSampler();
  for (const [s, f] of [[cmp, gl.LINEAR], [raw, gl.NEAREST]]) {
    gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, f); gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, f);
    gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.samplerParameteri(cmp, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.samplerParameteri(cmp, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const ot = gl.createTexture(), of = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, ot);
  // Half floats keep the depth exact enough where the phone can draw into them; otherwise bytes, a little coarser.
  gl.texStorage2D(gl.TEXTURE_2D, Math.log2(OM) + 1, gl.getExtension('EXT_color_buffer_float') ? gl.RGBA16F : gl.RGBA8, OM, OM);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, of);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ot, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  shadow = { tex: st, fb, cmp, raw, otex: ot, ofb: of };
  // The room: the table top and the wall behind it.
  room.table = makeMesh(4, [0, 2, 1, 0, 3, 2]);
  [[-3000, 0, -650], [3000, 0, -650], [3000, 0, 3000], [-3000, 0, 3000]].forEach((p, i) => put(room.table, i, p, [0, 1, 0], 0, 0));
  send(room.table);
  room.wall = makeMesh(4, [0, 1, 2, 0, 2, 3]);
  [[-1500, 0, -650, 0, 1], [1500, 0, -650, 3.6, 1], [1500, 1400, -650, 3.6, -1.6], [-1500, 1400, -650, 0, -1.6]].forEach(([x, y, z, u, v], i) => put(room.wall, i, [x, y, z], [0, 0, 1], u, v));
  send(room.wall);
  // The cream shelf's props, the print's picture, and the props' shadow picture from the key light: made once, as
  // neither the props nor the light ever move.
  // The cream shelf's props: its cloth now, its models when they come. Every scene's and kit's props are made again.
  room.props = []; room.feet = [];
  for (const c of [sceneRoom, kitRoom]) for (const k in c) delete c[k];
  scanSet(CREAM, buildProps()).then((r) => { if (r) { room.props = r.props; room.feet = r.feet; propsCame(); } });
  const pc = document.createElement('canvas'); pc.width = 512; pc.height = 700; paintPrint(pc); room.art = texture(pc);
  const pt = gl.createTexture(), pf = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, pt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
  gl.bindFramebuffer(gl.FRAMEBUFFER, pf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, pt, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  // The glass's coloured light, softer than the shadow so a quarter of its size will do.
  const ct = gl.createTexture(), cf = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, ct); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.getExtension('EXT_color_buffer_float') ? gl.RGBA16F : gl.RGBA8, SM / 4, SM / 4);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, cf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ct, 0);
  room.psh = { tex: pt, fb: pf, ctex: ct, cfb: cf, R: PROP_R, DR: 1800, vp: propVP(), key: '' };
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  propShadows();
  // The room's light, read again into this new graphics context: in the owner's own photo, the room made from it;
  // otherwise the room chosen under Light.
  if (snap) snap.tex = texture(snap.c);
  env.tex = null; envFrom(bg === 'photo' && snap ? snap.room : roomOfMode(lightMode()));
  pk = null;
  scans();
  return true;
}

// Meshes for this book: the cover and leaves bend every frame; the back board stays as built.
function buildMeshes() {
  for (const m of Object.values(mesh)) freeMesh(m);
  shapeKey = ''; BOUNCE.key = ''; BOUNCE.pile = {};
  const L = lay, W = L.W, H = L.H, D = L.D, bd = L.board, z0 = -D / 2, z1 = z0 + bd;
  mesh = {};
  const grid = gridIdx(NS, NY);
  mesh.coverOut = makeMesh(NS * NY, grid);
  mesh.coverIn = makeMesh(NS * NY, grid);
  // The cover's cut edges: head and tail along its length, and the fore-edge.
  const eIdx = [...gridIdx(NS, 2), ...gridIdx(NS, 2).map((i) => i + NS * 2), ...gridIdx(NY, 2).map((i) => i + NS * 4)];
  mesh.coverEdge = makeMesh(NS * 4 + NY * 2, eIdx);
  for (let i = 1; i < 5; i++) mesh[`leaf${i}`] = makeMesh(NS * NY, grid);
  mesh.block = makeMesh(NS * 4 + 4, [...gridIdx(NS, 2), ...gridIdx(NS, 2).map((i) => i + NS * 2), NS * 4, NS * 4 + 1, NS * 4 + 2, NS * 4 + 1, NS * 4 + 3, NS * 4 + 2]);
  mesh.spine = makeMesh(9 * 2, gridIdx(9, 2));
  // The back board: its outside carries the back cover; its inside and edges are plain.
  mesh.back = makeMesh(4, [0, 1, 2, 0, 2, 3]);
  [[W, 0, z0, 0, 1], [0, 0, z0, 1, 1], [0, H, z0, 1, 0], [W, H, z0, 0, 0]].forEach(([x, y, z, u, v], i) => put(mesh.back, i, [x, y, z], [0, 0, -1], u, v));
  send(mesh.back);
  const box = [
    [[[0, 0, z1], [W, 0, z1], [W, H, z1], [0, H, z1]], [0, 0, 1]],
    [[[0, H, z0], [0, H, z1], [W, H, z1], [W, H, z0]], [0, 1, 0]],
    [[[0, 0, z0], [W, 0, z0], [W, 0, z1], [0, 0, z1]], [0, -1, 0]],
    [[[W, 0, z0], [W, H, z0], [W, H, z1], [W, 0, z1]], [1, 0, 0]],
  ];
  mesh.board = makeMesh(16, quads(box));
  box.forEach(([ps, n], k) => ps.forEach((p, i) => put(mesh.board, k * 4 + i, p, n, 0, 0)));
  send(mesh.board);
}
// The book's pictures, painted and handed to the graphics chip; inside pages follow a moment later.
const scratch = document.createElement('canvas');
let paintT = 0;
function buildTextures() {
  for (const t of Object.values(tex)) gl.deleteTexture(t);
  tex = {};
  for (const k of Object.keys(texk)) delete texk[k];
  clearTimeout(paintT);
  const order = faces.map((f) => f.key), first = ['front', 'back', 'spine'];
  const later = order.filter((k) => !first.includes(k));
  for (const k of first) { paint(faceBy(k), scratch, TEXK); tex[k] = texture(scratch); }
  const next = () => {
    const k = later.shift();
    if (!k) return;
    paint(faceBy(k), scratch, TEXK); tex[k] = texture(scratch);
    // The inside can only be seen once the cover moves.
    if (cur.cover > 0) redraw();
    paintT = setTimeout(next, 0);
  };
  paintT = setTimeout(next, 0);
}
function repaint() { for (const f of faces) { paint(f, scratch, texk[f.key] || TEXK); if (tex[f.key]) fill(tex[f.key], scratch); } redraw(); }
// Zoomed in, the pictures in view are painted again with as much detail as the screen can show, up to 12 pixels
// per millimetre; the rest, and all of them once zoomed out, go back to the usual detail to spare memory.
const texk = {};
let sharpT = 0, sharpQ = null;
// One picture per step, so a finger that comes back to the screen is never kept waiting.
function sharpen() {
  if (!gl || !frameState || raf || g) return;
  if (!sharpQ) {
    const W = stage.clientWidth, H = stage.clientHeight, seen = new Set(), most = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    if (cur.zk < 0.98) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const hit = pickAt((W * (i + 0.5)) / 3, (H * (j + 0.5)) / 3); if (hit?.face) seen.add(hit.face.key); }
    sharpQ = [];
    for (const f of faces) {
      if (!tex[f.key]) continue;
      const k = seen.has(f.key) ? clamp(frameState.pxmm * dpr * 1.4, TEXK, Math.min(12, most / Math.max(f.W, f.H))) : TEXK, now = texk[f.key] || TEXK;
      if (k !== now && (Math.abs(Math.log(k / now)) > 0.18 || k === TEXK)) sharpQ[k > now ? 'unshift' : 'push']([f, k]);
    }
  }
  const job = sharpQ.shift();
  if (!job) { sharpQ = null; return; }
  const [f, k] = job;
  paint(f, scratch, k); fill(tex[f.key], scratch);
  if (k === TEXK) delete texk[f.key]; else texk[f.key] = k;
  redraw();
  sharpT = setTimeout(sharpen, 30);
}
const sharpenSoon = () => { clearTimeout(sharpT); sharpQ = null; sharpT = setTimeout(sharpen, 150); };
// One picture at the next frame, however many changes asked for it.
let pending = 0;
// Whether the last picture drawn wants another frame to finish settling.
let settling = false;
function redraw() { if (!pending) pending = requestAnimationFrame(() => { pending = 0; draw(); }); }

// ---------- The shape of each sheet as it lies, bends and turns ----------
function rise(sh, b) { let r = 0; for (let i = 0; i < NB; i++) { const ds = sh.S[i + 1] - sh.S[i], u = (sh.S[i] + ds / 2) / sh.c; r += ds * Math.sin(rad(b * (1 - u) ** 2)); } return r; }
function bendFor(sh, want) { let lo = -89, hi = 89; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (rise(sh, m) < want) lo = m; else hi = m; } return (lo + hi) / 2; }
// Points of a sheet, row by row, from its spine end to its free edge; the corner being pulled leads the turn.
function sheetPoints(sh, a, open) {
  const hinge = sh.zR + (sh.hOpen - sh.zR) * open, flat = Math.abs(Math.cos(rad(a))), side = a < 90 ? 1 : -1;
  const beta = a < 90 ? bendFor(sh, sh.zR - hinge) : -bendFor(sh, sh.zL - hinge), sa = Math.sin(rad(a));
  const rows = [];
  for (let j = 0; j < NY; j++) {
    const yn = j / (NY - 1), y = sh.y0 + yn * sh.h, lag = sh.curl * sa * sh.dir * (0.35 + 1.3 * Math.abs(yn - sh.yg));
    // Open, the cover's spine end slips a little under the first leaf, so no crack shows between them.
    let x = sh.turn === 'cover' ? 1.6 * open : 0, z = hinge;
    const row = [[x, y, hinge]];
    for (let i = 1; i < NS; i++) {
      const s = (sh.S[i - 1] + sh.S[i]) / 2, ds = sh.S[i] - sh.S[i - 1], u = Math.min(1, s / sh.c);
      let t = a + open * flat * (1 - u) ** 2 * beta;
      // Paper never lies quite flat: it bows up from the bend and settles towards its edge.
      if (s > sh.c) t += open * flat * sh.arch * (0.55 - (s - sh.c) / (sh.L - sh.c)) * side;
      t = rad(t - lag * (s / sh.L) ** 1.6);
      x += ds * Math.cos(t); z += ds * Math.sin(t);
      row.push([x, y, z]);
    }
    rows.push(row);
  }
  return rows;
}
function normals(rows) {
  return rows.map((row, j) => row.map((_, i) => {
    const a = row[Math.min(NS - 1, i + 1)], b = row[Math.max(0, i - 1)], c = rows[Math.min(NY - 1, j + 1)][i], d = rows[Math.max(0, j - 1)][i];
    return norm(cross(sub(a, b), sub(c, d)));
  }));
}
function fillSheet(m, sh, rows, ns, off) {
  rows.forEach((row, j) => row.forEach((p, i) => {
    const n = ns[j][i];
    put(m, i * NY + j, off ? [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off] : p, n, sh.S[i] / sh.L, 1 - j / (NY - 1));
  }));
  send(m);
}
function geometry() {
  const L = lay, open = cur.cover / 180;
  for (const sh of L.sheets) {
    const a = sh.turn ? cur[sh.turn] : 0;
    // Which way the page is going; kept while a finger holds it still mid-turn.
    if (sh.turn && Math.abs(tgt[sh.turn] - cur[sh.turn]) > 0.5) sh.dir = Math.sign(tgt[sh.turn] - cur[sh.turn]);
    sh.a = a;
    sh.rows = sheetPoints(sh, a, open);
    sh.ns = normals(sh.rows);
  }
  const [cv0, ...leaves] = L.sheets;
  fillSheet(mesh.coverOut, cv0, cv0.rows, cv0.ns, L.board / 2);
  fillSheet(mesh.coverIn, cv0, cv0.rows, cv0.ns, -L.board / 2);
  // Cover edges: head and tail run its length; the fore-edge runs its height.
  const e = mesh.coverEdge, hb = L.board / 2;
  [[NY - 1, [0, 1, 0]], [0, [0, -1, 0]]].forEach(([j, n], k) => cv0.rows[j].forEach((p, i) => {
    const q = cv0.ns[j][i];
    put(e, k * NS * 2 + i * 2, [p[0] + q[0] * hb, p[1], p[2] + q[2] * hb], n, 0, 0);
    put(e, k * NS * 2 + i * 2 + 1, [p[0] - q[0] * hb, p[1], p[2] - q[2] * hb], n, 0, 0);
  }));
  cv0.rows.forEach((row, j) => {
    const p = row[NS - 1], q = cv0.ns[j][NS - 1], t = norm(sub(p, row[NS - 2]));
    put(e, NS * 4 + j * 2, [p[0] + q[0] * hb, p[1], p[2] + q[2] * hb], t, 0, 0);
    put(e, NS * 4 + j * 2 + 1, [p[0] - q[0] * hb, p[1], p[2] - q[2] * hb], t, 0, 0);
  });
  send(e);
  leaves.forEach((sh, i) => fillSheet(mesh[`leaf${i + 1}`], sh, sh.rows, sh.ns, 0));
  // The page block under the top page that lies on the right: its head and tail follow that page's curve.
  const top = leaves.find((sh) => sh.a < 1) || leaves[leaves.length - 1], row = top.rows[0], b = mesh.block, zb = L.floor;
  const yH = L.inset + L.ph, yT = L.inset;
  row.forEach((p, i) => {
    const x = clamp(p[0], 0, L.lp), zt = Math.max(zb, p[2] - 0.25), u = x / L.lp;
    put(b, i * 2, [x, yH, zb], [0, 1, 0], u, 0); put(b, i * 2 + 1, [x, yH, zt], [0, 1, 0], u, 1);
    put(b, NS * 2 + i * 2, [x, yT, zt], [0, -1, 0], u, 1); put(b, NS * 2 + i * 2 + 1, [x, yT, zb], [0, -1, 0], u, 0);
  });
  const end = row[NS - 1], xe = clamp(end[0], 0, L.lp), ze = Math.max(zb, end[2] - 0.25);
  [[xe, yT, zb, 0, 0], [xe, yH, zb, 1, 0], [xe, yT, ze, 0, 1], [xe, yH, ze, 1, 1]].forEach(([x, y, z, u, v], i) => put(b, NS * 4 + i, [x, y, z], [1, 0, 0], u, v));
  send(b);
  // The spine runs from the back board up to the cover; open, it folds down under the gutter. A hardcover's is rounded.
  const sp = mesh.spine, ztop = L.D / 2 + (L.floor - L.D / 2) * open, len = ztop + L.D / 2 + 0.01, bulge = book.hard ? L.D * 0.12 : L.D * 0.03;
  for (let k = 0; k < 9; k++) {
    const t = k / 8, z = -L.D / 2 + t * len, x = -bulge * Math.sin(Math.PI * t), dxdz = (-bulge * Math.PI * Math.cos(Math.PI * t)) / len, n = norm([-1, 0, dxdz]);
    put(sp, k * 2, [x, 0, z], n, t, 1); put(sp, k * 2 + 1, [x, L.H, z], n, t, 0);
  }
  send(sp);
}

// The colour each side of the book throws onto the table (see bleed in the table's shader): what it reflects of the
// book's own light, less its grey. Lying open, every side is a thin edge of paper and board.
function bleedCols(f) {
  const r = rig(), fp = cur.pose / 90, paper = lin(PAPER), cov = lin(book.c1).map((v, i) => (v + lin(book.c2)[i]) / 2), a = rad(cur.ry), s = Math.sin(a), c = Math.cos(a);
  const sides = [[s, c], [-s, -c], [-c, s], [c, -s]], out = [];
  sides.forEach(([nx, nz], k) => {
    const al = k === 3 ? paper : cov.map((v, i) => v + (paper[i] - v) * fp), kd = softD(nx * LIGHT[0] + nz * LIGHT[2], KEY_S), fd = softD(nx * FILL[0] + nz * FILL[2], FILL_S);
    const e = [0, 1, 2].map((i) => al[i] * (r.K[i] * kd + r.F[i] * fd + (r.S[i] + r.G[i]) / 2)), l = lumOf(...e);
    out.push(...e.map((v) => v - l));
  });
  return out;
}

// ---------- Light bouncing between pages, traced from the paper ----------
// Each corner of the book's mesh looks round itself with a few rays, against the book and the table only. What it sees
// of other surfaces lit by the window lights it warmly; what it sees of the open room, with the room's dim light.
// A little is worked out each frame within a small time allowance; once the book is still, it settles and stops.
const BOUNCE = { key: '', still: 0, pass: 0, cur: 0, done: true, pile: {} };
const SETTLE = 48, WARM = 6;
const TABLE_ALB = { table: [0.39, 0.25, 0.135], studio: [0.72, 0.72, 0.7], mat: [0.62, 0.7, 0.64], cream: [0.76, 0.66, 0.54] };
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
function bounceBuild(list, model, key) {
  const B = BOUNCE, paper = lin(PAPER), coverCol = lin(book.c1).map((v, i) => (v + lin(book.c2)[i]) / 2), up = cur.cover > 0.5;
  let nv = 0;
  B.box = null;
  B.parts = list.map((pt) => {
    const o = pt.o, n = pt.m.data.length / VF, r = { m: pt.m, sh: pt.sh, base: nv, n, sides: [] };
    nv += n;
    // Each mesh keeps its own light from one moment to the next, so nothing starts over when what is shown changes.
    pt.m.lt ||= { D: new Float32Array(n * 2), V: new Float32Array(n), G: new Float32Array(n * 6), O: new Float32Array(n * 2).fill(1), dage: 0, age: [0, 0] };
    r.thin = o.trans ? 0.14 : 0;
    r.alb = o.mode === 2 ? [[0.85, 0.81, 0.73], [0.85, 0.81, 0.73]] : o.trans ? [paper, paper] : [pt.f0 ? coverCol : o.col0 || paper, o.col1 || paper];
    if (o.mode === 2 || pt.m === mesh.back || pt.m === mesh.spine || pt.m === mesh.coverOut) r.sides = [1];
    else if (pt.m === mesh.coverIn && up) r.sides = [-1];
    else if (pt.sh && up) r.sides = pt.sh.a > 0 && pt.sh.a < 180 ? [1, -1] : null;
    return r;
  });
  B.nv = nv;
  B.P = new Float32Array(nv * 3); B.N = new Float32Array(nv * 3);
  const ti = [], tp = [];
  B.parts.forEach((r, k) => r.m.idx.forEach((v, j) => { ti.push(r.base + v); if (j % 3 === 0) tp.push(k); }));
  B.TI = Uint32Array.from(ti); B.TP = Int32Array.from(tp); B.T = tp.length;
  bounceMove(model);
  // A resting page is seen only from above: work out that side alone.
  B.parts.forEach((r) => {
    if (r.sides !== null) return;
    const v = r.base + (r.n >> 1), s = B.N[v * 3 + 1] >= 0 ? 1 : -1, si = s > 0 ? 0 : 1, lt = r.m.lt, pile = r.sh.a ? 'left' : 'right', from = B.pile[pile];
    r.sides = [s];
    // A page newly on top of a pile lies where the one before it lay: it starts from that page's light.
    if (lt.age[si] < WARM && from && from !== r.m && from.lt.age[si] >= WARM) {
      lt.D.set(from.lt.D); lt.V.set(from.lt.V); lt.G.set(from.lt.G); lt.O.set(from.lt.O); lt.dage = from.lt.dage; lt.age[si] = from.lt.age[si];
      for (let i = 0; i < r.n; i++) r.m.data.set(from.data.subarray(i * VF + 8, i * VF + 16), i * VF + 8);
    }
    B.pile[pile] = r.m;
  });
  const org = [];
  B.parts.forEach((r, k) => r.sides.forEach((s) => { for (let i = 0; i < r.n; i++) org.push(i, s, k); }));
  B.O = Int32Array.from(org); B.nO = org.length / 3;
  bvhBuild();
  Object.assign(B, { key, cur: 0, done: false });
}
// The book's corners where they now are, and the boxes round them refitted.
function bounceMove(model) {
  const B = BOUNCE, m = model;
  for (const r of B.parts) {
    const d = r.m.data;
    for (let i = 0; i < r.n; i++) {
      const o = i * VF, x = d[o], y = d[o + 1], z = d[o + 2], a = d[o + 3], b = d[o + 4], c = d[o + 5], g = (r.base + i) * 3;
      B.P[g] = m[0] * x + m[4] * y + m[8] * z + m[12]; B.P[g + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; B.P[g + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      const nx = m[0] * a + m[4] * b + m[8] * c, ny = m[1] * a + m[5] * b + m[9] * c, nz = m[2] * a + m[6] * b + m[10] * c, l = Math.hypot(nx, ny, nz) || 1;
      B.N[g] = nx / l; B.N[g + 1] = ny / l; B.N[g + 2] = nz / l;
    }
  }
  if (B.box) bvhRefit();
  Object.assign(B, { still: 0, done: false });
}
// Boxes within boxes round the triangles, so a ray tests a few dozen of them instead of thousands.
function bvhBuild() {
  const B = BOUNCE, n = B.T, ids = Int32Array.from({ length: n }, (_, i) => i), cen = new Float32Array(n * 3), nodes = [];
  for (let t = 0; t < n; t++) for (let a = 0; a < 3; a++) cen[t * 3 + a] = (B.P[B.TI[t * 3] * 3 + a] + B.P[B.TI[t * 3 + 1] * 3 + a] + B.P[B.TI[t * 3 + 2] * 3 + a]) / 3;
  const build = (lo, hi) => {
    const me = nodes.length;
    nodes.push([lo, hi, -1, -1]);
    if (hi - lo > 4) {
      let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let k = lo; k < hi; k++) for (let a = 0; a < 3; a++) { const c = cen[ids[k] * 3 + a]; if (c < mn[a]) mn[a] = c; if (c > mx[a]) mx[a] = c; }
      const ax = [0, 1, 2].reduce((p, a) => (mx[a] - mn[a] > mx[p] - mn[p] ? a : p), 0);
      ids.set(Array.from(ids.subarray(lo, hi)).sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]), lo);
      const mid = (lo + hi) >> 1;
      nodes[me][2] = build(lo, mid); nodes[me][3] = build(mid, hi);
    }
    return me;
  };
  build(0, n);
  B.ids = ids; B.node = Int32Array.from(nodes.flat()); B.box = new Float32Array(nodes.length * 6); B.stack = new Int32Array(64);
  bvhRefit();
}
function bvhRefit() {
  const B = BOUNCE, nd = B.node, bx = B.box;
  for (let k = nd.length / 4 - 1; k >= 0; k--) {
    const o = k * 6, l = nd[k * 4 + 2], r = nd[k * 4 + 3];
    if (l < 0) {
      bx.fill(Infinity, o, o + 3); bx.fill(-Infinity, o + 3, o + 6);
      for (let j = nd[k * 4]; j < nd[k * 4 + 1]; j++) for (let v = 0; v < 3; v++) { const g = B.TI[B.ids[j] * 3 + v] * 3; for (let a = 0; a < 3; a++) { const x = B.P[g + a]; if (x < bx[o + a]) bx[o + a] = x; if (x > bx[o + 3 + a]) bx[o + 3 + a] = x; } }
    } else for (let a = 0; a < 3; a++) { bx[o + a] = Math.min(bx[l * 6 + a], bx[r * 6 + a]); bx[o + 3 + a] = Math.max(bx[l * 6 + 3 + a], bx[r * 6 + 3 + a]); }
  }
}
// The nearest triangle along a ray, closer than tmax (any one, for a shadow): kept in hit.
const hit = { t: 0, j: -1, u: 0, v: 0 };
function trace(ox, oy, oz, dx, dy, dz, tmax, any) {
  const B = BOUNCE, bx = B.box, nd = B.node, P = B.P, st = B.stack, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  let sp = 0; st[sp++] = 0; hit.t = tmax; hit.j = -1;
  while (sp) {
    const k = st[--sp], o = k * 6;
    let a = (bx[o] - ox) * ix, b = (bx[o + 3] - ox) * ix, tn = Math.min(a, b), tf = Math.max(a, b);
    a = (bx[o + 1] - oy) * iy; b = (bx[o + 4] - oy) * iy; tn = Math.max(tn, Math.min(a, b)); tf = Math.min(tf, Math.max(a, b));
    a = (bx[o + 2] - oz) * iz; b = (bx[o + 5] - oz) * iz; tn = Math.max(tn, Math.min(a, b)); tf = Math.min(tf, Math.max(a, b));
    if (tf < Math.max(tn, 0) || tn > hit.t) continue;
    if (nd[k * 4 + 2] >= 0) { st[sp++] = nd[k * 4 + 2]; st[sp++] = nd[k * 4 + 3]; continue; }
    for (let q = nd[k * 4]; q < nd[k * 4 + 1]; q++) {
      const j = B.ids[q], p0 = B.TI[j * 3] * 3, p1 = B.TI[j * 3 + 1] * 3, p2 = B.TI[j * 3 + 2] * 3;
      const e1x = P[p1] - P[p0], e1y = P[p1 + 1] - P[p0 + 1], e1z = P[p1 + 2] - P[p0 + 2], e2x = P[p2] - P[p0], e2y = P[p2 + 1] - P[p0 + 1], e2z = P[p2 + 2] - P[p0 + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-9 && det < 1e-9) continue;
      const id = 1 / det, tx = ox - P[p0], ty = oy - P[p0 + 1], tz = oz - P[p0 + 2], u = (tx * px + ty * py + tz * pz) * id;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * id;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * id;
      if (t > 1e-3 && t < hit.t) { hit.t = t; hit.j = j; hit.u = u; hit.v = v; if (any) return true; }
    }
  }
  return hit.j >= 0;
}
// Can this point see a spot of the window? The spot moves round the window from one look to the next, so shadows come out soft.
// Every point looks the same ways at each step, so an early answer is smooth and only a little off, never blotchy.
function seesWindow(x, y, z, i) {
  const qx = (halton(i, 2) * 2 - 1) * WHX, qy = (halton(i, 3) * 2 - 1) * WHY;
  let dx = WC[0] + WT[0] * qx + WB[0] * qy - x, dy = WC[1] + WT[1] * qx + WB[1] * qy - y, dz = WC[2] + WT[2] * qx + WB[2] * qy - z;
  const d = Math.hypot(dx, dy, dz);
  return !trace(x, y, z, dx / d, dy / d, dz / d, d, true);
}
// How much a new answer counts: the first few are averaged out of sight; while the book moves, new answers lead;
// once it stops, everything since is averaged afresh, so no trace of where a page was is left behind.
// Once still, what was seen while moving counts as three passes, so stopping brings no sudden change.
const weigh = (age, still) => (age < WARM ? 1 / (age + 1) : still ? 1 / (still + 3) : 0.3);
// One step of the look round: window light on each corner first, then what each side sees.
function bounceStep(ms) {
  const B = BOUNCE;
  if (B.done) return false;
  const t0 = performance.now(), r = rig(), W = r.K, P = B.P, N = B.N, total = B.nv + B.nO;
  // While the book moves, every pass looks along the same rays, so the light changes only as the book does and never
  // flickers; once it is still, new rays each pass refine it.
  const rays = 2, seq = B.still ? B.pass : 0;
  let pi = 0;
  while (performance.now() - t0 < ms && !B.done) {
    for (let q = 0; q < 24 && !B.done; q++) {
      const i = B.cur;
      if (i < B.nv) {
        while (pi + 1 < B.parts.length && B.parts[pi + 1].base <= i) pi++;
        while (B.parts[pi].base > i) pi--;
        const r = B.parts[pi], lt = r.m.lt, li = i - r.base, k = weigh(lt.dage, B.still);
        const g = i * 3, ndl = N[g] * LIGHT[0] + N[g + 1] * LIGHT[1] + N[g + 2] * LIGHT[2], s = ndl >= 0 ? 0.05 : -0.05;
        // While the book moves there is no time to average, so each look takes three spots of the window at once.
        const looks = B.still ? 1 : 3;
        let vis = 0;
        for (let w = 0; w < looks; w++) vis += seesWindow(P[g] + N[g] * s, P[g + 1] + N[g + 1] * s, P[g + 2] + N[g + 2] * s, seq * 3 + w + 1) ? 1 / looks : 0;
        lt.V[li] += (vis - lt.V[li]) * k;
        lt.D[li * 2] += (clamp((ndl + 0.2) / 1.2, 0, 1) * vis - lt.D[li * 2]) * k; lt.D[li * 2 + 1] += (clamp((0.2 - ndl) / 1.2, 0, 1) * vis - lt.D[li * 2 + 1]) * k;
      } else {
        const o = i - B.nv, li = B.O[o * 3], s = B.O[o * 3 + 1], r0 = B.parts[B.O[o * 3 + 2]], lt0 = r0.m.lt, si = s > 0 ? 0 : 1, v = r0.base + li, g = v * 3;
        const nx = N[g] * s, ny = N[g + 1] * s, nz = N[g + 2] * s, ox = P[g] + nx * 0.05, oy = P[g + 1] + ny * 0.05, oz = P[g + 2] + nz * 0.05;
        const ax = Math.abs(nx) < 0.9 ? [1, 0, 0] : [0, 1, 0], t1 = norm(cross(ax, [nx, ny, nz])), t2 = cross([nx, ny, nz], t1);
        let rr0 = 0, gr = 0, b = 0, free = 0;
        for (let n = 0; n < rays; n++) {
          const h = seq * rays + n + 1, u1 = halton(h, 2), u2 = halton(h, 3), rr = Math.sqrt(u1), ph = 6.2832 * u2, c = Math.sqrt(1 - u1);
          const dx = t1[0] * rr * Math.cos(ph) + t2[0] * rr * Math.sin(ph) + nx * c, dy = t1[1] * rr * Math.cos(ph) + t2[1] * rr * Math.sin(ph) + ny * c, dz = t1[2] * rr * Math.cos(ph) + t2[2] * rr * Math.sin(ph) + nz * c;
          if (trace(ox, oy, oz, dx, dy, dz, 1e5, false)) {
            // Another surface: window light on the side seen, some through thin paper from the other side, and what that side already gathered.
            const j = hit.j, pt = B.parts[B.TP[j]], L = pt.m.lt, a = B.TI[j * 3] - pt.base, bb = B.TI[j * 3 + 1] - pt.base, cc = B.TI[j * 3 + 2] - pt.base, w0 = 1 - hit.u - hit.v;
            const A = pt.base * 3, back = dx * (N[A + a * 3] * w0 + N[A + bb * 3] * hit.u + N[A + cc * 3] * hit.v) + dy * (N[A + a * 3 + 1] * w0 + N[A + bb * 3 + 1] * hit.u + N[A + cc * 3 + 1] * hit.v) + dz * (N[A + a * 3 + 2] * w0 + N[A + bb * 3 + 2] * hit.u + N[A + cc * 3 + 2] * hit.v) > 0 ? 1 : 0;
            const al = pt.alb[back], f = 1 - back, D = L.D, G = L.G;
            const lt = D[a * 2 + back] * w0 + D[bb * 2 + back] * hit.u + D[cc * 2 + back] * hit.v + pt.thin * (D[a * 2 + f] * w0 + D[bb * 2 + f] * hit.u + D[cc * 2 + f] * hit.v);
            const ia = a * 6 + back * 3, ib = bb * 6 + back * 3, ic = cc * 6 + back * 3;
            rr0 += al[0] * (W[0] * lt + G[ia] * w0 + G[ib] * hit.u + G[ic] * hit.v); gr += al[1] * (W[1] * lt + G[ia + 1] * w0 + G[ib + 1] * hit.u + G[ic + 1] * hit.v); b += al[2] * (W[2] * lt + G[ia + 2] * w0 + G[ib + 2] * hit.u + G[ic + 2] * hit.v);
          } else {
            // Past the book: the table below (unless the ray runs off its edge) or the open room.
            free++;
            const t = dy < 0 && oy > 0 ? -oy / dy : -1, x = ox + dx * t, z = oz + dz * t;
            const c = t < 0 ? skyRay(r, dx, dy, dz) : x > -3000 && x < 3000 && z > -650 && z < 3000 ? tableRay(r, seesWindow(x, 0.05, z, h)) : [0, 0, 0];
            rr0 += c[0]; gr += c[1]; b += c[2];
          }
        }
        const G = lt0.G, p = li * 6 + si * 3, k = weigh(lt0.age[si], B.still);
        lt0.O[li * 2 + si] += (free / rays - lt0.O[li * 2 + si]) * k;
        G[p] += (rr0 / rays - G[p]) * k; G[p + 1] += (gr / rays - G[p + 1]) * k; G[p + 2] += (b / rays - G[p + 2]) * k;
      }
      if (++B.cur === total) {
        B.cur = 0; B.pass++; B.still++;
        for (const r of B.parts) { r.m.lt.dage++; for (const s of r.sides) r.m.lt.age[s > 0 ? 0 : 1]++; }
        if (B.still > SETTLE) B.done = true;
      }
    }
  }
  return !B.done;
}
// What is shown follows what was found a little each frame, so no corner's light jumps from one frame to the next.
// A side shown traced for the first time starts from the room's light the quick guess gave it, so it glides over too.
const FOLLOW = 0.15;
function bounceShow() {
  const B = BOUNCE, { S, G: Gd } = rig();
  let busy = false;
  for (const r of B.parts || []) {
    const lt = r.m.lt, d = r.m.data;
    let changed = false;
    for (const s of r.sides) {
      const si = s > 0 ? 0 : 1;
      if (lt.age[si] < WARM) continue;
      for (let i = 0; i < r.n; i++) {
        const at = i * VF + 8 + si * 4, p = i * 6 + si * 3;
        if (d[at + 3] > -0.5) {
          const g = (r.base + i) * 3, ny = B.N[g + 1] * s, ndl = (B.N[g] * LIGHT[0] + B.N[g + 1] * LIGHT[1] + B.N[g + 2] * LIGHT[2]) * s;
          const up = 0.5 + 0.5 * ny, face = 0.3 * clamp(0.5 + 0.5 * ndl, 0, 1), ao = d[at + 3];
          for (let c = 0; c < 3; c++) d[at + c] = (Gd[c] + (S[c] - Gd[c]) * up + S[c] * face) * ao;
        }
        // Traced: the fourth number says so (below -1) and how open the point is to the light from round about.
        const op = -1 - lt.O[i * 2 + si];
        if (d[at + 3] !== op) { d[at + 3] = op; changed = true; }
        for (let c = 0; c < 3; c++) {
          const e = lt.G[p + c] - d[at + c];
          if (e === 0) continue;
          changed = true;
          if (Math.abs(e) < 0.002) d[at + c] = lt.G[p + c]; else { d[at + c] += e * FOLLOW; busy = true; }
        }
      }
    }
    if (changed) send(r.m);
  }
  return busy;
}

// ---------- The camera, the book's place on the table, and one frame ----------
// A long lens, as in the owner's photo (about a 135 mm lens on a full-frame camera): little perspective, so the book
// keeps its true shape and the background stands close behind it.
const FOV = rad(10.5);
let dpr = 1;
function camera() {
  const L = lay, open = cur.cover / 180, pose = rad(cur.pose), asp = cv.width / cv.height, t = Math.tan(FOV / 2);
  const fit = (h, w) => Math.max(h / 2 / t, w / 2 / (t * asp));
  const shut = fit(TALLEST * 1.45, WIDEST * 2.2);
  let dist = shut + (fit(TALLEST * 1.2, WIDEST * 2.5) - shut) * open;
  // The book tips back onto its back cover as it opens, turning about the back cover's bottom edge.
  const yc = Math.cos(pose) * (L.H / 2) + Math.sin(pose) * (L.D / 2), zc = -Math.sin(pose) * (L.H / 2) + Math.cos(pose) * (L.D / 2);
  // A book taken out of a set stands at (ox, oz) in front of it.
  // Turned over (flip, shut and lying only), it rolls about its own length, lifted just clear of the table on the way.
  const fl = rad(cur.flip), lift = (L.W / 2) * Math.abs(Math.sin(fl)) + (L.D / 2) * (Math.abs(Math.cos(fl)) - 1);
  const turn = M4.mul(M4.move(L.W / 2, 0, lift), M4.mul(M4.ry(fl), M4.move(-L.W / 2, 0, 0)));
  const model = M4.mul(M4.move(cur.ox, 0, cur.oz), M4.mul(M4.ry(rad(cur.ry)), M4.mul(M4.move(-(L.W / 2) * (1 - open), 0, -zc), M4.mul(M4.rx(-pose), M4.mul(M4.move(0, 0, L.D / 2), turn)))));
  // Zoomed in, the camera comes nearer along its line of sight and looks at a point moved from the book's middle. A set
  // is framed whole (sf = 1) and seen from vy degrees round; a book of it, taken out, is framed as one alone (sf = 0).
  const el = rad(-cur.rx), k = cur.zk, sf = SH.set ? cur.sf : 0, bx = SH.box;
  let target = [cur.ox + cur.zx, yc * 0.92 + cur.zy, cur.oz + cur.zz];
  if (sf > 0) {
    // Seen from above, the set's depth counts as much as its height.
    const sd = fit(Math.max(bx.h * 1.7, (bx.h * Math.cos(el) + bx.d * Math.sin(el)) * 1.3), bx.w * 1.3);
    target = [target[0] + (bx.x - target[0]) * sf, target[1] + (bx.h * 0.42 - target[1]) * sf, target[2] + (bx.z - target[2]) * sf];
    dist += (sd - dist) * sf;
  }
  const vy = rad(cur.vy), eye = [target[0] + dist * k * Math.cos(el) * Math.sin(vy), target[1] + dist * k * Math.sin(el), target[2] + dist * k * Math.cos(el) * Math.cos(vy)];
  const vp = M4.mul(M4.persp(FOV, asp, dist * k * 0.2, dist * k + 2600), M4.look(eye, target, [0, 1, 0]));
  const R = 0.5 * Math.hypot(2 * L.W, L.H, L.D) + 20, lc = [cur.ox, yc, cur.oz], le = lc.map((v, i) => v + LIGHT[i] * 700);
  const lvp = M4.mul(M4.ortho(R, 700 - R - 60, 700 + R + 60), M4.look(le, lc, [0, 1, 0]));
  const fp = cur.pose / 90;
  // Lying down, the book takes its width again when open (both halves), its own width shut.
  // Lifted to be turned over, it touches nothing.
  const foot = lift > 1 ? [1e5, 1e5, 0, 0] : [cur.ox, cur.oz, (L.W / 2) * (1 + open * fp), (L.D / 2) * (1 - fp) + (L.H / 2) * fp];
  return { model, vp, eye, target, lvp, R, DR: 2 * R + 120, foot, footH: L.H * (1 - fp) + L.D * fp, el, ty: yc * 0.92, dist0: dist, pxmm: cv.clientHeight / (2 * dist * k * t), pxmm0: cv.clientHeight / (2 * dist * t) };
}
// Only the top page of each pile is drawn, with any page on the move: pages lying a hair apart under it are hidden anyway.
function shown() {
  const leaves = lay.sheets.slice(1), right = leaves.find((sh) => sh.a === 0), left = leaves.filter((sh) => sh.a === 180).pop();
  return leaves.map((sh, i) => [sh, i + 1]).filter(([sh]) => sh === right || sh === left || (sh.a > 0 && sh.a < 180));
}
const BG = { table: 0, studio: 1, mat: 2, cream: 3, white: 4, curtain: 5, grey: 6, photo: 7 };
// The light meter, as a photographer reads it off a white card: what a white card at the book receives from the same
// lights the shaders use, facing up (as open pages) and facing front (as a standing cover). The exposure is set once
// from the brighter, so lit white paper prints just under full white (about 241, as in the owner's cream photo) in every
// scene, and the picture never brightens or dims as the view or the book moves (owner's choice, 9 Dec 2026).
const PAPER_LUM = 0.836;
function exposure() {
  const r = rig(), ck = COOKIES[shadeNow()], sun = ck ? SUNK : [1, 1], K = ck ? r.K.map((v, i) => v * SUN[i]) : r.K, tS = ck ? SHADE : [1, 1, 1];
  const card = (n) => {
    const ndl = dot(n, LIGHT), dif = ck ? 1.2 * softD(ndl, 0.15) : softD(ndl, 0.7), up = 0.5 + 0.5 * n[1], ir = irrJS(env.sh, turnY(n, -env.turn));
    return lumOf(...[0, 1, 2].map((i) => {
      const round = (r.G[i] + (r.S[i] - r.G[i]) * up) * tS[i] * (1 - r.P) + ir[i] * r.A * r.P;
      return K[i] * dif * sun[0] + (round + r.F[i] * softD(dot(n, FILL), 0.8) + r.R[i] * Math.max(dot(n, RIM), 0)) * sun[1];
    }));
  };
  return 1 / (PAPER_LUM * Math.max(card([0, 1, 0]), card([0, 0, 1])));
}
function setCommon(p, f) {
  gl.useProgram(p);
  gl.uniform3fv(U(p, 'uL'), LIGHT); gl.uniform3fv(U(p, 'uEye'), f.eye);
  const r = rig();
  gl.uniform3fv(U(p, 'uWC'), WC); gl.uniform1f(U(p, 'uKeyD'), Math.hypot(WC[0], WC[1] - lay.H / 2, WC[2])); gl.uniform1f(U(p, 'uAmbK'), r.A); gl.uniform1f(U(p, 'uRoomP'), r.P);
  gl.uniform3fv(U(p, 'uKey'), r.K); gl.uniform3fv(U(p, 'uFillC'), r.F); gl.uniform3fv(U(p, 'uRimC'), r.R); gl.uniform3fv(U(p, 'uAmbS'), r.S); gl.uniform3fv(U(p, 'uAmbG'), r.G);
  gl.uniform3fv(U(p, 'uFillD'), FILL); gl.uniform3fv(U(p, 'uRimD'), RIM); gl.uniform3fv(U(p, 'uRimP'), RIM.map((v, i) => v * 900 + (i === 1 ? lay.H / 2 : 0)));
  gl.uniform1f(U(p, 'uTurn'), env.turn); gl.uniform3fv(U(p, 'uSH'), env.sh);
  gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, env.tex); gl.uniform1i(U(p, 'uEnvTex'), 6); gl.uniform1i(U(p, 'uWood'), 16); gl.uniform1i(U(p, 'uScan'), 17); gl.uniform1i(U(p, 'uProp'), 18);
  gl.uniformMatrix4fv(U(p, 'uLightVP'), false, f.lvp); gl.uniformMatrix4fv(U(p, 'uVP'), false, f.vp);
  gl.uniform1i(U(p, 'uShadow'), 2); gl.uniform1i(U(p, 'uShadowRaw'), 3);
  gl.uniform1f(U(p, 'uSR'), f.R); gl.uniform1f(U(p, 'uDR'), f.DR); gl.uniform1f(U(p, 'uExpo'), exposure()); gl.uniform1i(U(p, 'uHDR'), lens.live ? 1 : 0); gl.uniform1f(U(p, 'uSpin'), lens.n * 2.39996);
  sceneUniforms(p);
}
let pulse = null;
function pulseAmp() {
  if (!pulse) return 0;
  const t = (performance.now() - pulse.t0) / 1000;
  if (t > 4.4) { pulse = null; return 0; }
  return t < 0.4 ? 0.001 : 0.5 - 0.5 * Math.cos(((t - 0.4) / 1.1) * 2 * Math.PI) + 0.001;
}
// Hands a face's read facts to the shader: up to 16 boxes, and which of them pulse.
function markUniforms(p, face, k, arr) {
  const list = face ? face.marks.slice(0, 16) : [];
  list.forEach((m, i) => arr.set([m.x / face.W, m.y / face.H, m.w / face.W, m.h / face.H], (k * 16 + i) * 4));
  gl.uniform1i(U(p, `uN${k}`), list.length);
  gl.uniform1i(U(p, `uP${k}`), pulse ? list.reduce((b, m, i) => (m.f === pulse.f ? b | (1 << i) : b), 0) : 0);
  gl.uniform2fv(U(p, `uMM${k}`), face ? [face.W, face.H] : [100, 100]);
}
function material(p, f0, f1, o = {}) {
  const arr = new Float32Array(128), A = faceBy(f0), B = f1 && faceBy(f1);
  gl.uniform1i(U(p, 'uMode'), o.mode || 0); gl.uniform1i(U(p, 'uSide'), o.side ?? -1);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, (A && tex[f0]) || null);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (B && tex[f1]) || null);
  gl.uniform1i(U(p, 'uTex0'), 0); gl.uniform1i(U(p, 'uTex1'), 1);
  gl.uniform1f(U(p, 'uUse0'), A && tex[f0] ? 1 : 0); gl.uniform1f(U(p, 'uUse1'), B && tex[f1] ? 1 : 0);
  gl.uniform3fv(U(p, 'uCol0'), o.col0 || lin(PAPER)); gl.uniform3fv(U(p, 'uCol1'), o.col1 || lin(PAPER));
  gl.uniform1f(U(p, 'uGl0'), o.gl0 || 0); gl.uniform1f(U(p, 'uGl1'), o.gl1 || 0);
  gl.uniform4fv(U(p, 'uShape'), o.shape || [-1, 0, 0, 0]); gl.uniform1f(U(p, 'uTrans'), o.trans || 0); gl.uniform1f(U(p, 'uGrain'), o.grain ?? 0.05); gl.uniform1f(U(p, 'uLines'), o.lines || 1); gl.uniform1f(U(p, 'uCloth'), o.cloth ? 1 : 0);
  markUniforms(p, A, 0, arr); markUniforms(p, B, 1, arr);
  gl.uniform4fv(U(p, 'uMk'), arr);
}
const drawMesh = (m) => { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); };
// A prop with pictures of its own (a Poly Haven model) binds them first, on unit 18.
const drawProp = (m) => { if (m.tex) { gl.activeTexture(gl.TEXTURE18); gl.bindTexture(gl.TEXTURE_2D_ARRAY, m.tex); } drawMesh(m); };
// Every part of the book with what it shows, for the picture, the shadow and the finger.
function parts() {
  const b = book, edge = lin(b.hard ? b.c1 : '#e6dfd0'), card = lin('#efe6d4'), gloss = b.gloss, cloth = b.art === 'cloth';
  // Hinge groove and rolled edges: a hard cover's are wider and further from the spine than a paperback's.
  const shape = (spine) => [spine, b.hard ? 9 : 6.5, b.hard ? 1.1 : 0.6, gloss];
  const list = [
    { m: mesh.back, f0: 'back', o: { side: 0, gl0: gloss, grain: 0.06, shape: shape(1), cloth } },
    { m: mesh.board, f0: '', o: { side: 0, col0: card, grain: 0.06 } },
    { m: mesh.spine, f0: 'spine', o: { side: 0, gl0: gloss, grain: 0.06, cloth } },
    { m: mesh.block, f0: '', o: { side: 0, mode: 2, lines: (lay.D - 2 * lay.board) / 0.32 } },
    { m: mesh.coverOut, f0: 'front', o: { side: 0, gl0: gloss, grain: 0.06, shape: shape(0), cloth } },
    { m: mesh.coverIn, f0: '', f1: 'inside', o: { side: 1, col1: card, grain: 0.06 } },
    { m: mesh.coverEdge, f0: '', o: { side: 0, col0: edge, grain: 0, cloth: cloth && b.hard } },
  ];
  for (const [sh, i] of shown()) list.push({ m: mesh[`leaf${i}`], sh, f0: sh.f0, f1: sh.f1, o: { trans: 1, gl0: 0.04, gl1: 0.04, grain: 0.04 } });
  return list;
}
// The shadow picture, seen from the window, and the book's cover of it averaged for the table.
function shadows(f, list) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fb);
  gl.viewport(0, 0, SM, SM);
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
  gl.useProgram(P.depth);
  gl.uniformMatrix4fv(U(P.depth, 'uVP'), false, f.lvp); gl.uniformMatrix4fv(U(P.depth, 'uModel'), false, f.model);
  for (const x of list) drawMesh(x.m);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  // The book's cover of the shadow picture, and its averages ever wider.
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.ofb);
  gl.viewport(0, 0, OM, OM);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(P.occ);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, shadow.tex); gl.bindSampler(3, shadow.raw); gl.uniform1i(U(P.occ, 'uShadowRaw'), 3);
  gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindTexture(gl.TEXTURE_2D, shadow.otex); gl.generateMipmap(gl.TEXTURE_2D);
}
// What the book's shape and shadows were last worked out for: tilting the view or a pulsing mark moves nothing, so both are kept.
let shapeKey = '';
function draw() {
  if (!gl || !lay || gl.isContextLost()) return;
  const key = [cur.pose, cur.cover, cur.flip, cur.l0, cur.l1, cur.l2, cur.ry, cur.ox, cur.oz, ...lay.sheets.map((s) => `${s.dir} ${s.yg}`)].join();
  const moved = key !== shapeKey;
  if (moved) geometry();
  let f = camera();
  const f0 = f;
  frameState = f;
  // A book's props slide aside as it opens; their shadow picture follows.
  if (kitProps()) propShadows();
  // In a set, the book itself is drawn only once it has been taken out; until then it is one of the set's still books.
  const live = liveShown(), list = live ? parts() : [];
  if (moved || live !== shadow.live) { shapeKey = key; shadow.live = live; shadows(f, list); }
  // The light bouncing between pages: looked for again when what is shown changes, followed as it moves.
  let more = false;
  if (live) {
    const bkey = [book.id, bg, cur.cover > 0.5, ...shown().map((x) => x[1])].join();
    if (bkey !== BOUNCE.key) bounceBuild(list, f.model, bkey); else if (moved) bounceMove(f.model);
    more = bounceStep(raf ? 3 : 6);
    more = bounceShow() || more;
  }
  // The picture.
  gl.enable(gl.DEPTH_TEST);
  const L = lensSize(), vkey = [key, ...f.eye, ...f.target, bg, shadeNow(), book.id, cv.width, cv.height, SH.key, cur.lift].join();
  if (L) { f = lensBegin(f, vkey === lens.key && !moved && !more && !pulse); lens.key = vkey; } else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); }
  gl.clearColor(0.17, 0.14, 0.12, 1e5); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shadow.tex); gl.bindSampler(2, shadow.cmp);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, shadow.tex); gl.bindSampler(3, shadow.raw);
  setCommon(P.room, f);
  gl.uniformMatrix4fv(U(P.room, 'uModel'), false, M4.id);
  const wl = wall(); gl.uniform3fv(U(P.room, 'uWallC'), wl.C); gl.uniform1f(U(P.room, 'uWallK'), wl.K);
  gl.uniform1i(U(P.room, 'uBg'), BG[bg]); gl.uniform4fv(U(P.room, 'uFoot'), live ? f.foot : [1e5, 1e5, 0, 0]); gl.uniform1f(U(P.room, 'uFootH'), f.footH); gl.uniform2fv(U(P.room, 'uFR'), [Math.cos(rad(cur.ry)), Math.sin(rad(cur.ry))]);
  gl.uniform3fv(U(P.room, 'uBleed'), bleedCols(f));
  gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, shadow.otex); gl.uniform1i(U(P.room, 'uOcc'), 11);
  // The props' picture and shadow, on units of their own.
  const sc = sceneOf(bg), sp = sc && sceneProps(bg), kit = kitProps();
  gl.uniform1f(U(P.room, 'uWallZ'), sc ? sc.wallZ : -1e4);
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, room.art); gl.uniform1i(U(P.room, 'uArt'), 7);
  gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, room.psh.tex); gl.bindSampler(8, shadow.cmp); gl.uniform1i(U(P.room, 'uPropSh'), 8);
  gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, room.psh.tex); gl.bindSampler(9, shadow.raw); gl.uniform1i(U(P.room, 'uPropRaw'), 9);
  gl.uniformMatrix4fv(U(P.room, 'uPropVP'), false, room.psh.vp); gl.uniform1f(U(P.room, 'uPropR'), room.psh.R); gl.uniform1f(U(P.room, 'uPropDR'), room.psh.DR);
  gl.uniform1i(U(P.room, 'uPropOn'), room.psh.on ? 1 : 0);
  const feet = (bg === 'cream' ? room.feet : sc ? sp.feet : []).concat(kit ? kit.feet : []).map((q) => [q, [1, 0]]).concat(setFeet()).slice(0, 16);
  gl.uniform1i(U(P.room, 'uNFeet'), feet.length);
  if (feet.length) { gl.uniform4fv(U(P.room, 'uFeet'), feet.flatMap((q) => q[0])); gl.uniform2fv(U(P.room, 'uFeetR'), feet.flatMap((q) => q[1])); }
  if (bg !== 'photo') mirror(f, L, live ? list : [], bg === 'cream' || sc ? (sc ? sp.props : room.props) : [], kit);
  gl.uniform1i(U(P.room, 'uPhoto'), bg === 'photo' ? 1 : 0);
  if (bg === 'photo') {
    const W = cv.width, H = cv.height, s = Math.max(W / snap.w, H / snap.h), dw = snap.w * s, dh = snap.h * s;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, snap.tex); gl.uniform1i(U(P.room, 'uPhotoTex'), 15);
    gl.uniform4fv(U(P.room, 'uPhotoFit'), [1 / dw, 1 / dh, -(W - dw) / 2 / dw, -(H - dh) / 2 / dh]);
    gl.uniform1f(U(P.room, 'uFocusD'), Math.hypot(...f.eye.map((v, i) => v - f.target[i])));
  }
  gl.uniform1i(U(P.room, 'uWall'), 0); drawMesh(room.table);
  // On the cream shelf the wall stands just behind, as in the owner's photo, with its props; elsewhere the room is
  // further off.
  if (bg === 'cream' || sc) gl.uniformMatrix4fv(U(P.room, 'uModel'), false, M4.move(0, 0, (sc ? sc.wallZ : WALL_Z) + 650));
  gl.uniform1i(U(P.room, 'uWall'), 1); drawMesh(room.wall);
  if (bg === 'cream' || sc) {
    gl.uniformMatrix4fv(U(P.room, 'uModel'), false, M4.id); gl.uniform1i(U(P.room, 'uWall'), 2);
    for (const m of sc ? sp.props : room.props) drawProp(m);
  }
  // The book's own small props, by its subject.
  if (kit) { gl.uniform1i(U(P.room, 'uWall'), 2); for (const p of kit.parts) { gl.uniformMatrix4fv(U(P.room, 'uModel'), false, M4.move(p.x, 0, 0)); drawProp(p.m); } }
  setCommon(P.book, f);
  gl.uniform1i(U(P.book, 'uPropOn'), room.psh.on ? 1 : 0); gl.uniform1i(U(P.book, 'uPropSh'), 8); gl.uniform1i(U(P.book, 'uPropRaw'), 9);
  gl.uniformMatrix4fv(U(P.book, 'uPropVP'), false, room.psh.vp); gl.uniform1f(U(P.book, 'uPropR'), room.psh.R); gl.uniform1f(U(P.book, 'uPropDR'), room.psh.DR);
  gl.uniform1f(U(P.book, 'uAll'), reading ? 1 : 0); gl.uniform1f(U(P.book, 'uPulse'), pulseAmp());
  if (SH.set) shelfDraw(P.book);
  gl.uniformMatrix4fv(U(P.book, 'uModel'), false, f.model);
  // The book's points are marked, for the smear to follow its turns.
  if (L) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); }
  for (const x of list) { material(P.book, x.f0, x.f1, x.o); drawMesh(x.m); }
  gl.disable(gl.STENCIL_TEST);
  glassPass(L, [...(bg === 'cream' || sc ? (sc ? sp.props : room.props).map((m) => [m, M4.id]) : []), ...(kit ? kit.parts.map((p) => [p.m, M4.move(p.x, 0, 0)]) : [])]);
  gl.bindVertexArray(null);
  gl.bindSampler(2, null); gl.bindSampler(3, null);
  if (L && lensEnd(f, f0)) more = true;
  // Still settling: one more look round next frame, unless the book is already moving and drawing anyway (the moving
  // frames hand over to this when they stop).
  settling = more;
  if (more && !raf) redraw();
}
// The book and the props seen in the table as in a mirror: drawn again from below it (the view turned upside down about
// the table), at half size, into a picture of their light whose smaller copies are blurred ones. The table then shows it
// (see the table's shader). Where nothing is mirrored the picture is empty, so blurred it fades out at the edges.
const refl = { w: 0, h: 0 };
function mirror(f, L, list, props, kit) {
  const w = Math.max(1, cv.width >> 1), h = Math.max(1, cv.height >> 1);
  // Its own unit, and not bound there while drawn into (the last frame's copy is let go first).
  gl.activeTexture(gl.TEXTURE12);
  if (refl.w !== w || refl.h !== h) {
    if (refl.t) { gl.deleteTexture(refl.t); gl.deleteFramebuffer(refl.fb); gl.deleteRenderbuffer(refl.d); }
    refl.t = gl.createTexture(); refl.fb = gl.createFramebuffer(); refl.d = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, refl.t);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.getExtension('EXT_color_buffer_float') ? gl.RGBA16F : gl.RGBA8, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, refl.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, refl.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, refl.t, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, refl.d);
    Object.assign(refl, { w, h });
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, refl.fb); gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  // Seen from the eye's mirror image below the table, every point keeps its own light.
  const vp = M4.mul(f.vp, new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])), eye = [f.eye[0], -f.eye[1], f.eye[2]];
  gl.useProgram(P.room); gl.uniformMatrix4fv(U(P.room, 'uVP'), false, vp); gl.uniform3fv(U(P.room, 'uEye'), eye); gl.uniform1i(U(P.room, 'uHDR'), 1); gl.uniform1i(U(P.room, 'uWall'), 2);
  gl.uniformMatrix4fv(U(P.room, 'uModel'), false, M4.id);
  for (const m of props) drawProp(m);
  if (kit) for (const p of kit.parts) { gl.uniformMatrix4fv(U(P.room, 'uModel'), false, M4.move(p.x, 0, 0)); drawProp(p.m); }
  setCommon(P.book, { ...f, vp, eye }); gl.uniform1i(U(P.book, 'uHDR'), 1);
  gl.uniform1i(U(P.book, 'uPropOn'), room.psh.on ? 1 : 0); gl.uniform1i(U(P.book, 'uPropSh'), 8); gl.uniform1i(U(P.book, 'uPropRaw'), 9);
  gl.uniformMatrix4fv(U(P.book, 'uPropVP'), false, room.psh.vp); gl.uniform1f(U(P.book, 'uPropR'), room.psh.R); gl.uniform1f(U(P.book, 'uPropDR'), room.psh.DR);
  gl.uniform1f(U(P.book, 'uAll'), reading ? 1 : 0); gl.uniform1f(U(P.book, 'uPulse'), pulseAmp());
  if (SH.set) shelfDraw(P.book);
  gl.uniformMatrix4fv(U(P.book, 'uModel'), false, f.model);
  for (const x of list) { material(P.book, x.f0, x.f1, x.o); drawMesh(x.m); }
  gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, refl.t); gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, L ? lens.ms.fb : null); gl.viewport(0, 0, cv.width, cv.height);
  gl.useProgram(P.room); gl.uniformMatrix4fv(U(P.room, 'uVP'), false, f.vp); gl.uniform3fv(U(P.room, 'uEye'), f.eye); gl.uniform1i(U(P.room, 'uHDR'), lens.live ? 1 : 0);
  gl.uniformMatrix4fv(U(P.room, 'uModel'), false, M4.id);
  gl.uniform1i(U(P.room, 'uRefl'), 12);
  gl.uniform2f(U(P.room, 'uReflPx'), 1 / cv.width, 1 / cv.height); gl.uniform1f(U(P.room, 'uReflMM'), (f.pxmm * dpr) / 2);
}
// The glass among the props, over everything solid: first what is behind is dimmed and tinted by what the glass lets
// through, then what it mirrors is added. The glass's own distance goes in the picture's last channel, so the lens keeps
// the glass as sharp as what stands beside it.
function glassPass(L, items) {
  items = items.filter(([m]) => m.glass);
  if (!items.length) return;
  gl.useProgram(P.room); gl.uniform1i(U(P.room, 'uWall'), 2);
  // With the lens, the picture so far is copied out, for the glass to show bent.
  gl.uniform1i(U(P.room, 'uBackOn'), L ? 1 : 0);
  if (L) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, lens.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, lens.hdr.fb);
    gl.blitFramebuffer(0, 0, lens.w, lens.h, 0, 0, lens.w, lens.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, lens.ms.fb);
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, lens.hdr.t); gl.uniform1i(U(P.room, 'uBack'), 14); gl.uniform2f(U(P.room, 'uBackPx'), 1 / lens.w, 1 / lens.h);
  }
  gl.depthMask(false); gl.enable(gl.BLEND);
  for (const pass of [1, 2]) {
    gl.uniform1i(U(P.room, 'uGlass'), pass);
    if (pass === 1) gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ONE, gl.ZERO); else gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    for (const [m, model] of items) { gl.uniformMatrix4fv(U(P.room, 'uModel'), false, model); drawProp(m); }
  }
  gl.uniform1i(U(P.room, 'uGlass'), 0); gl.disable(gl.BLEND); gl.depthMask(true);
}
// Which picture is under a point of the stage, and where on it: the book is drawn once more in code numbers for that one pixel.
function pickAt(x, y) {
  if (!gl || !frameState) return null;
  const w = cv.width, h = cv.height, px = clamp(Math.floor(x * dpr), 0, w - 1), py = clamp(h - 1 - Math.floor(y * dpr), 0, h - 1);
  if (!pk || pk.w !== w || pk.h !== h) {
    if (pk) { gl.deleteFramebuffer(pk.fb); gl.deleteRenderbuffer(pk.c); gl.deleteRenderbuffer(pk.d); }
    pk = { w, h, fb: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() };
    gl.bindRenderbuffer(gl.RENDERBUFFER, pk.c); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, pk.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pk.fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, pk.c);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, pk.d);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, pk.fb);
  gl.viewport(0, 0, w, h);
  gl.enable(gl.SCISSOR_TEST); gl.scissor(px, py, 1, 1);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  const p = P.pick;
  gl.useProgram(p);
  gl.uniformMatrix4fv(U(p, 'uVP'), false, frameState.vp); gl.uniformMatrix4fv(U(p, 'uModel'), false, frameState.model);
  const id = (k) => (k && faceBy(k) ? faceBy(k).id : 0);
  if (SH.set) shelfPick(p);
  gl.uniformMatrix4fv(U(p, 'uModel'), false, frameState.model);
  for (const x of liveShown() ? parts() : []) { gl.uniform1i(U(p, 'uSide'), x.o.side ?? -1); gl.uniform1f(U(p, 'uId0'), id(x.f0)); gl.uniform1f(U(p, 'uId1'), id(x.f1)); drawMesh(x.m); }
  const out = new Uint8Array(4);
  gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
  gl.disable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);
  if (out[0] >= 100) return { shelf: out[0] - 100 };
  return out[0] ? { face: faces[out[0] - 1], u: out[1] / 255, v: out[2] / 255 } : null;
}
const markAt = (face, u, v) => face && face.marks.find((m) => u * face.W >= m.x - 1 && u * face.W <= m.x + m.w + 1 && v * face.H >= m.y - 1 && v * face.H <= m.y + m.h + 1);
// Sharpness: the screen's own, up to 2; lowered for good if a slow phone cannot keep up while the book moves.
let sharp = 2;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, sharp);
  const w = Math.max(1, Math.round(stage.clientWidth * dpr)), h = Math.max(1, Math.round(stage.clientHeight * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; redraw(); }
}
function buildBook() {
  lay = layout();
  faces = makeFaces();
  if (!gl) return;
  buildMeshes();
  buildTextures();
  draw();
}

// ---------- The camera's lens and film ----------
// The picture is first drawn in full light values (with each point's distance) into a separate store, then finished as a
// camera would: what is nearer or further than the book blurs; the air between gives a faint haze; bright spots glow;
// the lens bends straight lines a hair at the edges, splits colour a little there and darkens the corners; the film adds
// grain, and the last step adds a trace of noise so smooth shades show no steps. While nothing moves, each new frame is
// drawn from a slightly shifted point and through a different part of the lens, and blended into the last: edges smooth
// out and the blur turns silky, as in a photo, within a second. Phones that cannot keep float pictures get the plain view.
const LENS_FS = `#version 300 es
precision highp float;
in vec2 vU; out vec4 o;
float hash(vec2 p){ vec3 q = fract(p.xyx*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
`;
// Blur from the lens (a gather over a disc, the near side allowed to spill over the far) and haze, blended into what came before.
const FS_LENS = `${LENS_FS}
uniform sampler2D uSrc, uPrev; uniform vec2 uPx; uniform float uFocus, uBand, uCoc, uMax, uAp, uN, uSeed, uHazeD; uniform vec3 uHaze;
// The blur wanted at a distance; while the frames step across the aperture (uAp, see lensBegin) they make most of it, and
// the gather only adds the rest and fills between their steps.
float coc(float d){
  float x = abs(1. - uFocus/d), t = clamp(uCoc*max(x - uBand, 0.), 0., uMax), a = uAp*x;
  return sqrt(max(t*t - a*a, 0.) + .09*a*a);
}
void main(){
  vec4 C = texture(uSrc, vU); float cc = coc(C.a), wsum = 1.; vec3 sum = C.rgb;
  float spin = (uSeed + hash(gl_FragCoord.xy)*(uN > 0. ? 0. : 1.))*6.2832;
  // The aperture: seven blades, a little rounded, at a fixed turn; towards the picture's corners the lens's own barrel
  // cuts each disc into a cat's eye. A bright point counts for more, so highlights open into clear discs, as in a photo.
  for (int i = 0; i < 24; i++){
    float t = sqrt((float(i) + .5)/24.), a = float(i)*2.39996 + spin, b = mod(a, .8976) - .4488, r = t*mix(1., .901/cos(b), .7)*uMax;
    vec2 u = vec2(cos(a), sin(a))*r;
    if (length(u/uMax + (vU - .5)*.9) > 1.05) continue;
    vec4 S = textureLod(uSrc, vU + u*uPx, 0.);
    float sc = coc(S.a), cov = S.a < C.a ? sc : min(sc, cc), w = clamp(cov - r + 1., 0., 1.)*(1. + 3.*smoothstep(1.5, 6., dot(S.rgb, vec3(.2126, .7152, .0722))));
    sum += S.rgb*w; wsum += w;
  }
  // The first few frames after a move, before averaging has smoothed soft shadows: their speckle is evened out with the
  // pixels round about at the same distance and nearly the same brightness, so print and edges stay sharp.
  if (uN < 4.){
    float k = 1. - uN/4., l0 = max(dot(C.rgb, vec3(.2126, .7152, .0722)), 0.);
    for (int i = 0; i < 4; i++){
      vec2 q = vec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0);
      vec4 S = textureLod(uSrc, vU + q*uPx, 0.);
      float w = k*.6*exp(-abs(S.a - C.a)/(C.a*.01 + 1.))*exp(-abs(dot(S.rgb, vec3(.2126, .7152, .0722)) - l0)/(l0*.08 + .002));
      sum += S.rgb*w; wsum += w;
    }
  }
  vec3 c = sum/wsum;
  c = mix(c, uHaze, 1. - exp(-max(C.a - uFocus*(1. + uBand) - 100., 0.)*uHazeD));
  o = vec4(uN > 0. ? mix(texelFetch(uPrev, ivec2(gl_FragCoord.xy), 0).rgb, c, 1./(uN + 1.)) : c, C.a);
}`;
// Where each point of the picture was a frame ago, in pixels, over half the way (a shutter open half of each frame):
// found from its distance, back through the book's last turn (uBack, for the book's own points) and the last view.
const FS_VEL = `${LENS_FS}
uniform sampler2D uSrc; uniform mat4 uPrev, uBack; uniform vec3 uEye, uX, uY, uZ; uniform vec2 uSize; uniform float uMaxV;
void main(){
  vec2 q = vU*2. - 1.;
  vec3 p = uEye + normalize(q.x*uX + q.y*uY - uZ)*texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0).a;
  vec4 c = uPrev*uBack*vec4(p, 1.);
  vec2 v = c.w > 1e-3 ? (q - c.xy/c.w)*uSize*.25 : vec2(0.);
  float l = length(v);
  o = vec4(l > uMaxV ? v*uMaxV/l : v, 0., 1.);
}`;
// The smear: along the longest way gone nearby, each point taken where its own smear, or this point's, reaches the other,
// the nearer one over the further, so a moving edge spreads over what stands still behind it and lets it show through.
const FS_MOTION = `${LENS_FS}
uniform sampler2D uSrc, uVel; uniform vec2 uPx; uniform float uMaxV;
void main(){
  vec4 C = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0); vec2 vC = texelFetch(uVel, ivec2(gl_FragCoord.xy), 0).xy, v = vC;
  for (int i = 0; i < 16; i++){
    vec2 w = textureLod(uVel, vU + vec2(cos(float(i)*.7854), sin(float(i)*.7854))*uMaxV*(i < 8 ? .5 : 1.)*uPx, 0.).xy;
    if (dot(w, w) > dot(v, v)) v = w;
  }
  if (dot(v, v) < .25){ o = C; return; }
  vec3 sum = C.rgb; float ws = 1., j = hash(gl_FragCoord.xy) - .5, lc = length(vC)*.5;
  for (int i = 0; i < 12; i++){
    vec2 y = vU + v*((float(i) + .5 + j)/12. - .5)*uPx;
    vec4 S = textureLod(uSrc, y, 0.);
    float d = length(v)*abs((float(i) + .5 + j)/12. - .5), cs = clamp(length(textureLod(uVel, y, 0.).xy)*.5 - d + 1., 0., 1.), cc = clamp(lc - d + 1., 0., 1.);
    float w = S.a < C.a*.99 ? cs : S.a > C.a*1.01 ? cc : max(cs, cc);
    sum += S.rgb*w; ws += w;
  }
  o = vec4(sum/ws, C.a);
}`;
// Halving steps for the glow; the first keeps only what is brighter than paper in sunlight.
const FS_DOWN = `${LENS_FS}
uniform sampler2D uSrc; uniform vec2 uPx; uniform int uFirst;
void main(){
  vec3 c = (texture(uSrc, vU + uPx*vec2(-1, -1)).rgb + texture(uSrc, vU + uPx*vec2(1, -1)).rgb + texture(uSrc, vU + uPx*vec2(-1, 1)).rgb + texture(uSrc, vU + uPx*vec2(1, 1)).rgb)*.25;
  if (uFirst == 1){ float l = max(max(c.r, c.g), c.b), k = clamp(l - 1.1, 0., .5); c *= (k*k/.5 + max(l - 1.6, 0.))/max(l, 1e-4); }
  o = vec4(c, 1.);
}`;
// The finish: glow, the lens's light fall-off, film response and a dither finer than one step of colour. No film grain
// and no colour fringes: the owner's cream photo has neither (owner: "Some shadows have visible grains", 9 Dec 2026).
const FS_FINAL = `${LENS_FS}
${TONE}
uniform sampler2D uAcc, uB0, uB1, uB2, uB3, uB4; uniform float uAsp, uBloom, uTanD;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec2 d = vU - .5;
  vec2 ug = vU;
  vec3 c = texelFetch(uAcc, ivec2(gl_FragCoord.xy), 0).rgb;
  vec3 g = texture(uB0, ug).rgb*.35 + texture(uB1, ug).rgb*.3 + texture(uB2, ug).rgb*.2 + texture(uB3, ug).rgb*.1 + texture(uB4, ug).rgb*.05;
  c += g*uBloom*vec3(1., .82, .7);
  float r = length(d*vec2(uAsp, 1.))/length(vec2(uAsp, 1.))*2., ct = cos(atan(r*uTanD));
  c *= mix(1., ct*ct*ct*ct, .75);
  c = look(srgb(tone(c)));
  c += (ign(gl_FragCoord.xy) + ign(gl_FragCoord.xy + 31.) - 1.)/255.;
  o = vec4(c, 1.);
}`;
const lens = { live: false, w: 0, h: 0, n: 0, key: '', cur: 0 };
const LENS_N = 32;
function lensInit() {
  lens.live = false;
  if (!gl.getExtension('EXT_color_buffer_float')) return;
  P.lens = program(FS_LENS, VS_FULL); P.vel = program(FS_VEL, VS_FULL); P.mot = program(FS_MOTION, VS_FULL); P.down = program(FS_DOWN, VS_FULL); P.fin = program(FS_FINAL, VS_FULL);
  lens.w = lens.h = 0; lens.live = true;
}
function lensTarget(w, h) {
  const t = gl.createTexture(), fb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, fb, w, h };
}
function lensFree() {
  if (!lens.ms) return;
  gl.deleteFramebuffer(lens.ms.fb); gl.deleteRenderbuffer(lens.ms.c); gl.deleteRenderbuffer(lens.ms.d);
  for (const x of [lens.hdr, lens.vel, ...lens.acc, ...lens.blm]) { gl.deleteFramebuffer(x.fb); gl.deleteTexture(x.t); }
  gl.deleteRenderbuffer(lens.vel.s);
  lens.ms = null;
}
// The stores, made again when the picture's size changes.
function lensSize() {
  if (!lens.live) return false;
  const w = cv.width, h = cv.height;
  if (lens.w === w && lens.h === h) return true;
  lensFree();
  const s = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), ms = { fb: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer() };
  gl.bindRenderbuffer(gl.RENDERBUFFER, ms.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA16F, w, h);
  gl.bindRenderbuffer(gl.RENDERBUFFER, ms.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH24_STENCIL8, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fb);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, ms.c);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, ms.d);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); lens.live = false; return false; }
  lens.ms = ms; lens.hdr = lensTarget(w, h); lens.acc = [lensTarget(w, h), lensTarget(w, h)];
  // The ways gone, with the book's mark (copied from the picture's) to tell its points from the rest.
  lens.vel = lensTarget(w, h); lens.vel.s = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, lens.vel.s); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, lens.vel.s);
  lens.blm = []; for (let i = 1, bw = w, bh = h; i <= 5; i++) { bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); lens.blm.push(lensTarget(bw, bh)); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  lens.w = w; lens.h = h; lens.n = 0;
  return true;
}
// How much the lens blurs: the focus distance; the depth either side of it kept sharp, as a share of that distance (an
// open book is read, so the lens is stopped down there, and further when zoomed in, to keep the whole spread sharp); the
// blur's growth beyond and its most, sized to the picture; and how far the aperture's steps reach, in pixels for what is
// far off, kept small enough that the kept-sharp depth moves less than half a pixel. A backdrop photo is flat, so only
// the gather blurs it.
function lensBlur(f) {
  const focus = Math.hypot(...f.eye.map((v, i) => v - f.target[i])), px = lens.h / 900, open = cur.cover / 180, sf = SH.set ? cur.sf : 0;
  const b0 = open * 0.6 * Math.hypot(lay.W * 2, lay.H) + (1 - open) * (lay.W / 2 + lay.D), band = (b0 + ((SH.box ? SH.box.d * 0.6 : 0) - b0) * sf) / focus;
  const coc = 120 * px * (1 - 0.7 * open) * (0.25 + 0.75 * cur.zk), max = 12 * px;
  return { focus, band, coc, max, ap: bg === 'photo' ? 0 : Math.min(max, coc, (0.5 * px) / Math.max(band, 1e-3)) };
}
// Before the scene is drawn: is this the same view as last time? Then draw it from a point shifted within the pixel, and
// through another part of the lens: the camera steps to a point of the aperture (the blur's own seven-bladed disc, a new
// point each frame), still aimed the same way, and the picture slides back so the focused distance stays put. Nearer and
// further things then part across the frames, each partly hiding what stands behind it, as through a real lens. The
// view as drawn is given back.
function lensBegin(f, still) {
  if (!still) lens.n = 0;
  const n = lens.n;
  let g = f;
  if (n > 0) {
    const j = (k) => (((k * 0.7548776662 + 0.5) % 1) - 0.5) * 0.6, jx = (j(n) * 2) / lens.w, jy = (j(n * 1.3247 + 0.31) * 2) / lens.h;
    const b = lensBlur(f), a = n * 2.39996, bl = (a % 0.8976) - 0.4488, r = Math.sqrt((n - 0.5) / (LENS_N - 1)) * (1 + (0.901 / Math.cos(bl) - 1) * 0.7) * b.ap;
    const dx = r * Math.cos(a), dy = r * Math.sin(a), mm = (2 * b.focus * Math.tan(FOV / 2)) / lens.h;
    const z = norm(sub(f.eye, f.target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x), o = [0, 1, 2].map((i) => (x[i] * dx + y[i] * dy) * mm);
    const vp = M4.mul(M4.move(jx + (2 * dx) / lens.w, jy + (2 * dy) / lens.h, 0), M4.mul(f.vp, M4.move(-o[0], -o[1], -o[2])));
    g = { ...f, vp, eye: f.eye.map((v, i) => v + o[i]), target: f.target.map((v, i) => v + o[i]) };
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, lens.ms.fb);
  gl.viewport(0, 0, lens.w, lens.h);
  return g;
}
const full = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
// While the book or the view moves, each point smears along the way it went since the last frame. A frame after a pause
// of more than a tenth of a second has no way to go by. f0 is the view without the steps within the pixel.
function lensMotion(f0, src, out) {
  const t = performance.now(), last = lens.mv;
  lens.mv = { vp: f0.vp, model: f0.model, t };
  const moved = (a, b) => a.some((v, i) => Math.abs(v - b[i]) > 1e-6);
  if (!last || t - last.t > 100 || (!moved(f0.vp, last.vp) && !moved(f0.model, last.model))) return false;
  const { w, h } = lens, tn = Math.tan(FOV / 2), maxV = (40 * h) / 900;
  const z = norm(sub(f0.eye, f0.target)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, lens.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, lens.vel.fb);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.STENCIL_BUFFER_BIT, gl.NEAREST);
  let p = P.vel; gl.useProgram(p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, lens.vel.fb); gl.viewport(0, 0, w, h);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lens.hdr.t); gl.uniform1i(U(p, 'uSrc'), 0);
  gl.uniformMatrix4fv(U(p, 'uPrev'), false, last.vp); gl.uniform3fv(U(p, 'uEye'), f0.eye);
  gl.uniform3fv(U(p, 'uX'), x.map((v) => (v * tn * w) / h)); gl.uniform3fv(U(p, 'uY'), y.map((v) => v * tn)); gl.uniform3fv(U(p, 'uZ'), z);
  gl.uniform2f(U(p, 'uSize'), w, h); gl.uniform1f(U(p, 'uMaxV'), maxV);
  gl.enable(gl.STENCIL_TEST); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  gl.stencilFunc(gl.EQUAL, 1, 0xff); gl.uniformMatrix4fv(U(p, 'uBack'), false, M4.mul(last.model, M4.undo(f0.model))); full();
  gl.stencilFunc(gl.NOTEQUAL, 1, 0xff); gl.uniformMatrix4fv(U(p, 'uBack'), false, M4.id); full();
  gl.disable(gl.STENCIL_TEST);
  p = P.mot; gl.useProgram(p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
  gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(U(p, 'uSrc'), 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lens.vel.t); gl.uniform1i(U(p, 'uVel'), 1);
  gl.uniform2f(U(p, 'uPx'), 1 / w, 1 / h); gl.uniform1f(U(p, 'uMaxV'), maxV);
  full();
  return true;
}
// After: blur and haze into the blend, the smear while moving, the glow, then the finished picture on the screen. True
// while it is still improving.
function lensEnd(f, f0) {
  const { w, h } = lens;
  gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, lens.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, lens.hdr.fb);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  const prev = lens.acc[lens.cur], next = lens.acc[1 - lens.cur];
  // Focus on the point looked at; an f/2.8-like depth of field at this distance.
  const b = lensBlur(f);
  let p = P.lens; gl.useProgram(p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, next.fb); gl.viewport(0, 0, w, h);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lens.hdr.t); gl.uniform1i(U(p, 'uSrc'), 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, prev.t); gl.uniform1i(U(p, 'uPrev'), 1);
  gl.uniform2f(U(p, 'uPx'), 1 / w, 1 / h); gl.uniform1f(U(p, 'uFocus'), b.focus); gl.uniform1f(U(p, 'uBand'), b.band);
  gl.uniform1f(U(p, 'uCoc'), b.coc); gl.uniform1f(U(p, 'uMax'), b.max); gl.uniform1f(U(p, 'uAp'), lens.n > 0 ? b.ap : 0);
  gl.uniform1f(U(p, 'uN'), lens.n); gl.uniform1f(U(p, 'uSeed'), (lens.n * 0.618034) % 1);
  gl.uniform3fv(U(p, 'uHaze'), wall().C.map((v) => v * exposure())); gl.uniform1f(U(p, 'uHazeD'), 0.00012);
  full();
  lens.cur = 1 - lens.cur;
  // While moving nothing is blended, so the last frame's store takes the smeared picture.
  const shot = lens.n === 0 && lensMotion(f0, next, prev) ? prev : next;
  // The glow: five halvings from the blended picture.
  p = P.down; gl.useProgram(p);
  let src = shot;
  lens.blm.forEach((b, i) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(U(p, 'uSrc'), 0);
    gl.uniform2f(U(p, 'uPx'), 0.5 / src.w, 0.5 / src.h); gl.uniform1i(U(p, 'uFirst'), i === 0 ? 1 : 0);
    full(); src = b;
  });
  p = P.fin; gl.useProgram(p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shot.t); gl.uniform1i(U(p, 'uAcc'), 0);
  lens.blm.forEach((b, i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, b.t); gl.uniform1i(U(p, `uB${i}`), 1 + i); });
  gl.uniform1f(U(p, 'uAsp'), w / h); gl.uniform1f(U(p, 'uBloom'), 0.3);
  gl.uniform1f(U(p, 'uTanD'), Math.tan(FOV / 2) * Math.hypot(w / h, 1));
  full();
  gl.activeTexture(gl.TEXTURE0);
  return ++lens.n < LENS_N;
}

// ---------- The room's light, from a 360° photo ----------
// A 360° photo of a room (one picture holding every direction, 2:1) lights the room round the book: the table, what stands
// behind it and what the table mirrors. The book keeps its own light (see rig), so it looks the same in every room. The
// brightest patch (the window or lamp) gives the colour of the light on the table; the rest of the room, with that
// patch dimmed so it is not counted twice, becomes the light that comes from everywhere, as nine numbers. Turning the
// room chooses what stands behind the book.
const env = { tex: null, wallM: [0.17, 0.17, 0.17], sh: new Float32Array(27), dir: [0, 1, 0], sky: [0.3, 0.3, 0.3], ground: [0.1, 0.1, 0.1], col: [1.4, 1.4, 1.4], turn: 0, strength: 100, key: '' };
// The wall's light, the same in every scene: as bright as the cream wall in the owner's photo (about L* 86). Plain walls
// take their own colour at that brightness; from a 360° photo, its band round the eye's height is brought to it,
// whatever the photo's exposure.
const WALL_Y = 0.71, PLAIN = { studio: [0.82, 0.79, 0.74], mat: [0.78, 0.8, 0.74], cream: [0.79, 0.66, 0.55] };
function wall() {
  const pl = PLAIN[bg] || sceneOf(bg)?.wall;
  if (sceneOf(bg)?.ownWall) return { C: pl, K: 1 };
  if (pl) return { C: pl.map((v) => (v * WALL_Y) / lumOf(...pl)), K: 1 };
  const k = WALL_Y / Math.max(lumOf(...env.wallM), 1e-4);
  return { C: env.wallM.map((v) => v * k), K: k };
}
const turnY = (d, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * d[0] + s * d[2], d[1], -s * d[0] + c * d[2]]; };
// The room's light reaching a surface that faces n, from the nine numbers (n in the photo's own directions).
const irrJS = (sh, n) => [0, 1, 2].map((c) => { const k = (i) => sh[i * 3 + c], [x, y, z] = n; return Math.max(0, k(0) + k(1) * y + k(2) * z + k(3) * x + k(4) * x * y + k(5) * y * z + k(6) * (3 * z * z - 1) + k(7) * x * z + k(8) * (x * x - y * y)); });
const lumOf = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function envFrom(src) {
  // The light is worked out from a small copy (256 by 128 is plenty for light from round about); what shiny covers mirror
  // and the room behind the table come from a larger one, up to 2048 by 1024.
  const grab = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(src, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; };
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const W = 256, H = 128, d = grab(W, H), n = W * H, rgb = new Float32Array(n * 3), lum = new Float32Array(n), dirs = new Float32Array(n * 3), w = new Float32Array(n);
  for (let y = 0; y < H; y++) {
    const th = ((y + 0.5) / H) * Math.PI, sa = Math.sin(th) * ((2 * Math.PI) / W) * (Math.PI / H);
    for (let i = 0; i < W; i++) {
      const k = y * W + i, ph = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
      rgb[k * 3] = f(d[k * 4]); rgb[k * 3 + 1] = f(d[k * 4 + 1]); rgb[k * 3 + 2] = f(d[k * 4 + 2]);
      lum[k] = lumOf(rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2]);
      dirs.set([Math.sin(th) * Math.sin(ph), Math.cos(th), -Math.sin(th) * Math.cos(ph)], k * 3); w[k] = sa;
    }
  }
  // The main light: the brightest half a percent, or what is nearly as bright as the brightest point.
  const sorted = Float32Array.from(lum).sort(), t = Math.max(sorted[Math.floor(n * 0.995)], sorted[n - 1] * 0.8), col = [0, 0, 0], dir = [0, 0, 0];
  let lw = 0;
  for (let k = 0; k < n; k++) if (lum[k] >= t) { for (let j = 0; j < 3; j++) { col[j] += rgb[k * 3 + j] * w[k]; dir[j] += dirs[k * 3 + j] * lum[k] * w[k]; } lw += w[k]; }
  // The rest of the room, with the main light dimmed so it is not counted twice, as nine numbers, already turned into
  // the light a surface facing each way receives.
  const B = [0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274], K = [1, 2 / 3, 2 / 3, 2 / 3, 1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4];
  const sh = new Float32Array(27);
  for (let k = 0; k < n; k++) {
    const cap = lum[k] >= t ? (t * 0.5) / Math.max(lum[k], 1e-6) : 1, [a, b, z] = [dirs[k * 3], dirs[k * 3 + 1], dirs[k * 3 + 2]];
    const yk = [B[0], B[1] * b, B[2] * z, B[3] * a, B[4] * a * b, B[5] * b * z, B[6] * (3 * z * z - 1), B[7] * a * z, B[8] * (a * a - b * b)];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) sh[i * 3 + j] += rgb[k * 3 + j] * cap * yk[i] * w[k];
  }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) sh[i * 3 + j] *= K[i] * B[i];
  // Whatever the photo's exposure, the room's light comes to one level, about an eighth of the main light's, as indoors by
  // a window (the drawn window scene's level); the main light keeps its colour at its own level.
  const scale = 0.17 / Math.max(lumOf(sh[0], sh[1], sh[2]), 1e-4);
  for (let i = 0; i < 27; i++) sh[i] *= scale;
  const cl = lumOf(...col.map((v) => v / lw)), mainCol = col.map((v) => (v / lw / Math.max(cl, 1e-4)) * 1.45);
  // The larger picture at the room's level, with the main light far brighter, so covers mirror it as a bright patch.
  const TW = clamp(2 ** Math.round(Math.log2(src.naturalWidth || src.width)), 512, 2048), TH = TW / 2, D = grab(TW, TH), px = new Float32Array(TW * TH * 4);
  for (let k = 0; k < TW * TH; k++) {
    const r = f(D[k * 4]), g = f(D[k * 4 + 1]), bl = f(D[k * 4 + 2]), l = lumOf(r, g, bl), boost = l >= t ? 3 / Math.max(l, 1e-4) : scale;
    px[k * 4] = r * boost; px[k * 4 + 1] = g * boost; px[k * 4 + 2] = bl * boost; px[k * 4 + 3] = 1;
  }
  if (!env.tex) env.tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, env.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, TW, TH, 0, gl.RGBA, gl.FLOAT, px);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  // The band seen behind the book (from 15° below to 25° above eye height), its average colour, bright lights left out.
  const wallM = [0, 0, 0];
  let wn = 0;
  for (let y = Math.floor(TH * 0.36); y < TH * 0.58; y += 2) for (let x = 0; x < TW; x += 2) { const k = (y * TW + x) * 4; if (px[k] + px[k + 1] + px[k + 2] < 3) { wallM[0] += px[k]; wallM[1] += px[k + 1]; wallM[2] += px[k + 2]; wn++; } }
  Object.assign(env, { wallM: wallM.map((v) => v / Math.max(wn, 1)), sh, col: mainCol, dir, sky: irrJS(sh, [0, 1, 0]), ground: irrJS(sh, [0, -1, 0]), key: String(Math.random()) });
}
// The turn, in whole degrees, that brings the room's brightest patch round to the key light's side, so the room's light
// and the book's shadow agree.
function bestTurn() {
  let best = 0, top = -Infinity;
  for (let a = 0; a < 360; a++) { const d = turnY(env.dir, rad(a)), v = d[0] * LIGHT[0] + d[2] * LIGHT[2]; if (v > top) { top = v; best = a; } }
  return best;
}
// After the room or the book's light ratio changes: what the pages pass to each other is worked out again (the book's
// light takes a little of the room's), and the lens starts its blend afresh.
function relight() {
  BOUNCE.key = ''; lens.n = 0;
  redraw();
}
// ---------- The cream shelf's props, modelled ----------
// As in the owner's photo, and lit by the same light as the book: on the shelf a linen runner and a knitted throw with
// a fringe, both draped; and Poly Haven models (see readModel), at their real sizes: a small potted aloe on the
// runner, the print in a plain standing frame behind it, and a plain round clock on the wall. Millimetres: the shelf top is y = 0, the wall z = WALL_Z.
// Each point carries its colour and how open it is to light from round about (aF), and its shine, roughness, kind
// (0 plain, 1 knitted, 2 the print's picture, 4 linen, 6 glass, 8 a Poly Haven model, 9 painted like the shelf) and
// how much light passes through it (aB). Thin things are lit from whichever side faces the eye.
const WALL_Z = -180, PROP_R = 700;
// The pot's middle, clear of the wall.
const VC = [-300, 0, -60];
const CREAM = [{ m: 'potted_plant_04', at: VC }, { m: 'standing_picture_frame_01', at: [-110, 0, -140], ry: -70, art: [0, 1, 1, 0] },
  { m: 'wall_clock', at: [240, 190, WALL_Z], back: true }];
// The cloth: a linen runner under the pot and a knitted throw with a fringe, each a grid of nx × ny points h mm apart,
// t mm thick. How each fell and settled is worked out ahead of time by cloth.mjs (owner's choice, 10 Dec 2026), into
// CLOTH (_k.js), so the page only draws it.
const RUNNER = { nx: 18, ny: 40, h: 12, t: 0.8 }, THROW = { nx: 20, ny: 27, h: 16, t: 7, tassels: 14 };
function seeded(s) {
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const along = (p, d, s) => p.map((v, k) => v + d[k] * s);
const finish = (c, o = {}) => ({ c, ao: o.ao ?? 1, sp: o.sp ?? 0.05, ro: o.ro ?? 0.7, k: o.k ?? 0, tr: o.tr ?? 0 });
function vtx(g, p, n, u, v, m, ao = 1) { g.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, m.c[0], m.c[1], m.c[2], m.ao * ao, m.sp, m.ro, m.k, m.tr); }
// Shade in the tight places between props (where flowers meet a vase's neck, a pot meets the table, a bouquet's stems
// cross): the light from round about reaches them less, as ambient occlusion in photo renderers. Worked out once when a
// scene's props are made: every surface is marked in a grid of 8 mm cells, then from each point (moved off its surface
// by two cells, so it never finds its own surface) 12 looks over its side, up to 8 cm, count what they run into. The
// table below counts for less, since it is lit, and not at all for what stands lower than its top (the cream shelf's
// front edge). Glass is left out. What lets light through (leaves, petals, wax, tea) looks both ways and takes the more
// open side, so a closed shape is never shaded from inside. Each point's own shading (ao) is then darkened by what was
// found.
const AO_DIRS = Array.from({ length: 12 }, (_, i) => { const u = (i + 0.5) / 12, r = Math.sqrt(u * 0.93), a = i * 2.39996; return [r * Math.cos(a), Math.sqrt(1 - r * r), r * Math.sin(a)]; });
function shadeCorners(gs) {
  const C = 8, STEPS = 10, F = VF, solid = (v, o) => v[o + 14] !== 6, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const g of gs) for (let o = 0; o < g.v.length; o += F) if (solid(g.v, o)) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.v[o + k]); hi[k] = Math.max(hi[k], g.v[o + k]); }
  if (lo[0] === Infinity) return;
  const pad = (STEPS + 3) * C, o0 = lo.map((v) => v - pad), n = hi.map((v, k) => Math.ceil((v + pad - o0[k]) / C) + 1), grid = new Uint8Array(n[0] * n[1] * n[2]);
  const cell = (x, y, z) => { const i = Math.floor((x - o0[0]) / C), j = Math.floor((y - o0[1]) / C), k = Math.floor((z - o0[2]) / C); return i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? -1 : (k * n[1] + j) * n[0] + i; };
  for (const g of gs) for (let t = 0; t < g.i.length; t += 3) {
    const [a, b, c] = [g.i[t], g.i[t + 1], g.i[t + 2]].map((x) => x * F);
    if (!solid(g.v, a)) continue;
    const P = (o) => [g.v[o], g.v[o + 1], g.v[o + 2]], A = P(a), B = P(b), Q = P(c), m = Math.ceil(Math.max(Math.hypot(...sub(A, B)), Math.hypot(...sub(B, Q)), Math.hypot(...sub(Q, A))) / (C * 0.7));
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
      const u = i / m || 0, v = j / m || 0, w = 1 - u - v, q = cell(A[0] * w + B[0] * u + Q[0] * v, A[1] * w + B[1] * u + Q[1] * v, A[2] * w + B[2] * u + Q[2] * v);
      if (q >= 0) grid[q] = 1;
    }
  }
  for (const g of gs) for (let o = 0; o < g.v.length; o += F) {
    if (!solid(g.v, o)) continue;
    let best = 1;
    for (const sg of g.v[o + 15] > 0 ? [1, -1] : [1]) {
      let occ = 0;
      const nn = [g.v[o + 3] * sg, g.v[o + 4] * sg, g.v[o + 5] * sg], t1 = norm(cross(Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], nn)), t2 = cross(nn, t1);
      const st = [0, 1, 2].map((k) => g.v[o + k] + nn[k] * C * 2);
      for (const d of AO_DIRS) {
        const dir = [0, 1, 2].map((k) => t1[k] * d[0] + nn[k] * d[1] + t2[k] * d[2]);
        for (let s = 1; s <= STEPS; s++) {
          const x = st[0] + dir[0] * s * C, y = st[1] + dir[1] * s * C, z = st[2] + dir[2] * s * C, near = 1 - (0.6 * (s - 1)) / STEPS;
          if (y < 0) { if (g.v[o + 1] >= 0) occ += 0.4 * near; break; }
          const q = cell(x, y, z);
          if (q >= 0 && grid[q]) { occ += near; break; }
        }
      }
      best = Math.min(best, occ / AO_DIRS.length);
    }
    g.v[o + 11] *= 1 - 0.8 * best;
  }
}
// A surface from f(u, v) over [0, 1]², nu × nv points (closed round in u with ring). Normals come from the neighbouring
// points and are turned to the side `away` points to; uv gives picture or knit coordinates; ao darkens points.
function surf(g, f, nu, nv, m, o = {}) {
  const P = [], base = g.v.length / VF;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) P.push(f(i / (nu - 1), j / (nv - 1)));
  const at = (i, j) => { i = o.ring ? (((i % (nu - 1)) + nu - 1) % (nu - 1)) : clamp(i, 0, nu - 1); return P[i * nv + clamp(j, 0, nv - 1)]; };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const p = P[i * nv + j], u = i / (nu - 1), v = j / (nv - 1), c = cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)));
    let n = Math.hypot(...c) > 1e-9 ? norm(c) : o.pole ? o.pole(p) : [0, 1, 0];
    if (o.away && dot(n, o.away(p, u, v)) < 0) n = n.map((x) => -x);
    const t = o.uv ? o.uv(u, v, p) : [u, v];
    vtx(g, p, n, t[0], t[1], o.mat ? o.mat(u, v) : m, o.ao ? o.ao(u, v, p) : 1);
  }
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = base + i * nv + j, b = a + nv; g.i.push(a, b, a + 1, b, b + 1, a + 1); }
}
// A smooth path through the points (Catmull–Rom), sampled at t in [0, 1].
function path(pts) {
  return (t) => {
    const k = clamp(t, 0, 1) * (pts.length - 1), i = Math.min(Math.floor(k), pts.length - 2), f = k - i;
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    return [0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f * f + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * f * f * f));
  };
}
// A tube along a path, its radius r(t), `sides` round and `segs` along; its frame carried along without twisting.
function tube(g, at, r, sides, segs, m) {
  const C = [], F = [];
  for (let j = 0; j <= segs; j++) C.push(at(j / segs));
  let N = null;
  for (let j = 0; j <= segs; j++) {
    const T = norm(sub(C[Math.min(j + 1, segs)], C[Math.max(j - 1, 0)]));
    N = norm(N ? sub(N, T.map((x) => x * dot(N, T))) : cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    F.push([N, cross(T, N)]);
  }
  surf(g, (u, v) => { const j = Math.round(v * segs), a = u * 6.2832, [n1, b1] = F[j], rr = r(v); return C[j].map((c, k) => c + (n1[k] * Math.cos(a) + b1[k] * Math.sin(a)) * rr); },
    sides + 1, segs + 1, m, { ring: true, away: (p, u, v) => sub(p, C[Math.round(v * segs)]) });
}
// A tiny rounded bud (an eight-sided ball), for flowers too small to need more.
function bud(g, c, r, m) {
  const b = g.v.length / VF;
  [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach((n) => vtx(g, along(c, n, r), n, 0, 0, m));
  [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]].forEach(([a, d, e]) => g.i.push(b + a, b + d, b + e));
}
function paintPrint(c) {
  const x = c.getContext('2d'), W = c.width, H = c.height;
  x.fillStyle = '#f3ebdf'; x.fillRect(0, 0, W, H);
  // The mat's bevelled window, and the painting inside it: a spray of garden roses with leaves in soft pinks and sage.
  const m = W * 0.1;
  x.strokeStyle = '#fbf7ef'; x.lineWidth = W * 0.008; x.strokeRect(m, m, W - 2 * m, H - 2 * m);
  x.fillStyle = '#f6efe4'; x.fillRect(m + 3, m + 3, W - 2 * m - 6, H - 2 * m - 6);
  x.save(); x.beginPath(); x.rect(m, m, W - 2 * m, H - 2 * m); x.clip(); x.translate(0, H * 0.14);
  const lf = (px, py, ang, len, col) => { x.save(); x.translate(px, py); x.rotate(ang); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.5, -len * 0.28, len, 0); x.quadraticCurveTo(len * 0.5, len * 0.28, 0, 0); x.fill(); x.restore(); };
  x.strokeStyle = '#97a58a'; x.lineWidth = W * 0.008; x.lineCap = 'round';
  for (const [a, b, c1, d1, e, f2] of [[0.5, 0.9, 0.46, 0.55, 0.55, 0.2], [0.48, 0.62, 0.34, 0.5, 0.32, 0.36], [0.5, 0.7, 0.66, 0.58, 0.7, 0.46]]) { x.beginPath(); x.moveTo(W * a, H * b); x.quadraticCurveTo(W * c1, H * d1, W * e, H * f2); x.stroke(); }
  [[0.47, 0.78, -2.2, 0.16], [0.5, 0.7, -0.6, 0.15], [0.44, 0.58, -2.6, 0.13], [0.52, 0.46, -0.7, 0.12], [0.36, 0.44, -2.4, 0.1], [0.66, 0.54, -0.4, 0.11], [0.58, 0.32, -2.0, 0.1], [0.62, 0.66, -1.0, 0.1]]
    .forEach(([a, b, r, l], i) => lf(W * a, H * b, r, W * l, i % 2 ? '#a9b79a' : '#b9c5ab'));
  const rose = (px, py, r, c1, c2) => {
    const rg = x.createRadialGradient(px - r * 0.2, py - r * 0.2, r * 0.1, px, py, r); rg.addColorStop(0, c2); rg.addColorStop(1, c1);
    x.fillStyle = rg; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
    x.strokeStyle = 'rgba(170,90,90,.35)'; x.lineWidth = r * 0.08;
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; x.beginPath(); x.arc(px + Math.cos(a) * r * 0.25, py + Math.sin(a) * r * 0.25, r * (0.45 + 0.08 * (i % 2)), a + 0.6, a + 2.4); x.stroke(); }
  };
  rose(W * 0.55, H * 0.2, W * 0.11, '#e6a9a2', '#f6d3cc'); rose(W * 0.32, H * 0.36, W * 0.085, '#eab4ad', '#f8dcd6'); rose(W * 0.7, H * 0.46, W * 0.07, '#e3a39c', '#f4cfc8');
  [[0.42, 0.26], [0.64, 0.3], [0.27, 0.5], [0.74, 0.36]].forEach(([a, b]) => { x.fillStyle = '#f0c3bc'; x.beginPath(); x.ellipse(W * a, H * b, W * 0.025, W * 0.035, 0.4, 0, 7); x.fill(); });
  x.restore();
}
// The settled cloth drawn smooth (each spring's span split in three along smooth curves), with its thickness: a face on
// each side and a band round its edge. uv is the cloth's own position in millimetres, for its weave.
function clothMesh(g, c, P, m) {
  const { nx, ny, h, t } = c, s = 3, nu = (nx - 1) * s + 1, nv = (ny - 1) * s + 1;
  const at = (i, j) => P[clamp(i, 0, nx - 1) * ny + clamp(j, 0, ny - 1)];
  const cr = (p0, p1, p2, p3, f) => p1.map((_, e) => 0.5 * (2 * p1[e] + (p2[e] - p0[e]) * f + (2 * p0[e] - 5 * p1[e] + 4 * p2[e] - p3[e]) * f * f + (3 * p1[e] - p0[e] - 3 * p2[e] + p3[e]) * f * f * f));
  const Q = [];
  for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
    const i = Math.min(Math.floor(a / s), nx - 2), fi = a / s - i, j = Math.min(Math.floor(b / s), ny - 2), fj = b / s - j;
    const row = (ii) => cr(at(ii, j - 1), at(ii, j), at(ii, j + 1), at(ii, j + 2), fj);
    Q.push(cr(row(i - 1), row(i), row(i + 1), row(i + 2), fi));
  }
  const q = (a, b) => Q[clamp(a, 0, nu - 1) * nv + clamp(b, 0, nv - 1)];
  const N = Q.map((_, k) => { const a = Math.floor(k / nv), b = k % nv; return norm(cross(sub(q(a + 1, b), q(a - 1, b)), sub(q(a, b + 1), q(a, b - 1)))); });
  const side = (sg) => (a, b) => Q[a * nv + b].map((v, e) => v + N[a * nv + b][e] * sg * t * 0.5);
  const uv = (u, v) => [u * (nx - 1) * h, v * (ny - 1) * h];
  for (const sg of [1, -1]) { const f = side(sg); surf(g, (u, v) => f(Math.round(u * (nu - 1)), Math.round(v * (nv - 1))), nu, nv, m, { uv, ao: (u, v, p) => (sg < 0 ? 0.75 : 1) }); }
  // The edge: round the border, top face to bottom face.
  const ring = [];
  for (let a = 0; a < nu; a++) ring.push([a, 0]);
  for (let b = 1; b < nv; b++) ring.push([nu - 1, b]);
  for (let a = nu - 2; a >= 0; a--) ring.push([a, nv - 1]);
  for (let b = nv - 2; b >= 0; b--) ring.push([0, b]);
  ring.push([0, 0]);
  const up = side(1), dn = side(-1);
  surf(g, (u, v) => { const [a, b] = ring[Math.round(u * (ring.length - 1))]; return v < 0.5 ? up(a, b) : dn(a, b); }, ring.length, 2, m, { uv: (u) => [u * 2 * (nu + nv) * (h / s), 0] });
}
// The cream shelf's cloth and its front edge, as separate pieces so none outgrows a mesh.
function buildProps() {
  const parts = [], piece = () => { const g = { v: [], i: [] }; parts.push(g); return g; };
  // The shelf's rounded front edge and its face below, painted like the shelf top.
  let g = piece();
  surf(g, (u, v) => { const x = -1200 + 2400 * u; if (v < 0.5) { const a = (v / 0.5) * Math.PI * 0.5; return [x, -NOSE + NOSE * Math.cos(a), EDGE - NOSE + NOSE * Math.sin(a)]; } return [x, -NOSE - (v - 0.5) * 2 * 600, EDGE]; },
    2, 12, finish([0.76, 0.66, 0.54], { sp: 0.05, ro: 0.45, k: 9 }), { away: (p) => [0, p[1] > -NOSE ? 1 : 0, 1] });
  // The linen runner under the pot, spilling over the front edge; and the throw, chunky knit tossed loosely on the shelf
  // to the right, its fringed end hanging over the edge, each as it settled (CLOTH).
  const pts = (a) => Array.from({ length: a.length / 3 }, (_, k) => [a[k * 3], a[k * 3 + 1], a[k * 3 + 2]]);
  g = piece();
  clothMesh(g, RUNNER, pts(CLOTH.run), finish([0.72, 0.64, 0.54], { sp: 0.03, ro: 0.9, k: 4, tr: 0.25 }));
  g = piece();
  clothMesh(g, THROW, pts(CLOTH.thr), finish([0.82, 0.72, 0.58], { sp: 0.02, ro: 0.95, k: 1, tr: 0.05 }));
  const tassel = finish([0.79, 0.69, 0.55], { ro: 0.95, tr: 0.05 }), tp = pts(CLOTH.tas), n = tp.length / THROW.tassels;
  for (let q = 0; q < THROW.tassels; q++) { const t = tp.slice(q * n, q * n + n); tube(g, path(t), (v) => 2.4 - 0.9 * v, 5, 12, tassel); bud(g, t[0], 3.6, tassel); }
  return parts;
}
// The cream room as a 360° picture, drawn, the room's light until a photo is picked: walls, a wooden floor, a window on
// the left, and two floral prints in thin gold frames behind.
function creamRoom() {
  const W = 2048, H = 1024, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d'), U = (u) => u * W, V = (v) => v * H;
  // A pale cream room, as in the owner's photo: ceiling, walls, a pale wooden floor.
  let g = x.createLinearGradient(0, 0, 0, V(0.22)); g.addColorStop(0, '#f7f3ec'); g.addColorStop(1, '#f0e7da');
  x.fillStyle = g; x.fillRect(0, 0, W, V(0.22));
  g = x.createLinearGradient(0, V(0.22), 0, V(0.58)); g.addColorStop(0, '#efe3d3'); g.addColorStop(1, '#e7d7c3');
  x.fillStyle = g; x.fillRect(0, V(0.22), W, V(0.36));
  // Seen from table height, the floor meets the wall 14° below the middle line.
  x.fillStyle = '#efe6d8'; x.fillRect(0, V(0.568), W, V(0.01));
  g = x.createLinearGradient(0, V(0.578), 0, H); g.addColorStop(0, '#d9c4a6'); g.addColorStop(1, '#c8b08e');
  x.fillStyle = g; x.fillRect(0, V(0.578), W, H - V(0.578));
  // The window, front right where the key comes from, its glass white as a phone photo shows a bright window, with its bars.
  x.fillStyle = '#f2ebdf'; x.fillRect(U(0.786), V(0.2), U(0.15), V(0.3));
  x.fillStyle = '#ffffff'; x.fillRect(U(0.811), V(0.23), U(0.1), V(0.24));
  x.fillStyle = '#e3d9c8'; x.fillRect(U(0.859), V(0.23), U(0.005), V(0.24)); x.fillRect(U(0.811), V(0.34), U(0.1), V(0.008));
  // Behind the book, to its right, a floral print in a thin gold frame; to its left, a smaller one.
  const print = (u, v, w, h) => {
    x.fillStyle = '#c9a964'; x.fillRect(U(u), V(v), U(w), V(h));
    x.fillStyle = '#f6efe4'; x.fillRect(U(u + 0.002), V(v + 0.004), U(w - 0.004), V(h - 0.008));
    x.strokeStyle = '#9fae94'; x.lineWidth = U(0.0012);
    x.beginPath(); x.moveTo(U(u + w * 0.5), V(v + h * 0.85)); x.quadraticCurveTo(U(u + w * 0.42), V(v + h * 0.5), U(u + w * 0.55), V(v + h * 0.2)); x.stroke();
    [['#e4aaa6', 0.55, 0.22, 0.12], ['#e9bdb6', 0.4, 0.45, 0.1], ['#aebd9f', 0.62, 0.4, 0.06], ['#b2c2a5', 0.36, 0.62, 0.06], ['#e7b9b2', 0.6, 0.6, 0.08]]
      .forEach(([cc, a, b, r]) => { x.fillStyle = cc; x.beginPath(); x.arc(U(u + w * a), V(v + h * b), U(w * r), 0, 7); x.fill(); });
  };
  print(0.53, 0.3, 0.05, 0.19);
  print(0.44, 0.39, 0.032, 0.06);
  return c;
}
