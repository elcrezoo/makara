import type { Shader } from './glsl'

/**
 * gl-transitions topluluğunun geçişleri (MIT, https://github.com/gl-transitions/gl-transitions).
 * Yapanların adları `by` alanında, lisans metni public/lisanslar.txt içindedir.
 */
export const OPEN_TRANSITIONS: (Shader & { by: string })[] = [
  { id: "glFilmBurn", name: "Film yanığı", group: "Işık ve film", by: "Anastasia Dunbar", code: `const float Seed=2.31;
float sigmoid(float x, float a) {
float b = pow(x*2.,a)/2.;
if (x > .5) {
b = 1.-pow(2.-(x*2.),a)/2.;
}
return b;
}
float rand(float co){
return fract(sin((co*24.9898)+Seed)*43758.5453);
}
float rand(vec2 co){
return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
}
float apow(float a,float b) { return pow(abs(a),b)*sign(b); }
vec3 pow3(vec3 a,vec3 b) { return vec3(apow(a.r,b.r),apow(a.g,b.g),apow(a.b,b.b)); }
float ease(float x) {
return x > .5 ? 1.-2.*(1.-x)*(1.-x) : 2.*x*x;
}
float random(vec2 co, float k) {
return fract(sin(dot(co+10., vec2(12.9898+(k*.5),78.233+Seed))) * 43758.5453);
}
vec4 corners(vec2 co, float k) {
vec2 c = floor(co);
return vec4(random(c,k),random(c+vec2(1.,0.),k),random(c+vec2(0.,1.),k),random(c+vec2(1.,1.),k));
}
float bilinear(vec4 v, vec2 co) {
float x = ease(fract(co.x));
return mix(mix(v.x,v.y,x),mix(v.z,v.w,x),ease(fract(co.y)));
}
float smooth_random(vec2 co, float shft) {
return bilinear(mix(corners(co,floor(shft)),corners(co,floor(shft+1.)),ease(fract(shft))),co);
}
#define pi 3.14159265358979323
#define clamps(x) clamp(x,0.,1.)
vec4 transition(vec2 p) {
vec3 f = vec3(0.);
for (float i = 0.; i < 13.; i++) {
f += sin(((p.x*rand(i)*6.)+(progress*8.))+rand(i+1.43))*sin(((p.y*rand(i+4.4)*6.)+(progress*6.))+rand(i+2.4));
float x = p.x-bilinear(corners(vec2(progress*1.3),i+1.),vec2(progress*1.3));
float sharp = mix(20.,70.,rand(i));
if (abs(x)*sharp < 1.) f += 1.-clamps(length(vec2(x,p.y-smooth_random(vec2(progress*.5),i+6.25)))*sharp);
}
f += 4.;
f /= 11.;
f = pow3(f*vec3(1.,0.7,0.6),vec3(1.,2.-sin(progress*pi),1.3));
f *= sin(progress*pi);
p -= .5;
p *= 1.+(smooth_random(vec2(progress*5.),6.3)*sin(progress*pi)*.05);
p += .5;
float bluramount = sin(progress*pi)*.03;
#define repeats  50.
float turned = sigmoid(progress,10.);
vec4 blurred_image = vec4(0.);
vec2 dir = vec2(1.,0.);
vec2 turn = vec2(cos(412.5296125),sin(412.5296125));
for (float i = 0.; i < repeats; i++) {
vec2 q = dir * (rand(vec2(i,p.x+p.y))+bluramount);
vec2 uv2 = p+(q*bluramount);
blurred_image += mix(getFromColor(uv2),getToColor(uv2),turned);
dir = vec2(dir.x*turn.x-dir.y*turn.y, dir.x*turn.y+dir.y*turn.x);
}
blurred_image /= repeats;
return blurred_image+vec4(f,0.);
}` },
  { id: "glBurnThrough", name: "Yanan kâğıt", group: "Işık ve film", by: "liubailin2020", code: `const vec3 burnColor=vec3(1.0, 0.5, 0.0);
float random (in vec2 st) {
return fract(sin(dot(st.xy,
vec2(12.9898,78.233)))*
43758.5453123);
}
float noise (in vec2 st) {
vec2 i = floor(st);
vec2 f = fract(st);
float a = random(i);
float b = random(i + vec2(1.0, 0.0));
float c = random(i + vec2(0.0, 1.0));
float d = random(i + vec2(1.0, 1.0));
vec2 u = f * f * (3.0 - 2.0 * f);
return mix(a, b, u.x) +
(c - a)* u.y * (1.0 - u.x) +
(d - b) * u.x * u.y;
}
#define OCTAVES 4
float fbm (in vec2 st) {
float value = 0.0;
float amplitude = .5;
for (int i = 0; i < OCTAVES; i++) {
value += amplitude * noise(st);
st *= 2.;
amplitude *= .5;
}
return value;
}
vec4 transition (vec2 uv) {
vec4 from = getFromColor(uv);
vec4 to = getToColor(uv);
float n = fbm(uv * 4.);
float e = progress * 1.05 - 0.05;
float l = smoothstep(e, e + 0.05, n);
float edge = (1.0 - l) * l * 5.0;
return mix(to, from, l) + vec4(burnColor, 0.0) * edge;
}` },
  { id: "glBleach", name: "Işık yakması", group: "Işık ve film", by: "gre", code: `const float hold=0.8;
const float rings=1.0;
const vec4 rust=vec4(0.96, 0.56, 0.3, 1.0);
const vec4 cream=vec4(1.0, 0.93, 0.8, 1.0);
const int N = 12;
const float W = 0.3;
float hash(vec2 p) {
vec3 q = fract(p.xyx * 0.1031);
q += dot(q, q.yzx + 33.33);
return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
vec2 i = floor(p), f = fract(p);
f = f * f * (3.0 - 2.0 * f);
return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float luma(vec3 c) {
return dot(c, vec3(0.299, 0.587, 0.114));
}
float pathLight(vec2 S, vec2 P, vec2 R, float g) {
vec2 side = 0.012 * normalize(vec2(S.y - P.y, P.x - S.x) + 1e-5);
float s = 0.0;
for (int k = 0; k < N; k++) {
float t = (float(k) + 0.5) / float(N);
vec2 Q = mix(S, P, t) + side * (mod(float(k), 2.0) - 0.5) * t;
vec4 c = getFromColor(clamp(Q / R, 0.0, 1.0));
s += mix(g, luma(c.rgb), c.a);
}
return s / float(N);
}
float nearest(vec2 c, vec2 S1, vec2 S2) {
return min(length(c - S1), length(c - S2));
}
float arrival(vec2 P, vec2 S, vec2 R, float F, float g, float seed) {
vec2 d = P - S;
float r = length(d) * (0.88 + 0.24 * noise(normalize(d + 1e-5) * 3.0 + seed));
float n = clamp(r / F, 1e-4, 1.0);
float x = clamp(pathLight(S, P, R, g) - g, -0.5, 0.5);
return mix(n, pow(n, exp(-2.5 * hold * x)), min(4.0 * n, 1.0));
}
vec4 transition(vec2 uv) {
vec2 R = vec2(ratio, 1.0);
vec2 P = uv * R;
vec2 S1 = vec2(0.32, 0.62) * R;
vec2 S2 = vec2(0.7, 0.34) * R;
float g = 0.0;
for (int k = 0; k < 9; k++) {
vec2 c = (vec2(mod(float(k), 3.0), floor(float(k) / 3.0)) + 0.5) / 3.0;
g += luma(getFromColor(c).rgb);
}
g /= 9.0;
float F = 1.12 * max(max(nearest(vec2(0.0), S1, S2), nearest(R, S1, S2)), max(nearest(vec2(0.0, 1.0), S1, S2), nearest(vec2(ratio, 0.0), S1, S2)));
float A = min(arrival(P, S1, R, F, g, 2.0), arrival(P, S2, R, F, g, 7.0));
A = clamp(A + 0.02 * (noise(P * 22.0) + 0.5 * noise(P * 55.0) - 0.75), 0.0, 1.0);
A = max(smoothstep(0.03, 0.78, A), 0.25 * A);
float behind = progress * (1.0 + W + 0.1) - 0.03 - A;
float mottle = noise(P * 9.0 + 4.0) - 0.5;
vec4 a = getFromColor(uv);
vec4 b = getToColor(uv);
float l = luma(a.rgb);
float lift = smoothstep(-0.026, 0.01, behind) * rings;
float pale = smoothstep(0.01, 0.12, behind + 0.04 * mottle);
float o = smoothstep(0.1, W, behind + 0.04 * mottle);
vec3 tone = mix(rust.rgb * (0.78 + 0.3 * l), cream.rgb * (0.84 + 0.2 * l), pale);
tone = mix(a.rgb, tone, mix(rust.a, cream.a, pale));
vec3 col = mix(a.rgb, tone, lift * smoothstep(-0.1, 0.05, luma(tone) - l));
col = mix(col, b.rgb, o);
return vec4(col, mix(a.a, b.a, o));
}` },
  { id: "glBloomDissolve", name: "Parlama", group: "Işık ve film", by: "gre", code: `const float spread=0.25;
const float threshold=0.6;
const float intensity=1.5;
const vec3 tint=vec3(1.0, 0.9, 0.75);
const int PAIRS = 10;
const float GOLDEN_ANGLE = 2.399963;
float hash12(vec2 v) {
vec3 v3 = fract(vec3(v.xyx) * 0.1031);
v3 += dot(v3, v3.yzx + 33.33);
return fract((v3.x + v3.y) * v3.z);
}
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
vec4 image(vec2 st, float m) {
if (m <= 0.0) {
vec4 c = getFromColor(st);
return vec4(c.rgb * c.a, c.a);
}
if (m >= 1.0) {
vec4 c = getToColor(st);
return vec4(c.rgb * c.a, c.a);
}
vec4 a = getFromColor(st);
vec4 b = getToColor(st);
return mix(vec4(a.rgb * a.a, a.a), vec4(b.rgb * b.a, b.a), m);
}
vec3 glow(vec4 c, float knee) {
float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
return c.rgb * smoothstep(knee, knee + max(0.3 * (1.0 - knee), 1e-3), lum);
}
vec4 transition(vec2 uv) {
float p = progress;
float amount = 4.0 * p * (1.0 - p);
float peak = amount * amount;
float flood = peak * peak * peak;
float m = smoothstep(0.44, 0.56, p);
if (amount <= 0.0) return m < 0.5 ? getFromColor(uv) : getToColor(uv);
vec4 c = image(uv, m);
if (c.a <= 0.0) return vec4(0.0);
c.rgb /= c.a;
float knee = threshold * (1.0 - 0.3 * peak) * (1.0 - flood);
float radius = spread * amount;
vec2 cell = floor(uv * vec2(ratio, 1.0) * 997.0);
float spin = 6.2831853 * hash12(cell);
float shift = hash12(cell + 71.0);
vec3 bloom = vec3(0.0);
vec4 soft = vec4(0.0);
float total = 0.0;
for (int i = 0; i < PAIRS; i++) {
float s = (float(i) + shift) / float(PAIRS);
float r = s * s;
float a = float(i) * GOLDEN_ANGLE + spin;
vec2 offset = radius * r * vec2(cos(a) / ratio, sin(a));
vec4 i0 = image(mirror(uv + offset), m);
vec4 i1 = image(mirror(uv - offset), m);
vec3 l = glow(i0, knee) + glow(i1, knee);
float w = 1.0 - 0.75 * s;
bloom += w * mix(vec3(1.0), tint, smoothstep(0.0, 0.5, r)) * l;
total += w;
float sw = (1.0 - s) * (1.0 - s);
soft += sw * (i0 + i1);
}
bloom /= 2.0 * total;
vec3 blurred = soft.a > 0.0 ? soft.rgb / soft.a : c.rgb;
vec3 base = mix(c.rgb, blurred, 0.7 * flood);
bloom *= intensity * peak * (1.0 + 2.0 * flood);
bloom = 0.92 * (1.0 - exp(-bloom));
base = min(base * (1.0 + 0.25 * peak), 1.0);
return vec4(base + bloom - base * bloom, c.a);
}` },
  { id: "glDreamyZoom", name: "Rüya yakınlaşması", group: "Işık ve film", by: "Zeh Fernando", code: `#define DEG2RAD 0.03926990816987241548078304229099
const float rotation=6.0;
const float scale=1.2;
vec4 transition(vec2 uv) {
float phase = progress < 0.5 ? progress * 2.0 : (progress - 0.5) * 2.0;
float angleOffset = progress < 0.5 ? mix(0.0, rotation * DEG2RAD, phase) : mix(-rotation * DEG2RAD, 0.0, phase);
float newScale = progress < 0.5 ? mix(1.0, scale, phase) : mix(scale, 1.0, phase);
vec2 center = vec2(0, 0);
vec2 assumedCenter = vec2(0.5, 0.5);
vec2 p = (uv.xy - vec2(0.5, 0.5)) / newScale * vec2(ratio, 1.0);
float angle = atan(p.y, p.x) + angleOffset;
float dist = distance(center, p);
p.x = cos(angle) * dist / ratio + 0.5;
p.y = sin(angle) * dist + 0.5;
vec4 c = progress < 0.5 ? getFromColor(p) : getToColor(p);
return vec4(c.rgb + (progress < 0.5 ? mix(0.0, 1.0, phase) : mix(1.0, 0.0, phase)), c.a);
}` },
  { id: "glLightStreaks", name: "Işık çizgileri", group: "Işık ve film", by: "gre", code: `const float reach=0.6;
const float threshold=0.7;
const float intensity=1.5;
const vec3 tint=vec3(0.45, 0.7, 1.0);
const float blur=0.1;
const bool vertical=false;
const int BLUR_TAPS = 6;
const int STREAK_TAPS = 11;
float hash12(vec2 v) {
vec3 v3 = fract(vec3(v.xyx) * 0.1031);
v3 += dot(v3, v3.yzx + 33.33);
return fract((v3.x + v3.y) * v3.z);
}
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
vec4 frame(vec2 st, float m) {
if (m <= 0.0) return getFromColor(st);
if (m >= 1.0) return getToColor(st);
return mix(getFromColor(st), getToColor(st), m);
}
vec3 glow(vec4 c, float knee) {
float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
return c.rgb * c.a * smoothstep(knee, knee + 0.2, lum);
}
vec4 light(vec2 st, float m, bool incoming) {
if (m <= 0.0) return getFromColor(st);
if (m >= 1.0) return getToColor(st);
return incoming ? getToColor(st) : getFromColor(st);
}
float lightWeight(float m, bool incoming) {
if (m <= 0.0 || m >= 1.0) return 1.0;
return incoming ? 2.0 * m : 2.0 * (1.0 - m);
}
vec4 transition(vec2 uv) {
float p = progress;
float amount = p < 0.5 ? smoothstep(0.0, 0.5, p) : pow(2.0 - 2.0 * p, 3.0);
float peak = amount * amount * amount;
float m = smoothstep(0.44, 0.56, p);
vec2 axis = vertical ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
float jitter = hash12(floor(uv * vec2(ratio, 1.0) * 997.0)) - 0.5;
float smear = blur * amount;
vec3 base = vec3(0.0);
float alpha = 0.0;
float total = 0.0;
for (int i = 0; i < BLUR_TAPS; i++) {
float t = (float(i) + 0.5 + jitter) / float(BLUR_TAPS) - 0.5;
float w = 1.0 - abs(t);
total += w;
bool incoming = mod(float(i), 2.0) > 0.5;
w *= lightWeight(m, incoming);
vec4 c = light(mirror(uv + axis * t * smear), m, incoming);
base += w * c.rgb * c.a;
alpha += w * c.a;
}
base /= total;
alpha /= total;
float falloff = 0.25 * reach * amount;
float knee = mix(threshold, 0.8 * threshold, peak);
vec3 streak = glow(frame(uv, m), knee);
float weights = 1.0;
for (int k = 1; k <= STREAK_TAPS; k++) {
float d = exp(0.14 * (float(k) + 0.8 * jitter)) - 1.0;
float span = 0.14 * (d + 1.0);
vec3 hue = mix(vec3(1.0), tint, smoothstep(0.0, 0.8, d));
hue *= exp(-d * vec3(0.6, 0.2, -0.15));
float w = exp(-d) * span * 4.0;
bool incoming = mod(float(k), 2.0) > 0.5;
vec4 ahead = light(mirror(uv + axis * d * falloff), m, incoming);
vec4 behind = light(mirror(uv - axis * d * falloff), m, !incoming);
streak += w * hue * (glow(ahead, knee) * lightWeight(m, incoming) + glow(behind, knee) * lightWeight(m, !incoming));
weights += 2.0 * w;
}
streak *= intensity * amount * (0.6 + 2.4 * peak) * 2.0 / weights;
streak = 0.85 * (1.0 - exp(-streak));
base = min(base * (1.0 + 0.2 * peak), vec3(alpha));
vec3 color = base + streak - base * streak;
float a = alpha + max(streak.r, max(streak.g, streak.b)) * (1.0 - alpha);
return vec4(clamp(color / max(a, 1e-5), 0.0, 1.0), a);
}` },
  { id: "glLightRays", name: "Işık huzmesi", group: "Işık ve film", by: "gre", code: `const vec2 center=vec2(0.5, 0.6);
const float drift=0.15;
const float reach=0.6;
const float threshold=0.65;
const float intensity=1.5;
const vec3 tint=vec3(1.0, 0.82, 0.55);
const int TAPS = 20;
const float SHAFTS = 23.0;
const float PI = 3.141592653589793;
float hash12(vec2 v) {
vec3 v3 = fract(vec3(v.xyx) * 0.1031);
v3 += dot(v3, v3.yzx + 33.33);
return fract((v3.x + v3.y) * v3.z);
}
float shaftNoise(float t, float n, float seed) {
float x = t * n;
float i = floor(x);
float f = x - i;
float a = hash12(vec2(mod(i, n), seed));
float b = hash12(vec2(mod(i + 1.0, n), seed));
return mix(a, b, f * f * (3.0 - 2.0 * f));
}
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
vec3 glow(vec4 c, float knee) {
float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
return c.rgb * c.a * smoothstep(knee, knee + 0.2, lum);
}
vec3 light(vec2 st, float knee, float m) {
if (m <= 0.0) return glow(getFromColor(st), knee);
if (m >= 1.0) return glow(getToColor(st), knee);
return mix(glow(getFromColor(st), knee), glow(getToColor(st), knee), m);
}
vec4 transition(vec2 uv) {
float p = progress;
float amount = p < 0.5 ? smoothstep(0.0, 0.5, p) : 1.0 - smoothstep(0.5, 1.0, p);
float peak = amount * amount * amount;
float m = smoothstep(0.46, 0.54, p);
vec4 fromColor = getFromColor(uv);
vec4 toColor = getToColor(uv);
if (amount <= 0.0) return m < 0.5 ? fromColor : toColor;
vec2 origin = center + vec2(drift * (p - 0.5), 0.0);
float len = reach * amount;
float knee = mix(threshold, 0.75 * threshold, peak);
float jitter = hash12(floor(uv * vec2(ratio, 1.0) * 997.0));
vec3 rays = vec3(0.0);
float total = 0.0;
for (int i = 0; i < TAPS; i++) {
float s = (float(i) + jitter) / float(TAPS);
float w = exp(-2.0 * s);
vec3 hue = mix(vec3(1.0), tint, smoothstep(0.0, 0.6, s));
rays += w * hue * light(mirror(mix(uv, origin, s * len)), knee, m);
total += w;
}
vec2 d = (uv - origin) * vec2(ratio, 1.0);
float turn = length(d) > 1e-6 ? atan(d.y, d.x) / (2.0 * PI) + 0.5 : 0.0;
float shafts = 0.6 * shaftNoise(fract(turn + 0.03 * p), SHAFTS, 1.0) + 0.4 * shaftNoise(fract(turn - 0.05 * p), 2.0 * SHAFTS + 1.0, 7.0);
rays *= mix(1.0, mix(0.2, 1.6, smoothstep(0.15, 0.85, shafts)), smoothstep(0.0, 0.3, length(d)));
rays *= intensity * amount * (1.0 + 3.0 * peak) / total;
rays = 0.9 * (1.0 - exp(-rays));
vec4 c = mix(vec4(fromColor.rgb * fromColor.a, fromColor.a), vec4(toColor.rgb * toColor.a, toColor.a), m);
if (c.a <= 0.0) return vec4(0.0);
vec3 base = min(c.rgb / c.a * (1.0 + 0.2 * peak), 1.0);
return vec4(base + rays - base * rays, c.a);
}` },
  { id: "glFilmStrip", name: "Film şeridi", group: "Işık ve film", by: "gre", code: `const int frames=2;
const float shrink=0.2;
const float blur=0.5;
const float weave=0.5;
const vec4 filmColor=vec4(0.06, 0.05, 0.05, 1.0);
const vec4 holeColor=vec4(0.96, 0.93, 0.85, 1.0);
const float FRAME_LINE = 0.08;
const float HOLES = 4.0;
const int SAMPLES = 16;
float dither(vec2 cell) {
return fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))));
}
vec4 film(float x, float y, float base, float n, float aa, float holeX, vec2 holeSize, float holes) {
float pitch = 1.0 + FRAME_LINE;
float jy = floor(y / pitch);
float j = base + jy;
float fy = y - jy * pitch;
vec4 c = filmColor;
if (x >= 0.0 && x <= 1.0 && fy <= 1.0) {
vec2 q = vec2(x, fy);
c = j < n ? getFromColor(q) : getToColor(q);
}
float inside = min(min(x, 1.0 - x) * ratio, min(fy, 1.0 - fy));
c = mix(filmColor, c, clamp(inside / aa + 0.5, 0.0, 1.0));
float hy = mod(y, pitch / HOLES) - 0.5 * pitch / HOLES;
float hx = (abs(x - 0.5) - holeX) * ratio;
vec2 dd = abs(vec2(hx, hy)) - holeSize + 0.3 * holeSize.x;
float sd = length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - 0.3 * holeSize.x;
return mix(c, holeColor, clamp(0.5 - sd / aa, 0.0, 1.0) * holes);
}
vec4 transition(vec2 uv) {
float n = max(float(frames), 1.0);
float pitch = 1.0 + FRAME_LINE;
float p = progress;
float env = smoothstep(0.0, 0.3, p) * (1.0 - smoothstep(0.7, 1.0, p));
float k = 1.0 - shrink * env;
float x0 = clamp((p - 0.15) / 0.7, 0.0, 1.0);
float slip = x0 * x0 * x0 * (x0 * (x0 * 6.0 - 15.0) + 10.0);
float speed = 30.0 * x0 * x0 * (1.0 - x0) * (1.0 - x0) / 0.7;
float wob = weave * env;
float dx = wob * smoothstep(0.0, 0.1, shrink) * (0.006 * sin(p * 47.0) + 0.004 * sin(p * 113.0 + 1.3));
float dy = wob * 0.012 * sin(p * 71.0 + 0.4) * (1.0 - speed / 2.7);
float frameSlip = slip * n;
float base = floor(frameSlip);
float x = (uv.x - 0.5) / k + 0.5 + dx;
float y = (uv.y - 0.5) / k + 0.5 + dy + (frameSlip - base) * pitch;
float aa = 0.002 * min(1.0, 10.0 * env) * min(1.0, 20.0 * shrink) + 1e-4;
float margin = 0.5 * shrink / max(1.0 - shrink, 0.01);
float holeX = 0.5 + 0.5 * margin;
vec2 holeSize = vec2(0.28 * margin * ratio, 0.11 * pitch / HOLES);
float holes = smoothstep(0.0, 0.02, margin);
float len = blur * 0.06 * speed * n;
vec4 color = vec4(0.0);
if (len < 1e-5) {
color = film(x, y, base, n, aa, holeX, holeSize, holes);
} else {
float jitter = dither(floor(uv * vec2(ratio, 1.0) * 540.0));
for (int i = 0; i < SAMPLES; i++) {
float t = (float(i) + jitter) / float(SAMPLES) - 0.5;
vec4 c = film(x, y + t * len, base, n, aa, holeX, holeSize, holes);
color += vec4(c.rgb * c.a, c.a);
}
color /= float(SAMPLES);
color.rgb = color.a > 0.0 ? color.rgb / color.a : vec3(0.0);
}
color.rgb *= 1.0 - 0.08 * wob * (0.5 + 0.5 * sin(p * 157.0));
return color;
}` },
  { id: "glOverexposure", name: "Aşırı pozlama", group: "Işık ve film", by: "Ben Zhang", code: `const float strength=0.6;
const float PI = 3.141592653589793;
vec4 transition (vec2 uv) {
vec4 from = getFromColor(uv);
vec4 to = getToColor(uv);
float from_m = 1.0 - progress + sin(PI * progress) * strength;
float to_m = progress + sin(PI * progress) * strength;
return vec4(
from.r * from.a * from_m + to.r * to.a * to_m,
from.g * from.a * from_m + to.g * to.a * to_m,
from.b * from.a * from_m + to.b * to.a * to_m,
mix(from.a, to.a, progress)
);
}` },
  { id: "glPhotoDevelop", name: "Fotoğraf banyosu", group: "Işık ve film", by: "gre", code: `const vec4 card=vec4(0.93, 0.91, 0.85, 1.0);
const float wash=0.35;
const float tint=0.8;
vec3 saturation(vec3 c, float s) {
float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
return mix(vec3(lum), c, s);
}
vec4 transition(vec2 uv) {
vec4 a = getFromColor(uv);
vec4 b = getToColor(uv);
float p = progress;
float split = mix(0.1, 0.7, clamp(wash, 0.0, 1.0));
float cardAlpha = card.a * mix(a.a, b.a, smoothstep(0.6 * split, split + 0.1, p));
vec3 cardColor = card.rgb * cardAlpha;
float w = smoothstep(0.0, split, p);
float fromLum = dot(a.rgb, vec3(0.2126, 0.7152, 0.0722));
float wl = clamp(w * (1.0 + 0.5 * fromLum), 0.0, 1.0);
vec3 washed = mix(a.rgb, mix(vec3(fromLum), a.rgb, 0.4), w) * a.a;
vec3 outgoing = mix(washed, cardColor, wl);
float outAlpha = mix(a.a, cardAlpha, wl);
float x = clamp((p - split) / max(1.0 - split, 1e-3), 0.0, 1.0);
float d = 1.0 - pow(1.0 - x, 1.5);
float lum = dot(b.rgb, vec3(0.2126, 0.7152, 0.0722));
float dev = clamp((d - 0.45 * lum) / 0.55, 0.0, 1.0);
dev = dev * dev * (3.0 - 2.0 * dev);
float early = 1.0 - smoothstep(0.2, 0.95, d);
vec3 tinted = saturation(b.rgb, smoothstep(0.3, 1.0, d));
tinted = mix(vec3(0.6), tinted, mix(0.55, 1.0, d));
vec3 tone = mix(vec3(-0.2, 0.06, 0.1), vec3(0.12, -0.1, 0.06), smoothstep(0.15, 0.6, lum));
tinted += tone * tint * early;
vec3 incoming = mix(cardColor, clamp(tinted, 0.0, 1.0) * b.a, dev);
float inAlpha = mix(cardAlpha, b.a, dev);
vec3 color = p < split ? outgoing : incoming;
float alpha = p < split ? outAlpha : inAlpha;
if (alpha <= 0.0) return vec4(0.0);
return vec4(clamp(color / alpha, 0.0, 1.0), alpha);
}` },
  { id: "glSnapshot", name: "Anlık fotoğraf", group: "Işık ve film", by: "gre", code: `const float tilt=0.35;
const float border=0.04;
const float flash=0.85;
const float shadow=0.45;
const vec4 borderColor=vec4(0.96, 0.94, 0.89, 1.0);
const float SHRINK = 0.24;
const float RADIUS = 0.008;
const float AA = 0.0015;
float roundedBox(vec2 q, vec2 b, float r) {
vec2 d = abs(q) - b + r;
return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
vec4 premultiply(vec4 c) {
return vec4(c.rgb * c.a, c.a);
}
vec4 transition(vec2 uv) {
float p = progress;
vec2 asp = vec2(ratio, 1.0);
vec2 q = (uv - 0.5) * asp;
vec2 halfImage = 0.5 * asp;
vec2 halfCard = halfImage + border;
float k = smoothstep(0.05, 0.4, p);
float t = clamp((p - 0.3) / 0.7, 0.0, 1.0);
float fall = t * t;
float s = 1.0 - SHRINK * k;
float a = -tilt * (0.12 * k + 0.88 * fall);
float bound = (abs(sin(tilt)) * halfCard.x + abs(cos(tilt)) * halfCard.y) * (1.0 - SHRINK);
float lift = 0.035 * k * (1.0 - fall);
vec2 center = vec2(0.08 * fall, lift - (0.5 + bound + 0.1) * fall);
float rad = RADIUS * k;
float ca = cos(a), sa = sin(a);
mat2 unrotate = mat2(ca, -sa, sa, ca);
vec4 col = getToColor(uv);
float sh = shadow * k;
if (sh > 0.0) {
vec2 rs = unrotate * (q - center - vec2(0.012, -0.022) * k) / s;
float ds = roundedBox(rs, halfCard, rad) * s;
float blur = 0.035 * s;
col.rgb *= 1.0 - sh * (1.0 - smoothstep(-blur, blur, ds));
}
col = premultiply(col);
vec2 r = unrotate * (q - center) / s;
float dCard = roundedBox(r, halfCard, rad) * s;
float dImage = roundedBox(r, halfImage, 0.0) * s;
float cardCover = clamp(1.5 - dCard / AA, 0.0, 1.0);
float imageCover = clamp(1.5 - dImage / AA, 0.0, 1.0);
vec4 photo = premultiply(getFromColor(clamp(r / asp + 0.5, 0.0, 1.0)));
vec4 paper = premultiply(borderColor);
vec4 card = mix(paper + col * (1.0 - paper.a), photo, imageCover);
col = mix(col, card, cardCover);
if (col.a <= 0.0) return vec4(0.0);
col.rgb /= col.a;
float f = flash * smoothstep(0.0, 0.05, p) * (1.0 - smoothstep(0.05, 0.3, p));
col.rgb = 1.0 - (1.0 - col.rgb) * (1.0 - f);
return col;
}` },
  { id: "glJacobsLadder", name: "Elektrik", group: "Işık ve film", by: "gre", code: `const float bow=0.22;
const float crackle=0.6;
const vec4 glowColor=vec4(0.62, 0.48, 1.0, 1.0);
float jlHash(vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * 0.1031);
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
float jlNoise(vec2 p) {
vec2 i = floor(p);
vec2 f = p - i;
f = f * f * (3.0 - 2.0 * f);
return mix(mix(jlHash(i), jlHash(i + vec2(1.0, 0.0)), f.x),
mix(jlHash(i + vec2(0.0, 1.0)), jlHash(i + vec2(1.0, 1.0)), f.x), f.y) * 2.0 - 1.0;
}
float jlJag(float x, float t) {
return jlNoise(vec2(x * 4.0, t)) * 0.45
+ jlNoise(vec2(x * 13.0, t * 1.7 + 3.1)) * 0.33
+ jlNoise(vec2(x * 38.0, t * 2.9 + 7.4)) * 0.22;
}
vec4 transition(vec2 uv) {
float t = progress * 40.0;
float u = uv.x * 2.0 - 1.0;
float amp = 0.08 * crackle;
float b = bow * (0.4 + 0.6 * progress);
float climb = mix(progress, progress * progress, 0.35);
float y0 = mix(-b - amp - 0.06, 1.0 + amp + 0.06, climb);
float c = y0 + b * (1.0 - u * u) + amp * jlJag(uv.x * ratio, t);
float dy = uv.y - c;
float slope = -4.0 * b * u / ratio;
float norm = inversesqrt(1.0 + slope * slope);
float d = abs(dy) * norm;
float c2 = c + amp * 1.4 * jlJag(uv.x * ratio * 0.7 + 5.3, t * 0.8 + 20.0) * (1.0 - u * u);
float d2 = abs(uv.y - c2) * norm;
float env = smoothstep(0.0, 0.06, progress) * (1.0 - smoothstep(0.94, 1.0, progress));
float buzz = env * (0.85 + 0.15 * jlNoise(vec2(t * 3.0, 1.0)));
float heat = env * exp(-max(dy, 0.0) / 0.12) * smoothstep(0.0, 0.01, dy);
float sx = uv.x + jlNoise(vec2(uv.x * ratio * 14.0, uv.y * 20.0 - t * 0.6)) * 0.012 * heat;
vec4 col = mix(getToColor(uv), getFromColor(vec2(1.0 - abs(1.0 - abs(sx)), uv.y)), smoothstep(-0.06, 0.0, dy));
float after = env * exp(min(dy, 0.0) / 0.18) * (1.0 - smoothstep(-0.02, 0.0, dy));
vec3 g = glowColor.rgb;
float ga = glowColor.a;
col.rgb = min(col.rgb * (1.0 + 0.2 * ga * buzz * exp(-d / 0.06)), vec3(col.a));
col.rgb = mix(col.rgb, col.rgb * 0.75 + g * (0.35 * dot(col.rgb, vec3(0.3, 0.59, 0.11)) + 0.1 * col.a), after * ga * 0.6);
vec2 q = vec2(min(uv.x, 1.0 - uv.x) * ratio, dy);
float roots = exp(-length(q) / 0.02);
float core = ga * buzz * ((1.0 - smoothstep(0.0, 0.0035, d)) + 0.5 * exp(-d / 0.006) + 0.5 * (1.0 - smoothstep(0.0, 0.0025, d2)) + 0.8 * roots);
float halo = ga * buzz * (0.5 * exp(-d / 0.025) + 0.25 * exp(-d / 0.09) + 0.25 * exp(-d2 / 0.012) + 0.6 * exp(-length(q) / 0.06));
vec3 light = clamp(mix(vec3(1.0), g, 0.15) * core + g * halo, 0.0, 1.0);
col.rgb += light * (1.0 - col.rgb);
col.a += max(light.r, max(light.g, light.b)) * (1.0 - col.a);
return col;
}` },
  { id: "glCrossWarp", name: "Akışkan geçiş", group: "Sinematik", by: "Eke Péter", code: `vec4 transition(vec2 p) {
float x = progress;
x=smoothstep(.0,1.0,(x*2.0+p.x-1.0));
return mix(getFromColor((p-.5)*(1.-x)+.5), getToColor((p-.5)*x+.5), x);
}` },
  { id: "glCrossZoom", name: "Hızlı yakınlaşma", group: "Sinematik", by: "rectalogic", code: `const float strength=0.4;
const float PI = 3.141592653589793;
float Linear_ease(in float begin, in float change, in float duration, in float time) {
return change * time / duration + begin;
}
float Exponential_easeInOut(in float begin, in float change, in float duration, in float time) {
if (time == 0.0)
return begin;
else if (time == duration)
return begin + change;
time = time / (duration / 2.0);
if (time < 1.0)
return change / 2.0 * pow(2.0, 10.0 * (time - 1.0)) + begin;
return change / 2.0 * (-pow(2.0, -10.0 * (time - 1.0)) + 2.0) + begin;
}
float Sinusoidal_easeInOut(in float begin, in float change, in float duration, in float time) {
return -change / 2.0 * (cos(PI * time / duration) - 1.0) + begin;
}
float rand (vec2 co) {
return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
}
vec4 crossFade(in vec2 uv, in float dissolve) {
return mix(getFromColor(uv), getToColor(uv), dissolve);
}
vec4 transition(vec2 uv) {
vec2 texCoord = uv.xy / vec2(1.0).xy;
vec2 center = vec2(Linear_ease(0.25, 0.5, 1.0, progress), 0.5);
float dissolve = Exponential_easeInOut(0.0, 1.0, 1.0, progress);
float strength = Sinusoidal_easeInOut(0.0, strength, 0.5, progress);
vec4 color = vec4(0.0);
float total = 0.0;
vec2 toCenter = center - texCoord;
float offset = rand(uv);
for (float t = 0.0; t <= 40.0; t++) {
float percent = (t + offset) / 40.0;
float weight = 4.0 * (percent - percent * percent);
color += crossFade(texCoord + toCenter * percent * strength, dissolve) * weight;
total += weight;
}
return color / total;
}` },
  { id: "glBokehDissolve", name: "Bokeh", group: "Sinematik", by: "gre", code: `const float radius=0.05;
const int blades=0;
const float threshold=0.7;
const float intensity=1.0;
#define PI 3.141592653589793
const int TAPS = 16;
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
float hash12(vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * 0.1031);
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
float highlight(vec4 c, float t) {
float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
if (t >= 1.0) return 0.0;
float h = smoothstep(t, 1.0, lum);
return h * h * c.a;
}
vec4 transition(vec2 uv) {
float t = 1.0 - abs(2.0 * progress - 1.0);
float k = t * t * (3.0 - 2.0 * t);
float w = smoothstep(0.35, 0.65, progress);
float r = radius * k;
float boost = 12.0 * intensity * k;
float n = blades >= 3 ? float(blades) : 0.0;
float sector = n > 0.0 ? 2.0 * PI / n : 1.0;
float apothem = cos(0.5 * sector);
vec2 cell = floor(uv * vec2(ratio, 1.0) * 997.0);
float spin = 2.0 * PI * hash12(cell);
float jitter = hash12(cell + 17.0);
bool useFrom = w < 1.0;
bool useTo = w > 0.0;
vec4 s0 = vec4(0.0);
vec4 s1 = vec4(0.0);
float t0 = 0.0;
float t1 = 0.0;
vec3 l0 = vec3(0.0);
vec3 l1 = vec3(0.0);
if (useFrom) {
vec4 c = getFromColor(uv);
float h = highlight(c, threshold);
float wt = 1.0 + boost * h;
s0 = wt * vec4(c.rgb * c.a, c.a);
t0 = wt;
l0 = h * c.rgb;
}
if (useTo) {
vec4 c = getToColor(uv);
float h = highlight(c, threshold);
float wt = 1.0 + boost * h;
s1 = wt * vec4(c.rgb * c.a, c.a);
t1 = wt;
l1 = h * c.rgb;
}
for (int i = 0; i < TAPS; i++) {
float fi = float(i);
float a = fi * 2.39996323 + spin;
float d = sqrt((fi + jitter) / float(TAPS));
if (n > 0.0) {
float s = mod(a, sector) - 0.5 * sector;
d *= apothem / cos(s);
}
vec2 st = mirror(uv + r * d * vec2(cos(a) / ratio, sin(a)));
if (useFrom) {
vec4 c = getFromColor(st);
float h = highlight(c, threshold);
float wt = 1.0 + boost * h;
s0 += wt * vec4(c.rgb * c.a, c.a);
t0 += wt;
l0 += h * c.rgb;
}
if (useTo) {
vec4 c = getToColor(st);
float h = highlight(c, threshold);
float wt = 1.0 + boost * h;
s1 += wt * vec4(c.rgb * c.a, c.a);
t1 += wt;
l1 += h * c.rgb;
}
}
vec4 b = mix(useFrom ? s0 / t0 : vec4(0.0), useTo ? s1 / t1 : vec4(0.0), w);
if (b.a <= 0.0) {
return vec4(0.0);
}
vec3 rgb = b.rgb / b.a;
vec3 light = mix(l0, l1, w) * (intensity * k * 4.0 / float(TAPS + 1));
rgb = 1.0 - (1.0 - clamp(rgb, 0.0, 1.0)) * exp(-light);
return vec4(rgb, b.a);
}` },
  { id: "glCameraShake", name: "Kamera sarsıntısı", group: "Sinematik", by: "gre", code: `const float strength=0.5;
const float jolts=12.0;
const float blur=0.5;
const float split=0.5;
const int TAPS = 10;
float hash12(vec2 v) {
vec3 v3 = fract(vec3(v.xyx) * 0.1031);
v3 += dot(v3, v3.yzx + 33.33);
return fract((v3.x + v3.y) * v3.z);
}
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
vec3 jolt(float k) {
float a = 2.4 * k + 1.2 * hash12(vec2(k, 11.0));
float m = 0.55 + 0.45 * hash12(vec2(k, 23.0));
return vec3(m * cos(a), m * sin(a), 2.0 * hash12(vec2(k, 37.0)) - 1.0);
}
float envelope(float t) {
float h = clamp(1.6 * (1.0 - abs(2.0 * t - 1.0)), 0.0, 1.0);
return h * h * (3.0 - 2.0 * h);
}
vec4 shot(vec2 uv, float t, bool incoming) {
float env = envelope(t);
float s = (t - 0.5) * jolts;
float k = floor(s);
float g = 1.0 - (s - k);
float e = 1.0 - g * g * g;
vec3 j = mix(jolt(k), jolt(k + 1.0), e) * env;
float omax = 0.14 * strength * env;
float rmax = 0.07 * strength * env;
vec2 off = j.xy * omax;
float roll = j.z * rmax;
float zoom = (cos(rmax) + sin(rmax) * max(ratio, 1.0 / ratio)) / (1.0 - 2.0 * omax);
vec2 q = (uv - 0.5) * vec2(ratio, 1.0);
q = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * q / zoom;
vec2 p = mirror(q / vec2(ratio, 1.0) + 0.5 + off);
vec4 c = incoming ? getToColor(p) : getFromColor(p);
return vec4(c.rgb * c.a, c.a);
}
vec4 transition(vec2 uv) {
float open = envelope(progress);
float shutter = 0.8 * blur / jolts * open;
float lag = 0.2 * split / jolts * open;
vec2 sumR = vec2(0.0);
vec2 sumG = vec2(0.0);
vec2 sumB = vec2(0.0);
float wsum = 0.0;
for (int i = 0; i < TAPS; i++) {
float u = (float(i) + 0.5) / float(TAPS) - 0.5;
float t = progress + u * shutter;
float w = 1.0 - 1.4 * abs(u);
bool incoming = t >= 0.5;
vec4 r = shot(uv, t + lag, incoming);
vec4 c = shot(uv, t, incoming);
vec4 b = shot(uv, t - lag, incoming);
sumR += w * r.ra;
sumG += w * c.ga;
sumB += w * b.ba;
wsum += w;
}
float alpha = (sumR.y + sumG.y + sumB.y) / (3.0 * wsum);
if (alpha <= 0.0) return vec4(0.0);
vec3 color = vec3(
sumR.x / max(sumR.y, 1e-5),
sumG.x / max(sumG.y, 1e-5),
sumB.x / max(sumB.y, 1e-5)
);
return vec4(color, alpha);
}` },
  { id: "glLensPush", name: "Mercek itişi", group: "Sinematik", by: "gre", code: `const vec2 direction=vec2(-1.0, 0.0);
const float strength=0.7;
const float fringe=0.5;
const float blur=0.35;
const int SAMPLES = 24;
float hash(vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
vec4 strip(vec2 q, vec2 d) {
if (q.x >= 0.0 && q.x <= 1.0 && q.y >= 0.0 && q.y <= 1.0) {
return getFromColor(q);
}
return getToColor(mirror(q + d));
}
vec4 transition(vec2 uv) {
vec2 ad = abs(direction);
vec2 d = sign(direction) * step(0.4142 * max(ad.x, ad.y), ad);
if (dot(d, d) == 0.0) d = vec2(-1.0, 0.0);
float p = progress;
float pos = p * p * p * (p * (p * 6.0 - 15.0) + 10.0);
float speed = 30.0 * p * p * (1.0 - p) * (1.0 - p) / 1.875;
float len = clamp(blur, 0.0, 1.0) * 0.25 * speed;
float h = 1.0 - abs(2.0 * p - 1.0);
float hs = h * h * (3.0 - 2.0 * h);
float k = clamp(strength, 0.0, 1.0) * 0.75 * hs;
float ca = clamp(fringe, 0.0, 1.0) * 0.06 * hs;
vec2 aspect = vec2(ratio, 1.0);
float r = length((uv - 0.5) * aspect) / length(0.5 * aspect);
float r2 = r * r;
float jitter = hash(uv * aspect * 731.0);
vec3 col = vec3(0.0);
vec3 wsum = vec3(0.0);
float alpha = 0.0;
for (int i = 0; i < SAMPLES; i++) {
float t = (float(i) + 0.5) / float(SAMPLES);
vec3 w = vec3(t, 1.0 - abs(2.0 * t - 1.0), 1.0 - t);
vec2 q = 0.5 + (uv - 0.5) * (1.0 - k + k * r2) * (1.0 - ca * (1.0 - t) * r2);
float b = fract((float(i) * 7.0 + jitter) / float(SAMPLES)) - 0.5;
vec4 c = strip(q - d * clamp(pos + len * b, 0.0, 1.0), d);
col += w * c.rgb * c.a;
wsum += w * c.a;
alpha += c.a;
}
col /= max(wsum, vec3(1e-5));
col *= 1.0 - 0.45 * k * r2;
return vec4(col, alpha / float(SAMPLES));
}` },
  { id: "glParallaxPush", name: "Paralaks", group: "Sinematik", by: "gre", code: `const vec2 direction=vec2(-1.0, 0.0);
const float parallax=0.1;
const float width=0.45;
const float blur=0.5;
const vec4 pillar=vec4(0.2, 0.17, 0.15, 1.0);
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
vec4 transition(vec2 uv) {
vec2 d = abs(direction.x) >= abs(direction.y)
? vec2(direction.x > 0.0 ? 1.0 : -1.0, 0.0)
: vec2(0.0, direction.y > 0.0 ? 1.0 : -1.0);
float len = d.x != 0.0 ? ratio : 1.0;
float u = (dot(uv - 0.5, d) + 0.5) * len;
float v = d.x != 0.0 ? uv.y : uv.x;
float p = progress;
float e = 0.7 * p * p * (3.0 - 2.0 * p) + 0.3 * p;
float speed = 0.7 * 6.0 * p * (1.0 - p) + 0.3;
float drift = clamp(parallax, 0.0, 0.25);
float da = drift * e;
float db = drift * (1.0 - e);
vec4 a = getFromColor(mirror(0.5 + (uv - 0.5) * (1.0 - 2.0 * da) - d * da));
vec4 b = getToColor(mirror(0.5 + (uv - 0.5) * (1.0 - 2.0 * db) + d * db));
float w = clamp(width, 0.1, 1.0) * min(ratio, 1.0);
float bl = clamp(blur, 0.0, 1.0);
float defocus = w * (0.02 + 0.08 * bl);
float smear = 0.035 * bl * (len + w);
float soft = min(defocus + smear * speed, 0.8 * w);
float reach = 0.5 * w + 0.5 * min(defocus + smear * 0.3, 0.8 * w) + 0.001;
float c = -reach + (len + 2.0 * reach) * e;
float x = (c - u) / (0.5 * w);
float edge = soft / w;
float cover = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, abs(x));
if (cover <= 0.0) return u < c ? b : a;
vec4 bg = mix(a, b, smoothstep(-0.8, 0.8, x));
float xs = clamp(x, -1.0, 1.0);
float n = sqrt(max(1.0 - xs * xs, 0.0));
float lambert = max(0.5 * n - 0.85 * xs, 0.0);
float spec = pow(max(0.6 * n - 0.8 * xs, 0.0), 12.0);
float rim = smoothstep(0.6, 1.0, abs(xs)) * (1.0 - cover);
vec4 side = xs < 0.0 ? a : b;
vec3 lit = pillar.rgb * (0.35 + 1.1 * lambert) * (0.6 + 0.5 * v) + 0.12 * spec;
lit += 0.25 * rim * side.rgb * side.a;
float pa = pillar.a * cover;
vec4 col = vec4(lit * pa + bg.rgb * bg.a * (1.0 - pa), pa + bg.a * (1.0 - pa));
return col.a > 0.0 ? vec4(col.rgb / col.a, col.a) : vec4(0.0);
}` },
  { id: "glSplitDiopter", name: "Bölünmüş odak", group: "Sinematik", by: "gre", code: `const float blurStrength=0.026;
const float seamWidth=0.06;
const float angle=0.12;
const float PI = 3.14159265359;
vec4 bokehFrom(vec2 uv, float radius) {
vec4 acc = getFromColor(uv);
vec2 aspect = vec2(1.0 / ratio, 1.0);
for (int i = 0; i < 8; i++) {
float a = float(i) * 2.39996323;
float r = sqrt((float(i) + 1.0) / 8.0) * radius;
vec2 offset = vec2(cos(a), sin(a)) * r * aspect;
acc += getFromColor(clamp(uv + offset, 0.0, 1.0));
}
return acc / 9.0;
}
vec4 bokehTo(vec2 uv, float radius) {
vec4 acc = getToColor(uv);
vec2 aspect = vec2(1.0 / ratio, 1.0);
for (int i = 0; i < 8; i++) {
float a = float(i) * 2.39996323;
float r = sqrt((float(i) + 1.0) / 8.0) * radius;
vec2 offset = vec2(cos(a), sin(a)) * r * aspect;
acc += getToColor(clamp(uv + offset, 0.0, 1.0));
}
return acc / 9.0;
}
vec4 transition(vec2 uv) {
float env = sin(progress * PI);
vec2 dir = vec2(cos(angle), sin(angle));
float proj = dot(uv - 0.5, dir) + 0.5;
float margin = 0.25 + seamWidth;
float seamPos = mix(-margin, 1.0 + margin, progress);
float d = proj - seamPos;
float sNorm = d / max(seamWidth * 0.75, 0.005);
float seamBand = exp(-sNorm * sNorm);
vec2 refractShift = dir * (d / max(seamWidth, 0.01)) * seamBand * 0.018 * env;
vec2 refractedUV = clamp(uv + refractShift, 0.0, 1.0);
float fromBlur = blurStrength * smoothstep(0.0, 0.28, progress) * (0.45 + 0.55 * smoothstep(-seamWidth, seamWidth * 2.5, d));
float toBlur = blurStrength * 0.65 * env * seamBand;
vec4 fromCol = bokehFrom(refractedUV, fromBlur);
vec4 toCol = bokehTo(refractedUV, toBlur);
vec2 chromaOffset = dir * seamBand * 0.005 * env;
float toR = getToColor(clamp(refractedUV + chromaOffset, 0.0, 1.0)).r;
float toB = getToColor(clamp(refractedUV - chromaOffset, 0.0, 1.0)).b;
toCol.r = mix(toCol.r, toR, seamBand * 0.55 * env);
toCol.b = mix(toCol.b, toB, seamBand * 0.55 * env);
float sideMix = smoothstep(seamWidth, -seamWidth, d);
vec4 result = mix(fromCol, toCol, sideMix);
float hNorm = (d - seamWidth * 0.12) / max(seamWidth * 0.28, 0.004);
float shNorm = (d + seamWidth * 0.18) / max(seamWidth * 0.35, 0.004);
float glassHighlight = exp(-hNorm * hNorm) * 0.16 * env;
float glassShadow = exp(-shNorm * shNorm) * 0.10 * env;
result.rgb = result.rgb * (1.0 - glassShadow) + vec3(0.96, 0.98, 1.0) * glassHighlight * result.a;
return result;
}` },
  { id: "glDoorway", name: "Kapıdan geç", group: "Sinematik", by: "gre", code: `const float reflection=0.4;
const float perspective=0.4;
const float depth=3.0;
const float PI = 3.141592653589793;
vec2 leafHit (float x, float w, float eye, float a) {
float c = cos(a), s = sin(a);
float t = (eye * c - 0.5 * w * s) / (s * (x - 0.5 * w) + eye * c);
vec2 hit = vec2(0.5 * w + t * (x - 0.5 * w), eye * (t - 1.0));
return vec2(t, hit.x * c - hit.y * s);
}
float project (vec2 p, float w, float eye) {
return 0.5 * w + (p.x - 0.5 * w) * eye / (eye + p.y);
}
float easeInOut (float t) {
return t < 0.5 ? 4.0 * t * t * t : 1.0 - 4.0 * (1.0 - t) * (1.0 - t) * (1.0 - t);
}
vec4 room (vec2 uv, float x, float edgeL, float edgeR, float close, float dolly) {
float size = mix(max(depth, 1.0), 1.0, dolly);
vec2 p = (uv - 0.5) * size + 0.5;
float soft = 0.004 * (size - 1.0) + 1e-6;
vec2 m = smoothstep(-soft, soft, p) * smoothstep(-soft, soft, 1.0 - p);
vec4 c = getToColor(clamp(p, 0.0, 1.0)) * (m.x * m.y);
if (p.y < 0.0) {
vec2 r = vec2(p.x, -1.2 * p.y - 0.02);
float f = reflection * (1.0 - r.y) * m.x * smoothstep(0.0, 0.01, r.y);
c += getToColor(clamp(r, 0.0, 1.0)) * f * (1.0 - m.y);
}
float wl = 0.03 + 0.12 * close;
float shadow = (1.0 - smoothstep(0.0, wl, x - edgeL)) + (1.0 - smoothstep(0.0, wl, edgeR - x));
float light = (1.0 + 0.6 * close * close) * (1.0 - 0.7 * close * min(shadow, 1.0));
return vec4(min(c.rgb * light, vec3(c.a)), c.a);
}
vec4 transition (vec2 uv) {
float w = ratio;
float x = uv.x * w;
float eye = max(w, 1.0) * (0.5 + 0.2 / max(perspective, 0.01));
float swing = progress * progress * (3.0 - 2.0 * progress);
float a = min(atan(2.0 * eye / w) + 0.1, 0.5 * PI) * swing;
float dolly = mix(easeInOut(progress), progress, 0.3);
float hw = 0.5 * w;
vec2 front = hw * vec2(cos(a), -sin(a));
float thick = 0.02 * w * (1.0 - smoothstep(0.8, 1.0, swing));
float edgeL = project(front, w, eye);
float backL = project(front + thick * vec2(sin(a), cos(a)), w, eye);
float close = 1.0 - swing;
vec4 back = room(uv, x, backL, w - backL, close, dolly);
bool left = x < hw;
float lx = left ? x : w - x;
vec2 hit = leafHit(lx, w, eye, a);
float s = clamp(hit.y, 0.0, hw);
float v = 0.5 + (uv.y - 0.5) * hit.x;
vec4 leaf = getFromColor(clamp(vec2(left ? s / w : 1.0 - s / w, v), 0.0, 1.0));
leaf.rgb *= 1.0 - 0.5 * (1.0 - cos(a)) - 0.25 * sin(a) * (s / hw);
vec4 side = getFromColor(clamp(vec2(left ? 0.499 : 0.501, v), 0.0, 1.0));
side.rgb = min(side.rgb * 1.5, vec3(side.a));
float aa = 0.003 * min(1.0, 20.0 * min(a, close)) + 1e-6;
vec4 c = mix(back, side, smoothstep(-aa, aa, backL - lx));
return mix(c, leaf, smoothstep(-aa, aa, edgeL - lx));
}` },
  { id: "glInsideCube", name: "Küpün içi", group: "Sinematik", by: "gre", code: `const vec2 direction=vec2(1.0, 0.0);
const float fov=90.0;
const float shading=0.6;
const vec4 background=vec4(0.09, 0.09, 0.1, 1.0);
const float PI = 3.141592653589793;
const float EDGE = 0.002;
vec4 premultiply(vec4 c) {
return vec4(c.rgb * c.a, c.a);
}
float cornerShadow(float dist, float size) {
float k = 1.0 - smoothstep(0.0, size, dist);
return k * k;
}
vec4 wallColor(vec2 l, bool incoming, bool vertical, float s) {
vec2 h = vec2(l.x * s, l.y);
vec2 p = vertical ? h.yx : h;
vec2 st = clamp(p / vec2(ratio, 1.0) + 0.5, 0.0, 1.0);
return premultiply(incoming ? getToColor(st) : getFromColor(st));
}
vec4 transition(vec2 uv) {
bool vertical = abs(direction.y) > abs(direction.x);
float s = (vertical ? direction.y : direction.x) < 0.0 ? -1.0 : 1.0;
vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
vec2 q = vertical ? p.yx : p;
q.x *= s;
float A = vertical ? 0.5 : 0.5 * ratio;
float B = vertical ? 0.5 * ratio : 0.5;
float F = A / tan(radians(clamp(fov, 55.0, 170.0)) * 0.5);
float e = smoothstep(0.0, 1.0, progress);
float th = 0.5 * PI * e;
float c = cos(th);
float sn = sin(th);
float amount = max(sin(PI * e), 0.0);
float aa = EDGE * min(1.0, 40.0 * amount) + 1e-6;
float shadow = shading * min(1.0, 4.0 * amount);
vec2 cam = (A - F) * e * vec2(1.0, -1.0);
vec2 d = vec2(q.x * c + F * sn, F * c - q.x * sn);
vec2 P = vec2(A, F) - cam;
float sc = F * (P.x * c - P.y * sn) / max(P.x * sn + P.y * c, 1e-6);
float tf = d.y > 1e-6 ? (F - cam.y) / d.y : 1e6;
float af = cam.x + tf * d.x;
vec2 lf = vec2(af, q.y * tf);
float ti = d.x > 1e-6 ? (A - cam.x) / d.x : 1e6;
float ai = (F - A) - (cam.y + ti * d.y);
vec2 li = vec2(ai, q.y * ti);
float size = 0.8 * min(A, B);
float edgeF = cornerShadow(A - af, size) + 0.5 * cornerShadow(B - abs(lf.y), size);
float edgeI = cornerShadow(ai + A, size) + 0.5 * cornerShadow(B - abs(li.y), size);
float shadeF = (1.0 - shading * 0.8 * (1.0 - c)) * (1.0 - 0.7 * shadow * min(edgeF, 1.0));
float shadeI = (1.0 - shading * 0.8 * (1.0 - sn)) * (1.0 - 0.7 * shadow * min(edgeI, 1.0));
float wF = clamp(0.5 + (sc - q.x) / aa, 0.0, 1.0);
float covF = wF * clamp(0.5 + (B / tf - abs(q.y)) / aa, 0.0, 1.0)
* clamp(0.5 + (af + A) * d.y / (tf * F * aa), 0.0, 1.0);
float covI = (1.0 - wF) * clamp(0.5 + (B / ti - abs(q.y)) / aa, 0.0, 1.0)
* clamp(0.5 + (A - ai) * d.x / (ti * F * aa), 0.0, 1.0);
vec4 colF = covF > 0.0 ? wallColor(lf, false, vertical, s) : vec4(0.0);
vec4 colI = covI > 0.0 ? wallColor(li, true, vertical, s) : vec4(0.0);
colF.rgb *= shadeF;
colI.rgb *= shadeI;
vec4 bg = premultiply(background);
float cov = covF + covI;
if (cov < 1.0) {
float tb = min(B / max(abs(q.y), 1e-6), min(tf, ti));
vec2 fl = cam + tb * d;
float edgeB = cornerShadow(F - fl.y, size) + cornerShadow(A - fl.x, size);
bg.rgb *= 1.0 - 0.5 * shadow * min(edgeB, 1.0);
}
vec4 col = colF * covF + colI * covI + bg * (1.0 - cov);
return col.a > 0.0 ? vec4(col.rgb / col.a, col.a) : vec4(0.0);
}` },
  { id: "glRunway", name: "Pist", group: "Sinematik", by: "gre", code: `const float lift=0.7;
const float reflection=0.35;
const float F = 1.5;
const float PI = 3.14159265;
vec4 haze(vec3 d, float w) {
vec4 ca = vec4(0.0);
vec4 cb = vec4(0.0);
for (int i = 0; i < 4; i++) {
float k = float(i);
vec2 q = 0.5 + (0.15 + 0.07 * k) * vec2(cos(k * 2.4), sin(k * 2.4));
vec4 fa = getFromColor(q);
vec4 fb = getToColor(q);
ca += vec4(fa.rgb * fa.a, fa.a);
cb += vec4(fb.rgb * fb.a, fb.a);
}
vec4 c = mix(ca, cb, w);
float e = d.y / length(d);
return vec4(c.rgb / max(c.a, 1e-4) * (0.36 + 0.42 * exp(-8.0 * e * e)), c.a / 4.0);
}
vec3 hitTo(vec3 o, vec3 d) {
float t = (1.0 - o.z) / d.z;
vec3 h = o + d * t;
return vec3(h.x / ratio + 0.5, h.y, d.z > 0.0 ? t : -1.0);
}
float cover(vec2 q, float t, float aa) {
vec2 e = min(q, 1.0 - q) * vec2(ratio, 1.0);
return t > 0.0 ? clamp(0.5 + min(e.x, e.y) * F / (t * aa), 0.0, 1.0) : 0.0;
}
vec3 mirrored(vec3 o, vec3 r) {
vec3 h = hitTo(o, r);
if (h.z <= 0.0 || h.x < 0.0 || h.x > 1.0 || h.y < 0.0 || h.y > 1.0) return vec3(0.0);
vec4 c = getToColor(h.xy);
return c.rgb * c.a * (1.0 - h.y);
}
vec4 transition(vec2 uv) {
float p = progress;
float s = clamp(p / 0.4, 0.0, 1.0);
float b = clamp((p - 0.4) / 0.14, 0.0, 1.0);
float a = 0.5 * PI * s * s - 0.24 * b * (1.0 - b);
float x = 1.0 - (1.0 - p) * sqrt(1.0 - p);
float env = sin(PI * x);
env *= env;
float m = smoothstep(0.05, 1.0, p);
float pitch = 0.75 * lift * env;
vec3 o = vec3(0.0, 0.5 + 1.1 * lift * env, -F + m);
vec3 fw = vec3(0.0, -sin(pitch), cos(pitch));
vec3 up = vec3(0.0, cos(pitch), sin(pitch));
vec3 d = vec3((uv.x - 0.5) * ratio, 0.0, 0.0) + up * (uv.y - 0.5) + fw * F;
float aa = max(0.0025 * min(1.0, 120.0 * p * (1.0 - p)), 1e-4);
float w = smoothstep(0.2, 0.8, p);
vec4 c = haze(d, w);
if (d.y < 0.0) {
vec3 hg = o - d * (o.y / d.y);
c.rgb = c.rgb * 0.55 + 0.5 * reflection * sin(a) * mirrored(hg, vec3(d.x, -d.y, d.z));
}
vec3 ht = hitTo(o, d);
c = mix(c, getToColor(ht.xy), cover(ht.xy, ht.z, aa));
vec3 along = vec3(0.0, cos(a), sin(a));
vec3 n = vec3(0.0, -sin(a), cos(a));
float dn = dot(d, n);
float tf = -dot(o, n) / (abs(dn) < 1e-4 ? (dn < 0.0 ? -1e-4 : 1e-4) : dn);
vec3 hf = o + d * tf;
vec2 qf = vec2(hf.x / ratio + 0.5, dot(hf, along));
vec4 f = getFromColor(qf);
float lie = sin(a);
f.rgb *= (1.0 - 0.2 * lie) * (1.0 - 0.5 * lie * exp(-10.0 * abs(1.0 - qf.y)));
f.rgb += reflection * lie * 0.6 * mirrored(hf, reflect(d, n));
return mix(c, f, cover(qf, tf, aa));
}` },
  { id: "glSlashSplit", name: "Çapraz kesik", group: "Sinematik", by: "gre", code: `const float angle=25.0;
const float separation=0.06;
const vec4 flash=vec4(1.0, 0.96, 0.88, 1.0);
const vec4 shadow=vec4(0.0, 0.0, 0.0, 0.45);
const float CUT = 0.18;
const float EDGE = 0.0015;
const vec2 SHADOW_OFFSET = vec2(0.015, -0.022);
const float SHADOW_BLUR = 0.035;
float boxDistance (vec2 q) {
vec2 d = abs(q) - 0.5 * vec2(ratio, 1.0);
return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
vec3 piece (vec2 q, vec2 v, vec2 n, float s) {
vec2 y = q - v;
return vec3(y, max(boxDistance(y), -s * dot(y, n)) - 0.5 * EDGE);
}
vec4 transition (vec2 uv) {
float p = progress;
float a = radians(angle);
vec2 T = vec2(cos(a), sin(a));
vec2 N = vec2(-T.y, T.x);
vec2 q = (uv - 0.5) * vec2(ratio, 1.0);
float d = dot(q, N);
float along = dot(q, T);
float t = clamp((p - 0.8 * CUT) / (1.0 - 0.8 * CUT), 0.0, 1.0);
float open = separation * (1.0 - pow(1.0 - t, 3.0));
float margin = length(SHADOW_OFFSET) + SHADOW_BLUR + 2.0 * EDGE;
float exitX = (ratio + separation + margin) / max(abs(T.x), 1e-3);
float exitY = (1.0 + separation + margin) / max(abs(T.y), 1e-3);
float slide = min(exitX, exitY) * t * t * (1.5 - 0.5 * t);
vec2 vUp = T * slide + N * open;
vec4 to = getToColor(uv);
vec2 sq = q - SHADOW_OFFSET;
float sdUp = piece(sq, vUp, N, 1.0).z;
float sdDown = piece(sq, -vUp, N, -1.0).z;
float sh = shadow.a * smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(-0.5 * SHADOW_BLUR, SHADOW_BLUR, min(sdUp, sdDown)));
vec4 c = vec4(mix(to.rgb, shadow.rgb, sh), to.a);
float reach = 0.5 * length(vec2(ratio, 1.0)) + 0.1;
float k = clamp(p / CUT, 0.0, 1.0);
float head = mix(-reach, reach, 1.0 - (1.0 - k) * (1.0 - k));
float behind = head - along;
float drawn = clamp(0.5 + behind / EDGE, 0.0, 1.0);
float rim = flash.a * smoothstep(0.0, CUT, p) * (1.0 - 0.6 * t) * drawn;
for (int i = 0; i < 2; i++) {
float s = i == 0 ? 1.0 : -1.0;
vec3 h = piece(q, s * vUp, N, s);
float cover = clamp(0.5 - h.z / EDGE, 0.0, 1.0);
vec4 col = getFromColor(clamp(h.xy / vec2(ratio, 1.0) + 0.5, 0.0, 1.0));
float e = max(s * dot(h.xy, N), 0.0);
col.rgb = mix(col.rgb, flash.rgb, rim * exp(-e / 0.004) * col.a);
c = mix(c, col, cover);
}
float tail = drawn * (0.35 + 0.65 * exp(-max(behind, 0.0) * 4.0));
float env = smoothstep(0.0, 0.03, p) * (1.0 - smoothstep(CUT, CUT + 0.12, p));
float core = exp(-abs(d) / 0.0025) + 0.35 * exp(-abs(d) / 0.02);
float spark = exp(-length(vec2(behind, d)) / 0.03) * (1.0 - k);
float glow = flash.a * env * (core * tail + spark);
float burst = flash.a * 0.25 * smoothstep(0.6 * CUT, CUT, p) * (1.0 - smoothstep(CUT, CUT + 0.15, p));
c.rgb = mix(c.rgb, flash.rgb, burst * c.a);
c.rgb += flash.rgb * glow * c.a;
return c;
}` },
  { id: "glShardPush", name: "Cam kırıkları", group: "Sinematik", by: "gre", code: `const float size=0.62;
const float angle=14.0;
const float stagger=0.4;
const float shadow=0.5;
const float AA = 0.0012;
const float TRIANGLE_HEIGHT = 0.86603;
float eased(float t) {
t = clamp(t, 0.0, 1.0);
return t * t * t * (t * (6.0 * t - 15.0) + 10.0);
}
vec2 mirrored(vec2 p) {
return 1.0 - abs(mod(p, 2.0) - 1.0);
}
vec2 rotated(vec2 p, vec2 cs) {
return vec2(cs.x * p.x - cs.y * p.y, cs.y * p.x + cs.x * p.y);
}
vec3 triangleAt(vec2 q) {
vec2 k = vec2(q.x - q.y * 0.57735, q.y * 1.1547);
vec2 cell = floor(k);
return vec3(cell, step(k.x - cell.x + k.y - cell.y, 1.0));
}
vec3 barycentric(vec2 q, vec3 tri) {
vec2 f = vec2(q.x - q.y * 0.57735, q.y * 1.1547) - tri.xy;
return tri.z > 0.5 ? vec3(f, 1.0 - f.x - f.y) : vec3(1.0 - f, f.x + f.y - 1.0);
}
vec2 towardCorner(float corner, float up) {
vec2 d = corner < 0.5 ? vec2(0.86603, -0.5) : corner < 1.5 ? vec2(0.0, 1.0) : vec2(-0.86603, -0.5);
return up > 0.5 ? d : -d;
}
vec4 shard(vec2 uv, vec2 q, vec2 cs) {
vec3 tri = triangleAt(q);
vec3 bary = barycentric(q, tri);
float corner = mod(tri.x + 2.0 * tri.y + tri.z, 3.0);
float along = corner < 0.5 ? bary.x : corner < 1.5 ? bary.y : bary.z;
vec2 mid = tri.xy + mix(vec2(0.6667), vec2(0.3333), tri.z);
mid = rotated(vec2(mid.x + mid.y * 0.5, mid.y * TRIANGLE_HEIGHT) * size, cs);
float order = clamp(0.5 + dot(mid, vec2(0.8, -0.6)) / (0.8 * ratio + 0.6), 0.0, 1.0);
float e = eased(progress * (1.0 + stagger) - stagger * order);
float run = size * TRIANGLE_HEIGHT;
vec2 move = rotated(towardCorner(corner, tri.z), cs) * run / vec2(ratio, 1.0);
vec4 from = getFromColor(mirrored(uv - move * e));
vec4 to = getToColor(mirrored(uv + move * (1.0 - e)));
float px = AA / run;
float seam = along - e - 0.12 * smoothstep(0.5, 1.0, e) + px;
float busy = smoothstep(0.0, 0.15, e) * (1.0 - smoothstep(0.85, 1.0, e));
from.rgb *= 1.0 - shadow * busy * exp(-max(0.0, seam) * run * 16.0);
vec4 col = mix(from, to, 1.0 - smoothstep(-px, px, seam));
float rim = min(bary.x, min(bary.y, bary.z)) * run;
col.rgb *= 1.0 - 0.4 * shadow * busy * exp(-rim * 110.0);
return col;
}
vec4 transition(vec2 uv) {
float a = radians(angle);
vec2 cs = vec2(cos(a), sin(a));
vec2 q = rotated((uv - 0.5) * vec2(ratio, 1.0), vec2(cs.x, -cs.y)) / size;
vec3 tri = triangleAt(q);
vec3 bary = barycentric(q, tri);
float rim = min(bary.x, min(bary.y, bary.z));
float side = bary.x <= rim ? 0.0 : bary.y <= rim ? 1.0 : 2.0;
float dist = rim * TRIANGLE_HEIGHT;
vec2 beyond = q - towardCorner(side, tri.z) * (2.0 * dist + 1e-4);
float blend = 0.5 * (1.0 - smoothstep(0.0, AA / size, dist));
return mix(shard(uv, q, cs), shard(uv, beyond, cs), blend);
}` },
  { id: "glBadBytes", name: "Bozuk veri", group: "Dijital", by: "gre", code: `const float rows=30.0;
const float tint=0.55;
const int EVENTS = 9;
float hash(float n) {
float q = fract(n * 0.1031 + 0.37);
q *= q + 33.33;
return fract(q * (q + q));
}
float luma(vec3 c) {
return dot(c, vec3(0.299, 0.587, 0.114));
}
vec4 transition(vec2 uv) {
float p = progress;
vec2 n = floor(vec2(rows * ratio, rows));
vec2 b = min(floor(uv * n), n - 1.0);
float d = (n.y - 1.0 - b.y) * n.x + b.x;
float shift = 0.0, chroma = 0.0, seg = 0.0;
vec3 dc = vec3(0.0);
for (int i = 0; i < EVENTS; i++) {
float f = float(i), h = hash(f + 3.0);
if (d < floor(n.x * n.y * (f + 0.8 * h) / float(EVENTS))) break;
float on = 0.03 + 0.4 * hash(f + 41.0), off = 0.6 + 0.36 * hash(f + 19.0);
seg = f + 1.0;
if (p < on || p > off) continue;
float restart = 1.0 + floor(3.0 * (p - on) / (off - on));
shift += floor((h - 0.5) * 0.5 * n.x) * (0.5 + 0.5 * restart);
chroma += floor((hash(f + 77.0) - 0.5) * 8.0);
dc += (vec3(hash(f + 5.0 + restart), hash(f + 25.0), hash(f + 61.0)) - 0.5) * 1.6 * (mod(f, 2.0) * 2.0 - 1.0);
}
dc /= 1.0 + 0.9 * length(dc);
vec2 q = vec2(fract(uv.x + floor(shift) / n.x), uv.y);
vec2 r = vec2(fract(uv.x + (floor(shift) + chroma) / n.x), uv.y);
bool incoming = p > 0.3 + 0.4 * hash(seg + 11.0);
vec4 c = incoming ? getToColor(q) : getFromColor(q);
vec3 hue = incoming ? getToColor(r).rgb : getFromColor(r).rgb;
vec3 col = luma(c.rgb) + (hue - luma(hue)) * (1.0 + 0.8 * min(length(dc), 1.0));
col += tint * (dc - 0.6 * luma(dc));
return vec4(clamp(col, 0.0, 1.0), c.a);
}` },
  { id: "glGlitchDisplace", name: "Dijital kayma", group: "Dijital", by: "Matt DesLauriers", code: `float random(vec2 co)
{
float a = 12.9898;
float b = 78.233;
float c = 43758.5453;
float dt= dot(co.xy ,vec2(a,b));
float sn= mod(dt,3.14);
return fract(sin(sn) * c);
}
float voronoi( in vec2 x ) {
vec2 p = floor( x );
vec2 f = fract( x );
float res = 8.0;
for( float j=-1.; j<=1.; j++ )
for( float i=-1.; i<=1.; i++ ) {
vec2  b = vec2( i, j );
vec2  r = b - f + random( p + b );
float d = dot( r, r );
res = min( res, d );
}
return sqrt( res );
}
vec2 displace(vec4 tex, vec2 texCoord, float dotDepth, float textureDepth, float strength) {
float b = voronoi(.003 * texCoord + 2.0);
float g = voronoi(0.2 * texCoord);
float r = voronoi(texCoord - 1.0);
vec4 dt = tex * 1.0;
vec4 dis = dt * dotDepth + 1.0 - tex * textureDepth;
dis.x = dis.x - 1.0 + textureDepth*dotDepth;
dis.y = dis.y - 1.0 + textureDepth*dotDepth;
dis.x *= strength;
dis.y *= strength;
vec2 res_uv = texCoord ;
res_uv.x = res_uv.x + dis.x - 0.0;
res_uv.y = res_uv.y + dis.y;
return res_uv;
}
float ease1(float t) {
return t == 0.0 || t == 1.0
? t
: t < 0.5
? +0.5 * pow(2.0, (20.0 * t) - 10.0)
: -0.5 * pow(2.0, 10.0 - (t * 20.0)) + 1.0;
}
float ease2(float t) {
return t == 1.0 ? t : 1.0 - pow(2.0, -10.0 * t);
}
vec4 transition(vec2 uv) {
vec2 p = uv.xy / vec2(1.0).xy;
vec4 color1 = getFromColor(p);
vec4 color2 = getToColor(p);
vec2 disp = displace(color1, p, 0.33, 0.7, 1.0-ease1(progress));
vec2 disp2 = displace(color2, p, 0.33, 0.5, ease2(progress));
vec4 dColor1 = getToColor(disp);
vec4 dColor2 = getFromColor(disp2);
float val = ease1(progress);
vec3 gray = vec3(dot(min(dColor2, dColor1).rgb, vec3(0.299, 0.587, 0.114)));
dColor2 = vec4(gray * 2.0, dColor2.a);
color1 = mix(color1, dColor2, smoothstep(0.0, 0.5, progress));
color2 = mix(color2, dColor1, smoothstep(1.0, 0.5, progress));
return mix(color1, color2, val);
}` },
  { id: "glHologram", name: "Hologram", group: "Dijital", by: "gre", code: `const vec3 tint=vec3(0.2, 0.75, 1.0);
const vec4 background=vec4(0.0, 0.02, 0.05, 1.0);
const float scanlines=150.0;
const float jitter=0.04;
const float flicker=0.6;
const float PI = 3.14159265;
const float STEPS = 32.0;
float hash(vec2 p) {
p = fract(p * vec2(443.897, 441.423));
p += dot(p, p.yx + 19.19);
return fract((p.x + p.y) * p.x);
}
float luma(vec3 c) {
return dot(c, vec3(0.299, 0.587, 0.114));
}
vec4 premultiplied(vec4 c) {
return vec4(c.rgb * c.a, c.a);
}
vec4 source(vec2 uv, float m) {
return m > 0.5 ? getToColor(uv) : getFromColor(uv);
}
vec4 transition(vec2 uv) {
float p = progress;
float h = smoothstep(0.0, 0.3, p) * (1.0 - smoothstep(0.7, 1.0, p));
float b = smoothstep(0.0, 1.0, 1.0 - abs(p - 0.5) / 0.22);
float f = floor(p * STEPS);
float band = floor(uv.y * 36.0);
float jump = step(1.0 - (0.2 + 0.6 * b) * h, hash(vec2(band, f)));
float offset = (hash(vec2(band, f + 0.37)) - 0.5) * 2.0 * jitter * jump * (0.3 + 0.7 * b);
offset += sin(uv.y * 23.0 + f * 1.7) * 0.0015 * h;
vec2 q = uv + vec2(offset, 0.0);
float m = step(hash(vec2(floor(uv.y * 24.0), 7.0)), (p - 0.35) / 0.3);
vec4 c = source(clamp(q, 0.0, 1.0), m);
vec2 dx = vec2(0.003 + 0.01 * b, 0.0);
float l = luma(c.rgb);
vec4 cr = source(clamp(q + dx, 0.0, 1.0), m);
vec4 cb = source(clamp(q - dx, 0.0, 1.0), m);
float lr = luma(cr.rgb) * cr.a;
float lb = luma(cb.rgb) * cb.a;
vec3 g = smoothstep(0.05, 0.9, vec3(lr, l, lb));
vec3 holo = tint * (0.06 + 1.25 * g) + 0.45 * g * g * g;
float roll = fract(uv.y + 2.0 * p);
holo += tint * 0.35 * smoothstep(0.85, 1.0, roll) * (1.0 - smoothstep(0.98, 1.0, roll));
holo = clamp(holo, 0.0, 1.0);
float inside = step(0.0, q.x) * step(q.x, 1.0);
float lines = 0.5 + 0.5 * sin((uv.y * scanlines - p * 6.0) * 2.0 * PI);
float vis = mix(1.0, 0.15 + 0.85 * lines, h);
vis *= 1.0 - flicker * (0.25 + 0.75 * b) * hash(vec2(f, 3.1)) * h;
float gap = step(hash(vec2(floor(uv.y * 90.0), f + 0.71)), flicker * 0.45 * b);
vis *= 1.0 - gap;
vec4 layer = vec4(holo, c.a * vis * inside);
vec4 plain = premultiplied(source(uv, m));
vec4 back = premultiplied(vec4(background.rgb, background.a * max(plain.a, layer.a)));
vec4 holoColor = premultiplied(layer) + back * (1.0 - layer.a);
vec4 o = mix(plain, holoColor, h);
return o.a > 0.0 ? vec4(o.rgb / o.a, o.a) : vec4(0.0);
}` },
  { id: "glRadarSweep", name: "Radar", group: "Dijital", by: "gre", code: `const vec4 phosphorColor=vec4(0.12, 0.95, 0.42, 1.0);
const float rings=4.0;
const float trailLength=0.35;
const float TWO_PI = 6.28318530718;
float hash21(vec2 p) {
p = fract(p * vec2(123.34, 456.21));
p += dot(p, p + 45.32);
return fract(p.x * p.y);
}
vec4 transition(vec2 uv) {
float env = smoothstep(0.0, 0.12, progress) * smoothstep(1.0, 0.88, progress);
vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
float r = length(p);
vec2 dir = r > 0.0001 ? p : vec2(0.0, 1.0);
float normAngle = mod(atan(dir.x, dir.y) / TWO_PI + 1.0, 1.0);
float sweep = mix(-0.04, 1.04, progress);
float angleDist = sweep - normAngle;
float revealed = smoothstep(-0.015, 0.015, angleDist);
float trail = exp(-max(angleDist, 0.0) / (trailLength * 0.35))
* smoothstep(-0.008, 0.004, angleDist);
float beamArm = exp(-abs(angleDist) * 140.0);
float maxR = length(vec2(0.5 * ratio, 0.5));
float ringPhase = fract(r / (maxR / rings));
float ringLine = smoothstep(0.032, 0.0, min(ringPhase, 1.0 - ringPhase));
float crossLine = smoothstep(0.0045, 0.0, abs(p.x)) + smoothstep(0.0045, 0.0, abs(p.y));
float reticle = clamp(ringLine * 0.55 + crossLine * 0.35, 0.0, 1.0);
vec2 polarCell = floor(vec2(r * 7.5, normAngle * 18.0));
vec2 polarLocal = fract(vec2(r * 7.5, normAngle * 18.0));
float rnd = hash21(polarCell);
vec2 blipPos = vec2(0.3 + 0.4 * fract(rnd * 13.7), 0.3 + 0.4 * fract(rnd * 29.3));
float blipDot = smoothstep(0.22, 0.04, length(polarLocal - blipPos)) * step(0.76, rnd);
float blipGlow = blipDot * trail * 1.4;
vec4 fromCol = getFromColor(uv);
vec4 toCol = getToColor(uv);
vec4 base = mix(fromCol, toCol, revealed);
float toLuma = dot(toCol.rgb, vec3(0.299, 0.587, 0.114));
vec3 phosphorImage = phosphorColor.rgb * (0.28 + toLuma * 1.15);
vec3 rgb = mix(base.rgb, phosphorImage, trail * 0.52 * env);
vec3 overlay = phosphorColor.rgb * (trail * 0.42 + beamArm * 1.1 + reticle * 0.24 + blipGlow);
rgb += overlay * env * base.a;
return vec4(rgb, base.a);
}` },
  { id: "glPixelStretch", name: "Piksel uzatma", group: "Dijital", by: "gre", code: `const vec2 direction=vec2(1.0, 0.0);
const float stretch=0.45;
const float chroma=0.5;
const float softness=0.03;
const float jitter=0.5;
float hash(float n) {
n = fract(n * 0.1031);
n *= n + 33.33;
n *= n + n;
return fract(n);
}
float smax(float x, float y, float k) {
float h = max(k - abs(x - y), 0.0) / k;
return max(x, y) + h * h * k * 0.25;
}
vec2 at(vec2 uv, float s0, float s, vec2 d, float ext) {
return clamp(uv + d * (s - s0) * ext, 0.0, 1.0);
}
vec4 transition(vec2 uv) {
vec2 d = normalize(direction + vec2(1e-6, 0.0));
float ext = abs(d.x) + abs(d.y);
float s = 0.5 + dot(uv - 0.5, d) / ext;
vec2 n = vec2(-d.y, d.x);
float t = dot((uv - 0.5) * vec2(ratio, 1.0), n);
float row = floor(t * 540.0);
float clump = floor(t * 60.0);
float rnd = 0.6 * hash(row + 17.0) + 0.4 * hash(clump + 311.0);
float p = progress;
float k = softness + 1e-4;
float margin = k + 0.002;
float a = mix(-margin, 1.0 + margin, mix(p, p * p * (3.0 - 2.0 * p), 0.5));
float h = clamp(4.0 * a * (1.0 - a), 0.0, 1.0);
float len = stretch * h * (1.0 - 0.6 * jitter * rnd);
float split = 0.02 * chroma * h;
vec4 fr = getFromColor(at(uv, s, smax(s, a + split, k), d, ext));
vec4 fg = getFromColor(at(uv, s, smax(s, a, k), d, ext));
vec4 fb = getFromColor(at(uv, s, smax(s, a - split, k), d, ext));
vec4 streak = vec4(fr.r, fg.g, fb.b, fg.a);
float behind = step(s, a);
streak.rgb *= 1.0 + 0.06 * jitter * h * (hash(row * 3.0 + 5.0) - 0.5) * behind;
float w = smoothstep(len - k, len + k, a - s);
return mix(streak, getToColor(uv), w);
}` },
  { id: "glPixelize", name: "Piksellenme", group: "Dijital", by: "gre", code: `const ivec2 squaresMin=ivec2(20);
const int steps=50;
vec4 transition(vec2 uv) {
float d = min(progress, 1.0 - progress);
float dist = steps>0 ? ceil(d * float(steps)) / float(steps) : d;
vec2 squareSize = 2.0 * dist / vec2(squaresMin);
vec2 p = dist>0.0 ? (floor(uv / squareSize) + 0.5) * squareSize : uv;
return mix(getFromColor(p), getToColor(p), progress);
}` },
  { id: "glForceField", name: "Güç alanı", group: "Dijital", by: "gre", code: `const float size=9.0;
const float glow=1.0;
const vec4 shieldColor=vec4(0.35, 0.85, 1.0, 1.0);
const vec2 HIT0 = vec2(0.30, 0.64);
const vec2 HIT1 = vec2(0.74, 0.34);
const vec2 HIT2 = vec2(0.22, 0.22);
const vec2 HIT3 = vec2(0.78, 0.80);
const vec3 SHOT = vec3(0.12, 0.24, 0.36);
const float END = 0.9;
const float GROW = 0.1;
float hexDist(vec2 p) {
p = abs(p);
return max(p.x, dot(p, vec2(0.5, 0.8660254)));
}
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
vec2 toAspect(vec2 v) {
return (v - 0.5) * vec2(ratio, 1.0);
}
float arrival(vec2 q, vec4 shots) {
return min(
min(shots.x + length(q - toAspect(HIT0)), shots.y + length(q - toAspect(HIT1))),
min(shots.z + length(q - toAspect(HIT2)), shots.w + length(q - toAspect(HIT3)))
);
}
vec4 shotTimes() {
float s1 = min(SHOT.x, 0.6 * arrival(toAspect(HIT1), vec4(0.0, 9.0, 9.0, 9.0)));
float s2 = min(SHOT.y, 0.6 * arrival(toAspect(HIT2), vec4(0.0, s1, 9.0, 9.0)));
float s3 = min(SHOT.z, 0.6 * arrival(toAspect(HIT3), vec4(0.0, s1, s2, 9.0)));
return vec4(0.0, s1, s2, s3);
}
float timing(float t, float last) {
return END * smoothstep(0.0, 1.0, t / last);
}
float flare(vec2 q, vec2 hit, float t0) {
float dt = max(progress - t0, 0.0);
vec2 d = q - toAspect(hit);
return dt / (dt + 0.01) * exp(-dt / 0.07 - dot(d, d) / 0.006);
}
vec4 transition(vec2 uv) {
vec2 ar = vec2(ratio, 1.0);
vec2 toCells = ar * size / min(ratio, 1.0);
vec2 p = (uv - 0.5) * toCells;
const vec2 grid = vec2(1.0, 1.7320508);
vec2 a = (floor(p / grid) + 0.5) * grid;
vec2 b = (floor((p - 0.5 * grid) / grid) + 1.0) * grid;
vec2 center = dot(p - a, p - a) < dot(p - b, p - b) ? a : b;
vec2 local = p - center;
vec2 q = (uv - 0.5) * ar;
vec4 shots = shotTimes();
float h = 0.5 * ratio;
float last = max(
max(max(arrival(vec2(-h, -0.5), shots), arrival(vec2(h, -0.5), shots)), max(arrival(vec2(-h, 0.5), shots), arrival(vec2(h, 0.5), shots))),
max(arrival(vec2(0.0, -0.5), shots), arrival(vec2(0.0, 0.5), shots))
);
float T = timing(arrival(center / toCells * ar, shots), last);
float grow = smoothstep(T, T + GROW, progress);
float hd = hexDist(local);
float r = 0.64 * grow;
float s = 1.0 - smoothstep(r - 0.05, r, hd);
float env = min(1.0, 8.0 * progress * (1.0 - progress));
float front = (progress - T) / 0.06;
float ring = env * exp(-front * front);
float lit = 6.75 * grow * (1.0 - grow) * (1.0 - grow);
float edge = smoothstep(0.25, 0.5, hd);
float rim = smoothstep(r - 0.14, r, hd) * (1.0 - smoothstep(r, r + 0.02, hd)) * lit;
vec2 bend = local / toCells * 0.06 * (ring + 0.5 * lit);
vec4 col = mix(getFromColor(mirror(uv - bend)), getToColor(mirror(uv - bend)), s);
float impact = flare(q, HIT0, 0.0) + flare(q, HIT1, timing(shots.y, last))
+ flare(q, HIT2, timing(shots.z, last)) + flare(q, HIT3, timing(shots.w, last));
float g = glow * shieldColor.a * (ring * (0.25 + 0.75 * edge) + 0.3 * lit * edge + 0.7 * rim + env * impact);
vec3 light = shieldColor.rgb * g;
col.rgb = col.rgb * (1.0 + 1.4 * light) + col.a * light * (0.08 + 0.12 * light);
return vec4(min(col.rgb, vec3(col.a)), col.a);
}` },
  { id: "glLedWall", name: "LED duvar", group: "Dijital", by: "gre", code: `const float cells=24.0;
const float glow=0.6;
const float flash=0.7;
const float zoom=0.15;
const bool triads=false;
const vec2 direction=vec2(1.0, 0.0);
const vec4 panel=vec4(0.02, 0.02, 0.025, 1.0);
const float RADIUS = 0.36;
const float EDGE = 0.05;
float hash12(vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * 0.1031);
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
vec2 mirrored(vec2 v) {
vec2 m = mod(v, 2.0);
return mix(m, 2.0 - m, step(1.0, m));
}
float disc(float d, float r) {
return 1.0 - smoothstep(r - EDGE, r + EDGE, d);
}
vec4 transition(vec2 uv) {
float led = smoothstep(0.0, 0.3, progress) * (1.0 - smoothstep(0.7, 1.0, progress));
float z = 1.0 + max(zoom, 0.0) * smoothstep(0.0, 0.45, progress) * (1.0 - smoothstep(0.55, 1.0, progress));
vec2 p = 0.5 + (uv - 0.5) / z;
vec2 aspect = vec2(ratio, 1.0);
vec2 toCells = aspect * max(cells, 1.0) / min(ratio, 1.0);
vec2 q = (p - 0.5) * toCells;
vec2 id = floor(q + 0.5);
vec2 local = q - id;
vec2 side = vec2(local.x < 0.0 ? -1.0 : 1.0, local.y < 0.0 ? -1.0 : 1.0);
vec2 dir = length(direction) > 1e-4 ? normalize(direction) : vec2(1.0, 0.0);
float extent = abs(dir.x) * ratio + abs(dir.y);
vec4 own = vec4(0.0);
float ownSwitch = 0.0;
vec4 halo = vec4(0.0);
float haloWeight = 0.0;
for (int i = 0; i < 4; i++) {
if (i > 0 && glow * led <= 0.0) break;
vec2 o = vec2(mod(float(i), 2.0), floor(float(i) / 2.0)) * side;
vec2 c = id + o;
vec2 cuv = c / toCells + 0.5;
float s = clamp(dot((cuv - 0.5) * z * aspect, dir) / extent + 0.5, 0.0, 1.0);
float when = 0.2 + 0.52 * s + 0.05 * (hash12(c + 71.0) - 0.5);
float sw = smoothstep(when - 0.012, when + 0.012, progress);
float x = (progress - when) / 0.018;
float pop = exp(-x * x) - 0.5 * exp(-(x + 1.6) * (x + 1.6));
vec2 suv = mirrored(cuv);
vec4 col = mix(getFromColor(suv), getToColor(suv), sw);
col.rgb = col.rgb * (1.0 + 1.4 * flash * pop) + 0.2 * flash * max(pop, 0.0);
if (i == 0) {
own = col;
ownSwitch = sw;
}
float d = length(local - o);
float w = 0.9 * glow * exp(-6.0 * max(d - RADIUS, 0.0)) * (1.0 + 0.8 * flash * max(pop, 0.0));
if (o.x != 0.0) w *= smoothstep(0.0, 0.2, abs(local.x));
if (o.y != 0.0) w *= smoothstep(0.0, 0.2, abs(local.y));
halo += w * col;
haloWeight += w;
}
vec4 plain = mix(getFromColor(p), getToColor(p), ownSwitch);
float d = length(local);
float r = mix(0.8, RADIUS, smoothstep(0.0, 0.6, led));
vec4 gap = vec4(panel.rgb, panel.a * own.a);
if (haloWeight > 0.0) {
gap = mix(gap, halo / haloWeight, clamp(haloWeight * led, 0.0, 1.0));
}
vec4 body = own;
if (triads) {
vec3 sub = vec3(
disc(length(local - vec2(0.0, 0.15)), 0.2),
disc(length(local - vec2(-0.13, -0.075)), 0.2),
disc(length(local - vec2(0.13, -0.075)), 0.2));
float m = max(sub.r, max(sub.g, sub.b));
body = vec4(gap.rgb * (1.0 - m) + own.rgb * 1.5 * sub, mix(gap.a, own.a, m));
r = max(r, 0.45);
} else {
float k = clamp(d / RADIUS, 0.0, 1.0);
body.rgb *= 0.8 + 0.45 * (1.0 - k * k);
}
float lit = smoothstep(0.0, 0.8, led);
body = mix(plain, body, lit * mix(1.0, lit, smoothstep(0.0, 0.7, d)));
vec4 color = mix(gap, body, disc(d, r));
return clamp(color, 0.0, 1.0);
}` },
  { id: "glNeonTrails", name: "Neon izler", group: "Dijital", by: "gre", code: `const int racers=7;
const float glow=0.9;
const vec4 teamA=vec4(0.2, 0.9, 1.0, 1.0);
const vec4 teamB=vec4(1.0, 0.5, 0.1, 1.0);
vec2 route(float k) {
return fract(k * (k * vec2(0.053, 0.158) + vec2(0.582, 0.486)) + vec2(0.95, 0.6));
}
vec4 transition(vec2 uv) {
float len = max(ratio, 1.0 / ratio);
vec2 p = ratio >= 1.0 ? vec2(uv.x * len, uv.y) : vec2(uv.y * len, uv.x);
float n = float(racers);
float fade = 1.0 - smoothstep(0.86, 0.99, progress);
float rounding = 0.001 + 0.07 * smoothstep(0.5, 0.85, progress);
float inside = -1.0;
float best = -1.0;
vec4 nearest = teamA;
float light = 0.0;
vec4 tint = vec4(0.0);
for (int i = 0; i < 8; i++) {
if (i >= racers) break;
float f = float(i);
float dir = mod(f, 2.0) * 2.0 - 1.0;
vec2 pos = vec2(dir > 0.0 ? 0.0 : len, (f + 0.5) / n);
vec2 h = route(f * 3.0);
float run = progress * (len + 1.0) * (1.05 + 0.4 * h.x) - 0.3 * h.y;
if (run <= 0.0 || abs(p.y - pos.y) > 4.0 / n + 0.25) continue;
float birth = min(run * 12.0, 1.0);
vec4 team = dir > 0.0 ? teamA : teamB;
float wall = 9.0;
float wallAge = 0.0;
float head = 9.0;
float grown = -1.0;
for (int j = 0; j < 3; j++) {
h = route(f * 3.0 + 1.0 + float(j));
float lanes = floor(h.y * 4.0) - 2.0;
lanes = (lanes < 0.0 ? lanes : lanes + 1.0) / n;
lanes = abs(pos.y + lanes - 0.5) > 0.5 ? -lanes : lanes;
float l = j == 2 ? len : len * (0.2 + 0.22 * h.x);
vec2 q = p - pos;
float at = q.x * dir;
float s = clamp(at, 0.0, min(l, run));
float d = max(abs(q.y), abs(at - s));
float age = run - s;
grown = max(grown, 0.07 * age * age / (0.6 + age) - d);
wallAge = d < wall ? age : wallAge;
wall = min(wall, d);
if (run < l || j == 2) {
head = length(vec2(at - run, q.y));
break;
}
run -= l;
pos.x += dir * l;
q.x -= dir * l;
float up = sign(lanes);
l = abs(lanes);
at = q.y * up;
s = clamp(at, 0.0, min(l, run));
d = max(abs(q.x), abs(at - s));
age = run - s;
grown = max(grown, 0.07 * age * age / (0.6 + age) - d);
wallAge = d < wall ? age : wallAge;
wall = min(wall, d);
if (run < l) {
head = length(vec2(q.x, at - run));
break;
}
run -= l;
pos.y += lanes;
}
grown -= 0.003;
if (grown > best) {
best = grown;
nearest = team;
}
float blend = max(rounding - abs(inside - grown), 0.0);
inside = max(inside, grown) + blend * blend * 0.25 / rounding;
float beam = 1.0 - smoothstep(0.001, 0.0055, wall) + 0.35 * exp(-wall * 60.0);
beam = min(beam, 1.0) * (0.15 + 0.85 * exp(-wallAge * 1.6));
float spark = exp(-head * 45.0);
float power = max(beam, min(1.7 * spark, 1.0)) * birth * fade * team.a;
light = max(light, power);
tint += vec4(1.2 * team.rgb + 0.9 * spark * spark, 1.0) * power * power;
}
inside += 1.1 / n * pow(smoothstep(0.8, 1.0, progress), 5.0);
float outline = (1.0 - smoothstep(0.001, 0.005, abs(inside))) * 0.8 * nearest.a;
light = max(light, outline);
tint += vec4(1.2 * nearest.rgb, 1.0) * outline * outline;
vec4 c = mix(getFromColor(uv), getToColor(uv), smoothstep(-0.0022, 0.0022, inside));
c.rgb = mix(c.rgb, min(tint.rgb / max(tint.a, 1e-4), 1.0) * c.a, light * glow);
return c;
}` },
  { id: "glInterlaceWipe", name: "Taramalı silme", group: "Dijital", by: "gre", code: `const float rows=120.0;
const int passes=5;
const float glow=0.5;
vec4 transition(vec2 uv) {
float lines = max(floor(rows), 1.0);
float cols = max(floor(lines * ratio + 0.5), 1.0);
float n = max(min(clamp(float(passes), 2.0, 6.0), 1.0 + floor(log2(lines) + 0.01)), 2.0);
float row = min(floor((1.0 - uv.y) * lines), lines - 1.0);
float col = min(floor(uv.x * cols), cols - 1.0);
float p = mix(progress, progress * progress * (3.0 - 2.0 * progress), 0.5);
float T = 1.5 / (n + 0.5);
float bestB = 0.0;
float light = 0.0;
for (int i = 0; i < 6; i++) {
float k = n - 1.0 - float(i);
if (k < 0.0) break;
float b = floor(exp2(float(i)) + 0.5);
float u = clamp((p - (1.0 - T) * k / (n - 1.0)) / T, 0.0, 1.0);
float glowRows = max(1.5 * b, 0.05 * lines);
float blockRows = ceil(lines / b);
float sweep = u * (blockRows + glowRows / b);
float behind = sweep - floor(row / b) - (floor(col / b) + 1.0) / ceil(cols / b);
if (behind >= -1e-4) {
bestB = b;
light = 1.0 - smoothstep(0.0, glowRows, behind * b);
break;
}
}
if (bestB == 0.0) return getFromColor(uv);
vec4 c;
if (bestB <= 1.0) {
c = getToColor(uv);
} else {
float top = floor(row / bestB) * bestB;
float left = floor(col / bestB) * bestB;
c = getToColor(vec2((left + 0.5) / cols, 1.0 - (top + 0.5) / lines));
}
c.rgb += 0.5 * glow * light * (1.0 - c.rgb);
return c;
}` },
  { id: "glPaperTear", name: "Kâğıt yırtma", group: "Kâğıt ve çizim", by: "gre", code: `const float roughness=0.12;
const float tilt=0.1;
const float rim=0.012;
const vec4 paper=vec4(1.0, 0.98, 0.94, 1.0);
const vec4 shadow=vec4(0.0, 0.0, 0.0, 0.35);
float tri (float x) {
return abs(fract(x) - 0.5) - 0.25;
}
float meander (float y) {
return 0.5 * ratio + roughness * (0.5 * sin(y * 4.7 + 1.3) + 0.25 * sin(y * 11.3 + 4.1));
}
float tear (float y) {
return meander(y) + roughness * (0.1 * sin(y * 29.0 + 0.7) + 0.35 * tri(y * 19.0 + sin(y * 7.0)) + 0.12 * tri(y * 47.0 + 0.6 * sin(y * 13.0)));
}
float fibers (float y, float seed) {
return rim * (0.7 + 0.3 * sin(y * 37.0 + seed) + 0.4 * tri(y * 83.0 + seed));
}
vec2 unfold (vec2 q, float away, float lean) {
return vec2(q.x + away + lean * q.y, q.y);
}
vec4 torn (vec4 bg, vec4 col, float e, float limit, float aa) {
vec4 c = vec4(mix(col.rgb, paper.rgb, clamp(0.5 + e / aa, 0.0, 1.0) * paper.a), col.a);
return mix(bg, c, clamp(0.5 - (e - limit) / aa, 0.0, 1.0));
}
vec4 transition (vec2 uv) {
float p = progress;
float away = p * p * (0.5 * ratio + 0.1 + roughness + 2.0 * rim);
float lean = tilt * p * (2.0 - p);
float fiber = smoothstep(0.0, 0.15, p);
float aa = 0.002 * fiber + 1e-6;
vec2 q = vec2(uv.x * ratio, uv.y);
vec2 l = unfold(q, away, lean);
vec2 r = unfold(vec2(ratio - q.x, q.y), away, lean);
float el = l.x - tear(l.y);
float er = r.x - (ratio - tear(r.y));
vec2 sq = q - vec2(0.01, 0.0);
float dl = unfold(sq, away, lean).x - meander(sq.y);
float dr = unfold(vec2(ratio - sq.x, sq.y), away, lean).x - (ratio - meander(sq.y));
vec4 to = getToColor(uv);
float sh = shadow.a * (1.0 - smoothstep(-0.02, 0.08, min(dl, dr)));
vec4 c = vec4(mix(to.rgb, shadow.rgb, sh), to.a);
if (r.x >= 0.0) {
c = torn(c, getFromColor(vec2(1.0 - r.x / ratio, r.y)), er, fibers(r.y, 2.0) * 1.5 * fiber, aa);
}
if (l.x >= 0.0) {
c = torn(c, getFromColor(vec2(l.x / ratio, l.y)), el, fibers(l.y, 0.0) * fiber, aa);
}
return c;
}` },
  { id: "glBrushWipe", name: "Fırça darbesi", group: "Kâğıt ve çizim", by: "gre", code: `const float strokes=4.0;
const float angle=-7.0;
const float roughness=0.6;
const float waviness=0.5;
const float PI = 3.141592653589793;
float hash (vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * 0.1031);
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
float vnoise (vec2 p) {
vec2 i = floor(p);
vec2 f = fract(p);
f = f * f * (3.0 - 2.0 * f);
return mix(
mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
f.y
);
}
float bristles (float t, float u, float seed) {
return 0.6 * vnoise(vec2(t * 26.0 + seed, u * 1.3 + seed)) + 0.4 * vnoise(vec2(t * 8.0 - seed, u * 0.7));
}
vec2 stroke (float k, float t, float u, float U, float n, float h) {
float dir = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
float x = u * dir;
float dur = min(1.0, 1.8 / (n + 0.8));
float start = n > 1.0 ? k * (1.0 - dur) / (n - 1.0) : 0.0;
float s = clamp((progress - start) / dur, 0.0, 1.0);
s = mix(s, s * s * (3.0 - 2.0 * s), 0.7);
float r = roughness;
float lag = (0.15 + 0.6 * r) * h;
float dry = (0.1 + 0.9 * r) * h;
float head = mix(-U, U + lag + 0.3 * h + 1.15 * dry + 0.01, s);
float b = bristles(t, k * 3.7, k * 17.0);
float front = head - lag * (1.0 - b) - 0.3 * h * t * t;
float streak = bristles(t * 1.7, x * 2.0 / h, k * 5.0 + 9.0);
float along = clamp(((front - x) / (dry + 0.001) - 0.1 - 0.8 * streak) * 6.0, 0.0, 1.0);
float fringe = 0.1 + 0.7 * r;
float e = (abs(t) - 1.0) / fringe;
float reach = 0.5 + 0.5 * vnoise(vec2(x * 2.5 / h, k * 7.0 + (t > 0.0 ? 3.0 : 0.0)));
float hair = clamp(bristles(t * 1.4, x * 3.0 / h, k * 11.0 + 3.0) * 2.0 - 0.5, 0.0, 1.0);
float side = clamp((reach * hair - e) * 12.0 + 1.0, 0.0, 1.0);
float cover = along * side;
float wet = (1.0 - clamp((progress - start - dur) / 0.25, 0.0, 1.0)) * min(1.0, (1.0 - progress) * 6.0);
return vec2(cover, cover * wet * (bristles(t * 2.0, x * 2.0 / h, k) - 0.5));
}
vec4 transition (vec2 uv) {
float a = angle * PI / 180.0;
float c = cos(a);
float sn = sin(a);
vec2 q = (uv - 0.5) * vec2(ratio, 1.0);
float u = c * q.x + sn * q.y;
float v = -sn * q.x + c * q.y;
float U = 0.5 * (abs(c) * ratio + abs(sn));
float V = 0.5 * (abs(sn) * ratio + abs(c));
float n = max(1.0, floor(strokes + 0.5));
float h = 2.0 * V / n;
float A = 0.12 * waviness * h;
float w = v + A * sin(u * 5.0 / U + v * 2.0 / h + 1.3) + 0.5 * A * sin(u * 11.0 / U - v * 3.0 / h);
float y = (V + 1.5 * A - w) / (2.0 * V + 3.0 * A) * n;
float hh = (2.0 * V + 3.0 * A) / n;
float k = clamp(floor(y), 0.0, n - 1.0);
float cover = 0.0;
float shade = 0.0;
for (int i = -1; i <= 1; i++) {
float j = k + float(i);
if (j >= 0.0 && j <= n - 1.0) {
vec2 s = stroke(j, (y - j - 0.5) * 2.0, u, U, n, hh);
cover = max(cover, s.x);
shade = mix(shade, s.y, s.x);
}
}
vec4 from = getFromColor(uv);
vec4 to = getToColor(uv);
to.rgb = min(to.rgb * (1.0 + 0.2 * shade), 1.0);
return mix(from, to, cover);
}` },
  { id: "glInkBleed", name: "Mürekkep", group: "Kâğıt ve çizim", by: "gre", code: `const float drops=4.0;
const float tendrils=0.7;
const float rim=0.5;
const float seed=3.0;
float hash (vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * 0.1031);
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
float vnoise (vec2 p) {
vec2 i = floor(p);
vec2 f = fract(p);
f = f * f * (3.0 - 2.0 * f);
return mix(
mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
f.y
);
}
float fbm (vec2 p) {
float v = 0.0;
float a = 0.5;
for (int i = 0; i < 4; i++) {
v += a * vnoise(p);
p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
a *= 0.5;
}
return v / 0.9375;
}
vec2 fold (vec2 p) {
return 1.0 - abs(1.0 - mod(p, 2.0));
}
vec4 transition (vec2 uv) {
float p = progress;
vec2 q = vec2(uv.x * ratio, uv.y);
vec2 o = vec2(seed * 3.1, seed * 1.7);
vec2 sq = q * 2.2 + o;
vec2 w1 = vec2(fbm(sq + vec2(0.0, 0.6 * p)), fbm(sq + vec2(5.2, 1.3) - vec2(0.5 * p, 0.0)));
vec2 w2 = vec2(fbm(sq + 3.0 * w1 + vec2(1.7, 9.2)), fbm(sq + 3.0 * w1 + vec2(8.3, 2.8)));
float swirl = fbm(sq * 0.8 + 2.5 * w2) - 0.5;
vec2 flow = w2 - 0.5;
float amp = 0.05 + 0.35 * tendrils;
float n = clamp(floor(drops + 0.5), 1.0, 8.0);
float rimW = 0.1;
float feather = 0.05;
float margin = 1.2 * amp + rimW + 0.08;
float f = -1e3;
float fs = -1e3;
for (int i = 0; i < 8; i++) {
float fi = float(i);
if (fi < n) {
vec2 hs = vec2(fi * 7.13 + seed, fi * 3.71 - seed);
vec2 c = vec2(mix(0.15, 0.85, hash(hs)) * ratio, mix(0.15, 0.85, hash(hs + 19.7)));
float start = 0.2 * fi / n;
float s = clamp((p - start) / (1.0 - start), 0.0, 1.0);
vec2 m = max(c, vec2(ratio, 1.0) - c);
float far = length(m) + margin;
float s3 = s * s * s;
float r = (far + 0.02) * s * (0.35 + 0.65 * s3 * s3) - 0.02;
float reach = amp * min(1.0, max(r, 0.0) * 5.0);
float g = r - length(q - c + 1.3 * reach * flow) + reach * 0.9 * swirl;
f = max(f, g);
fs = max(fs, g - 0.15 * (1.0 - min(1.0, s * 12.0)));
}
}
float aa = 0.003;
float inside = smoothstep(-aa, aa, f);
float wisp = 1.0 - smoothstep(0.0, 0.08, abs(fbm(sq * 2.0 + 5.0 * w2) - 0.5));
float soft = smoothstep(-feather, 0.0, fs) * (0.35 + 0.4 * wisp);
float haze = 0.35 * wisp * (1.0 - smoothstep(0.0, 0.1, -fs));
float cover = max(inside, max(soft, haze));
float edge = 1.0 - smoothstep(0.0, rimW, f);
vec4 to = getToColor(fold(uv - 0.015 * edge * flow / vec2(ratio, 1.0)));
to.rgb = mix(to.rgb, to.rgb * to.rgb * 0.7, rim * edge);
return mix(getFromColor(uv), to, cover);
}` },
  { id: "glSketchDissolve", name: "Karakalem", group: "Kâğıt ve çizim", by: "gre", code: `const float lineWidth=1.5;
const float edges=1.0;
const float hatching=0.6;
const vec4 paper=vec4(0.96, 0.94, 0.89, 1.0);
const vec4 ink=vec4(0.16, 0.16, 0.2, 1.0);
float sdHash (vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * 0.1031);
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
float sdNoise (vec2 p) {
vec2 i = floor(p);
vec2 f = fract(p);
f = f * f * (3.0 - 2.0 * f);
return mix(
mix(sdHash(i), sdHash(i + vec2(1.0, 0.0)), f.x),
mix(sdHash(i + vec2(0.0, 1.0)), sdHash(i + vec2(1.0, 1.0)), f.x),
f.y
);
}
vec2 sdTone (vec2 uv) {
vec4 c = getToColor(uv);
return vec2(dot(c.rgb, vec3(0.299, 0.587, 0.114)), c.a);
}
float sdHatch (vec2 q, vec2 d, float dark) {
float s = dot(q, d) * 60.0 + 0.5 * sdNoise(q * 9.0 + d * 13.0);
float row = floor(s);
float along = dot(q, vec2(-d.y, d.x)) * 8.0 + sdHash(vec2(row, d.y * 7.0)) * 5.0;
float cell = floor(along);
float k = sdHash(vec2(row, cell) + d * 31.0);
float gap = smoothstep(0.0, 0.12, fract(along)) * (1.0 - smoothstep(0.75 - 0.2 * k, 1.0, fract(along)));
float w = 0.5 * clamp(dark, 0.0, 1.0) * (0.7 + 0.3 * k);
return (1.0 - smoothstep(w - 0.24, w, abs(fract(s) - 0.5))) * gap * (0.6 + 0.4 * k);
}
vec4 transition (vec2 uv) {
vec2 q = vec2(uv.x * ratio, uv.y);
vec2 wob = (vec2(sdNoise(q * 6.0), sdNoise(q * 6.0 + 17.0)) - 0.5) * 0.004;
vec2 su = uv + wob * (1.0 - progress);
vec2 dx = vec2(0.001 * lineWidth / ratio, 0.0);
vec2 dy = vec2(0.0, 0.001 * lineWidth);
vec2 tl = sdTone(su - dx + dy), tm = sdTone(su + dy), tr = sdTone(su + dx + dy);
vec2 ml = sdTone(su - dx), mr = sdTone(su + dx);
vec2 bl = sdTone(su - dx - dy), bm = sdTone(su - dy), br = sdTone(su + dx - dy);
vec2 gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
vec2 gy = (tl + 2.0 * tm + tr) - (bl + 2.0 * bm + br);
float g = max(length(vec2(gx.x, gy.x)), length(vec2(gx.y, gy.y))) * max(edges, 0.0);
float outline = smoothstep(0.12, 0.5, g);
vec4 toC = getToColor(uv);
float l = clamp((tm.x + bm.x + ml.x + mr.x) * 0.25, 0.0, 1.0);
float grain = 0.65 + 0.35 * sdNoise(q * vec2(180.0, 60.0));
float order = sdNoise(q * 3.0 + 4.0);
float fine = sdNoise(q * 24.0);
float drawOutline = smoothstep(0.0, 0.1, progress - (0.22 * order + 0.05 * fine));
float drawHatch = smoothstep(0.0, 0.12, progress - (0.2 + 0.2 * order + 0.05 * fine));
float fill = smoothstep(0.0, 0.22, progress - (0.4 + 0.25 * l + 0.1 * order));
float dark = 1.0 - l;
float h1 = sdHatch(q, vec2(0.7071, 0.7071), smoothstep(0.35, 0.9, dark));
float h2 = sdHatch(q, vec2(0.7071, -0.7071), smoothstep(0.65, 1.0, dark));
float hatch = hatching * 0.8 * max(h1, 0.8 * h2) * toC.a;
hatch *= drawHatch * (1.0 - 0.6 * fill);
float pencil = max(outline * drawOutline, hatch) * grain;
pencil *= 1.0 - smoothstep(0.7, 1.0, progress);
vec4 base = mix(getFromColor(uv), paper, smoothstep(0.02, 0.38, progress));
float sat = smoothstep(0.55, 1.0, progress);
vec4 tone = vec4(paper.rgb * mix(0.3, 1.0, l), paper.a * toC.a);
vec4 col = mix(tone, toC, sat);
base = mix(base, col, fill);
return mix(base, ink, pencil);
}` },
  { id: "glAccordion", name: "Akordeon", group: "Kâğıt ve çizim", by: "gre", code: `const int pleats=4;
const vec2 direction=vec2(-1.0, 0.0);
const float shading=0.7;
const float perspective=1.5;
const vec4 backColor=vec4(0.0, 0.0, 0.0, 1.0);
const float LIGHT_SIDE = 0.55;
const float LIGHT_FRONT = 0.835;
const float EDGE = 0.0015;
float panelLight(float c, float s, float facing) {
float lambert = (c * LIGHT_FRONT + facing * s * LIGHT_SIDE) / LIGHT_FRONT;
return mix(1.0, clamp(lambert, 0.08, 1.25), shading);
}
vec4 pleated(float f, float c, float len, float b, float bLen, bool incoming, bool flipA, bool vertical) {
float m = 2.0 * float(pleats > 1 ? pleats : 1);
float s = sqrt(max(1.0 - c * c, 0.0));
float u = f * m;
float panel = min(floor(u), m - 1.0);
float fu = u - panel;
float tri = 1.0 - abs(mod(u, 2.0) - 1.0);
float panelLen = len / m;
float z = panelLen * s * (1.0 - tri);
float scale = 1.0 / (1.0 + perspective * z);
float bb = (b - 0.5 * bLen) / scale / bLen + 0.5;
float edge = EDGE * min(1.0, 20.0 * s * c) + 1e-6;
float cover = clamp(min(bb, 1.0 - bb) * bLen * scale / edge, 0.0, 1.0);
float a = flipA ? 1.0 - f : f;
vec2 st = clamp(vertical ? vec2(bb, a) : vec2(a, bb), 0.0, 1.0);
vec4 img = incoming ? getToColor(st) : getFromColor(st);
float facing = mod(panel, 2.0) < 0.5 ? 1.0 : -1.0;
float toEdge = min(fu, 1.0 - fu) * panelLen * c;
float k = 0.5 + 0.5 * clamp(toEdge / EDGE, 0.0, 1.0);
float light = mix(panelLight(c, s, -facing), panelLight(c, s, facing), k);
float valley = 1.0 - tri;
light *= 1.0 - 0.4 * shading * s * valley * valley;
return mix(backColor, vec4(img.rgb * light, img.a), cover);
}
vec4 transition(vec2 uv) {
bool vertical = abs(direction.y) > abs(direction.x);
bool positive = vertical ? direction.y > 0.0 : direction.x > 0.0;
float a = vertical ? uv.y : uv.x;
if (positive) a = 1.0 - a;
float b = vertical ? uv.x : uv.y;
float len = vertical ? 1.0 : ratio;
float bLen = vertical ? ratio : 1.0;
float p = progress;
float e = p * p * (3.0 - 2.0 * p);
e = mix(p, e, 0.8);
float cFrom = 1.0 - e;
float cTo = e;
if (a < cFrom || cTo <= 0.0) {
return pleated(a / cFrom, cFrom, len, b * bLen, bLen, false, positive, vertical);
}
return pleated(1.0 - (1.0 - a) / cTo, cTo, len, b * bLen, bLen, true, positive, vertical);
}` },
  { id: "glCurtains", name: "Perde", group: "Kâğıt ve çizim", by: "gre", code: `const float folds=7.0;
const float shading=0.7;
const float bunch=0.12;
const float sway=0.4;
const float PI = 3.141592653589793;
vec4 transition (vec2 uv) {
float lag = sway * (1.0 - uv.y);
float p = progress * (1.0 - lag * (1.0 - progress));
float open = mix(p, p * p * (3.0 - 2.0 * p), 0.75);
float edge = -bunch * open * open;
float w = mix(0.5, bunch, open);
float x = min(uv.x, 1.0 - uv.x) - edge;
if (x >= w) {
vec4 to = getToColor(uv);
float shadow = 0.4 * exp((w - x) * 25.0) * clamp((edge + w) * 20.0, 0.0, 1.0);
return vec4(to.rgb * (1.0 - shadow * open), to.a);
}
float t = x / w;
float n = max(1.0, floor(folds * min(ratio, 1.0) + 0.5));
float a = 2.0 * PI * n * t;
float f = 1.0 - (1.0 - open) * (1.0 - open) * (1.0 - open);
float gather = 0.92 * f;
float s = 0.5 * (t + gather * sin(a) / (2.0 * PI * n));
vec4 c = getFromColor(vec2(uv.x < 0.5 ? s : 1.0 - s, uv.y));
float slope = 3.0 * gather * cos(a) * (uv.x < 0.5 ? 1.0 : -1.0);
float diffuse = (1.0 + 0.5 * slope) / sqrt(1.25 * (1.0 + slope * slope));
float crease = 0.5 + 0.5 * sin(a);
float light = mix(1.0, diffuse * (1.0 - 0.6 * crease * crease), shading * f);
return vec4(c.rgb * light, c.a);
}` },
  { id: "glHandPlane", name: "Rende", group: "Kâğıt ve çizim", by: "gre", code: `const float lanes=4.0;
const float seed=3.0;
const float PI = 3.14159265;
const float AA = 1.5 / 400.0;
float stride(float n) {
return mod(n, 3.0) == 0.0 ? 5.0 : 3.0;
}
float progressOf(float lane, float n) {
float start = mod(lane * stride(n) + seed, n) / max(n - 1.0, 1.0) * 0.42;
float f = clamp((progress - start) / 0.58, 0.0, 1.0);
return mix(f, f * f * (3.0 - 2.0 * f), 0.5);
}
float bandOf(float lane, vec2 uv, float n) {
float by = (uv.y * n - lane - 0.5) / 1.2 + 0.5;
float m = 0.03 * sin(uv.x * ratio * 23.0 + lane * 5.0);
return smoothstep(m - 0.03, m, by) * smoothstep(m - 0.03, m, 1.0 - by);
}
vec4 transition(vec2 uv) {
float n = floor(lanes + 0.5);
float own = min(floor(uv.y * n), n - 1.0);
float nb = own + (fract(uv.y * n) < 0.5 ? -1.0 : 1.0);
float lo = min(own, nb), hi = max(own, nb);
if (mod(lo * stride(n) + seed, n) > mod(hi * stride(n) + seed, n)) { float s = lo; lo = hi; hi = s; }
float px = uv.x * ratio;
float rmax = 0.6 / n;
float cut = 0.0;
vec4 col = vec4(0.0);
float cv = 0.0;
float shadow = 0.0;
for (int k = 0; k < 2; k++) {
float lane = k == 0 ? lo : hi;
if (lane < 0.0 || lane > n - 1.0) continue;
float e = progressOf(lane, n);
float X = mix(-0.9 * rmax, ratio + 2.0 * rmax + 0.01, e);
float r = rmax * (0.4 + 0.6 * sqrt(clamp(X / ratio, 0.0, 1.0)));
float band = bandOf(lane, uv, n);
cut = max(cut, band * smoothstep(-AA, AA, X - r - px));
float live = e * (1.0 - e) * 4.0;
float d = px - X;
shadow = max(shadow, band * live * smoothstep(0.08, 0.0, d) * smoothstep(-0.02, 0.0, d) * 0.45);
float u = (px - (X - r)) / r;
float a = asin(clamp(u, -1.0, 1.0));
float sx = abs((X - r - r * (a + PI * 0.5) * 2.2) / ratio);
vec4 c = getFromColor(vec2(1.0 - abs(1.0 - sx), uv.y));
c.rgb *= 0.35 + 0.8 * sqrt(max(1.0 - u * u, 0.0));
c.rgb += 0.25 * pow(max(1.0 - abs(u + 0.4) * 2.5, 0.0), 2.0);
float cov = (1.0 - smoothstep(1.0 - 2.0 * AA / r, 1.0, abs(u))) * band;
col = cv > 0.0 ? mix(col, c, cov) : c;
cv = max(cv, cov);
}
vec4 back = mix(getFromColor(uv), getToColor(uv), cut);
back.rgb *= 1.0 - shadow;
return mix(back, col, cv);
}` },
  { id: "glScratchOff", name: "Kazı kazan", group: "Kâğıt ve çizim", by: "gre", code: `const float brushSize=0.20;
const float roughness=0.55;
const vec4 foilColor=vec4(0.84, 0.86, 0.90, 1.0);
float hash1(vec2 p) {
return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float vnoise(vec2 p) {
vec2 i = floor(p);
vec2 f = fract(p);
vec2 u = f * f * (3.0 - 2.0 * f);
return mix(
mix(hash1(i), hash1(i + vec2(1.0, 0.0)), u.x),
mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), u.x),
u.y
);
}
float sdSegment(vec2 p, vec2 a, vec2 b) {
vec2 pa = p - a;
vec2 ba = b - a;
float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
return length(pa - ba * h);
}
vec4 transition(vec2 uv) {
vec4 fromCol = getFromColor(uv);
vec4 toCol = getToColor(uv);
float ang = -0.52;
float ca = cos(ang);
float sa = sin(ang);
vec2 c = uv - 0.5;
vec2 q = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca);
float totalT = progress * 8.0;
float minDist = 10.0;
for (int i = 0; i < 8; i++) {
float fi = float(i);
float segT = clamp(totalT - fi, 0.0, 1.0);
if (segT > 0.0001) {
float y0 = mix(0.82, -0.82, fi / 7.0);
float y1 = mix(0.82, -0.82, min(fi + 1.0, 7.0) / 7.0);
float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
vec2 a = vec2(-0.92 * dir, y0);
vec2 b = vec2(0.92 * dir, mix(y0, y1, 0.55));
minDist = min(minDist, sdSegment(q, a, mix(a, b, segT)));
}
}
float n1 = vnoise(q * 18.0 + vec2(3.1, 7.4));
float n2 = vnoise(q * 48.0 + vec2(11.3, 2.7));
float ragged = ((n1 - 0.5) * 0.055 + (n2 - 0.5) * 0.024) * roughness;
float endBoost = 0.65 * smoothstep(0.82, 0.99, progress);
float effectiveR = brushSize * smoothstep(0.0, 0.025, progress) + endBoost;
float edgeVal = minDist - effectiveR + ragged;
float revealed = smoothstep(0.012, -0.012, edgeVal);
revealed = mix(revealed, 1.0, smoothstep(0.95, 1.0, progress));
float rimFade = 1.0 - smoothstep(0.90, 1.0, progress);
float foilRim = smoothstep(0.036, 0.0, abs(edgeVal - 0.010)) * smoothstep(0.0, 0.02, progress) * rimFade;
float crumbNoise = hash1(floor(uv * vec2(120.0 * ratio, 120.0)));
float crumbZone = smoothstep(0.0, -0.06, edgeVal) * smoothstep(-0.14, -0.02, edgeVal);
float crumbs = step(0.91, crumbNoise) * crumbZone * (1.0 - smoothstep(0.88, 1.0, progress));
float brushGrain = 0.80 + 0.25 * sin(q.x * 260.0 + n1 * 8.0) + 0.15 * n2;
vec3 silverRgb = foilColor.rgb * brushGrain + vec3(0.18) * (n2 * n2 * n2);
float lipShadow = smoothstep(-0.035, 0.0, edgeVal) * smoothstep(0.012, -0.005, edgeVal) * rimFade;
vec4 shadedTo = vec4(toCol.rgb * (1.0 - 0.30 * lipShadow), toCol.a);
vec4 col = mix(fromCol, shadedTo, revealed);
float foilMask = clamp(max(foilRim * 0.92, crumbs * 0.85), 0.0, 1.0);
float refAlpha = max(fromCol.a, toCol.a);
col.rgb = mix(col.rgb, silverRgb, foilMask * foilColor.a * refAlpha);
col.a = max(col.a, foilMask * foilColor.a * refAlpha);
return col;
}` },
  { id: "glStopMotion", name: "Stop motion", group: "Kâğıt ve çizim", by: "gre", code: `const int steps=12;
const float jitter=0.5;
const float shadow=0.5;
const vec4 backColor=vec4(0.80, 0.71, 0.56, 1.0);
const vec4 rimColor=vec4(0.97, 0.96, 0.93, 1.0);
const float SHRINK = 0.2;
const float RIM = 0.012;
const float RADIUS = 0.006;
const float AA = 0.0015;
float hash11(float p) {
p = fract(p * 0.1031);
p *= p + 33.33;
p *= p + p;
return fract(p);
}
float roundedBox(vec2 q, vec2 b, float r) {
vec2 d = abs(q) - b + r;
return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
vec4 premultiply(vec4 c) {
return vec4(c.rgb * c.a, c.a);
}
float offFrame(vec2 h, float a) {
return 0.5 * ratio + abs(cos(a)) * h.x + abs(sin(a)) * h.y + 0.08;
}
vec2 cutoutSize(float s, float l) {
return (0.5 * vec2(ratio, 1.0) + RIM * l) * s;
}
vec4 drawCutout(vec4 col, vec2 q, vec2 c, float a, float s, float l, bool incoming) {
vec2 asp = vec2(ratio, 1.0);
vec2 halfImage = 0.5 * asp;
vec2 halfCut = halfImage + RIM * l;
float rad = RADIUS * l;
float ca = cos(a), sa = sin(a);
mat2 unrotate = mat2(ca, -sa, sa, ca);
vec2 rs = unrotate * (q - c - vec2(0.018, -0.026) * l) / s;
vec2 ss = clamp(rs / asp + 0.5, 0.0, 1.0);
float sAlpha = max(incoming ? getToColor(ss).a : getFromColor(ss).a, rimColor.a);
float ds = roundedBox(rs, halfCut, rad) * s;
float blur = 0.004 + 0.016 * l;
col.rgb *= 1.0 - clamp(shadow, 0.0, 1.0) * 0.75 * l * sAlpha * (1.0 - smoothstep(-blur, blur, ds));
vec2 r = unrotate * (q - c) / s;
float dCut = roundedBox(r, halfCut, rad) * s;
float dImage = roundedBox(r, halfImage, 0.0) * s;
float cutCover = clamp(0.5 - dCut / AA, 0.0, 1.0);
float imageCover = clamp(0.5 - dImage / AA, 0.0, 1.0);
vec2 st = clamp(r / asp + 0.5, 0.0, 1.0);
vec4 img = premultiply(incoming ? getToColor(st) : getFromColor(st));
vec4 cut = mix(premultiply(rimColor), img, imageCover) * cutCover;
return cut + col * (1.0 - cut.a);
}
vec4 transition(vec2 uv) {
float n = float(steps < 2 ? 2 : steps);
float k = floor(progress * n + 0.5);
if (k <= 0.0) return getFromColor(uv);
if (k >= n) return getToColor(uv);
vec2 q = (uv - 0.5) * vec2(ratio, 1.0);
float j = clamp(jitter, 0.0, 1.0);
float l0 = min(k / 2.0, 1.0);
float m0 = clamp((k - 1.0) / (0.45 * n), 0.0, 1.0);
m0 = m0 * m0 * (0.4 + 0.6 * m0);
float s0 = 1.0 - SHRINK * l0;
float a0 = 0.22 * m0 + l0 * j * 0.2 * (hash11(k) - 0.5);
vec2 c0 = vec2(-offFrame(cutoutSize(s0, l0), a0) * m0, 0.05 * m0 * m0)
+ l0 * j * vec2(0.07 * (hash11(k + 100.0) - 0.5), 0.05 * (hash11(k + 200.0) - 0.5));
float l1 = min((n - k) / 2.0, 1.0);
float m1 = clamp((n - 2.0 - k) / (0.45 * n), 0.0, 1.0);
m1 = m1 * m1 * (0.4 + 0.6 * m1);
float s1 = 1.0 - SHRINK * l1;
float a1 = -0.25 * m1 + l1 * j * 0.2 * (hash11(k + 300.0) - 0.5);
vec2 c1 = vec2(offFrame(cutoutSize(s1, l1), a1) * m1, -0.06 * m1 * m1)
+ l1 * j * vec2(0.07 * (hash11(k + 400.0) - 0.5), 0.05 * (hash11(k + 500.0) - 0.5));
vec4 col = premultiply(backColor);
if (m0 < 1.0) col = drawCutout(col, q, c0, a0, s0, l0, false);
if (m1 < 1.0) col = drawCutout(col, q, c1, a1, s1, l1, true);
if (col.a <= 0.0) return vec4(0.0);
col.rgb /= col.a;
col.rgb *= 1.0 - 0.04 * j * hash11(k + 600.0);
return col;
}` },
  { id: "glTilesWave", name: "Karo dalgası", group: "Kâğıt ve çizim", by: "numb3r23", code: `const ivec2 tileCount=ivec2(8, 8);
const bool flipX=true;
const bool flipY=false;
vec4 transition(vec2 uv) {
vec2 tileSize = 1.0 / vec2(tileCount);
vec2 posInTile = fract(uv * vec2(tileCount));
vec2 tileNum = floor(uv * vec2(tileCount));
float countTiles = float(tileCount.x * tileCount.y);
float offset = (tileNum.y + tileNum.x * float(tileCount.y)) / countTiles;
float timeOffset = clamp((progress - offset) * countTiles, 0.0, 0.5);
float sinTime = 1.0 - abs(cos(fract(timeOffset) * 3.1415926));
vec2 texC = posInTile;
if (sinTime <= 0.5) {
if (flipX) {
if (texC.x < sinTime || texC.x > 1.0 - sinTime)
return getFromColor(uv);
texC.x = texC.x < 0.5
? (texC.x - sinTime) * 0.5 / (0.5 - sinTime)
: (texC.x - 0.5) * 0.5 / (0.5 - sinTime) + 0.5;
}
if (flipY) {
if (texC.y < sinTime || texC.y > 1.0 - sinTime)
return getFromColor(uv);
texC.y = texC.y < 0.5
? (texC.y - sinTime) * 0.5 / (0.5 - sinTime)
: (texC.y - 0.5) * 0.5 / (0.5 - sinTime) + 0.5;
}
vec2 globalUV = tileNum * tileSize + texC * tileSize;
return getFromColor(globalUV);
} else {
if (flipX) {
if (texC.x > sinTime || texC.x < 1.0 - sinTime)
return getToColor(uv);
texC.x = texC.x < 0.5
? (texC.x - sinTime) * 0.5 / (0.5 - sinTime)
: (texC.x - 0.5) * 0.5 / (0.5 - sinTime) + 0.5;
texC.x = 1.0 - texC.x;
}
if (flipY) {
if (texC.y > sinTime || texC.y < 1.0 - sinTime)
return getToColor(uv);
texC.y = texC.y < 0.5
? (texC.y - sinTime) * 0.5 / (0.5 - sinTime)
: (texC.y - 0.5) * 0.5 / (0.5 - sinTime) + 0.5;
texC.y = 1.0 - texC.y;
}
vec2 globalUV = tileNum * tileSize + texC * tileSize;
return getToColor(globalUV);
}
}` },
  { id: "glCapsules", name: "Renkli kapsüller", group: "Grafik", by: "gre", code: `const float lanes=7.0;
const float angle=32.0;
const vec4 firstColor=vec4(1.0, 0.36, 0.3, 1.0);
const vec4 secondColor=vec4(1.0, 0.8, 0.25, 1.0);
const float EDGE = 0.0015;
float hash(float n) {
vec3 q = fract(vec3(n + 3.7) * vec3(0.1031, 0.1030, 0.0973));
q += dot(q, q.yzx + 33.33);
return fract((q.x + q.y) * q.z);
}
float eased(float t) {
t = clamp(t, 0.0, 1.0);
return t * t * (3.0 - 2.0 * t);
}
float pill(vec2 p, float reach, float w, float t) {
float head = eased(t * 1.15) * reach;
float tail = eased(t * 1.15 - 0.15) * reach;
float r = mix(-2.0 * EDGE, 0.37 * w, smoothstep(0.0, 0.16, t)) + 0.25 * w * smoothstep(0.5, 0.85, t);
p.x -= clamp(p.x, -tail, head);
return smoothstep(-EDGE, EDGE, r - length(p));
}
vec4 transition(vec2 uv) {
float a = radians(angle);
vec2 axis = vec2(cos(a), sin(a));
vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
vec2 q = vec2(dot(p, axis), dot(p, vec2(-axis.y, axis.x)));
vec2 extent = 0.5 * vec2(ratio * axis.x + abs(axis.y), ratio * abs(axis.y) + axis.x);
float w = 2.0 * extent.y / lanes;
float id = floor(q.y / w + 0.5);
float dir = mod(id, 2.0) < 0.5 ? 1.0 : -1.0;
q.y -= id * w;
q.x = q.x * dir + extent.x * (0.15 + 0.6 * hash(id + 20.0));
float reach = extent.x * 1.8 + w;
float t = (progress - 0.25 * hash(id + 51.0)) / 0.78;
bool swap = mod(floor(id * 0.5), 2.0) < 0.5;
vec4 col = getFromColor(uv);
col = mix(col, swap ? firstColor : secondColor, pill(q, reach, w, t * 1.3));
col = mix(col, swap ? secondColor : firstColor, pill(q, reach, w, t * 1.3 - 0.13));
vec2 slide = axis * dir * (1.0 - eased(t * 1.15)) * 0.3 / vec2(ratio, 1.0);
vec2 s = 1.0 - abs(mod(uv - slide, 2.0) - 1.0);
return mix(col, getToColor(s), pill(q, reach, w, t * 1.75 - 0.55));
}` },
  { id: "glCircleBurst", name: "Renkli daireler", group: "Grafik", by: "gre", code: `const vec2 center=vec2(0.5, 0.5);
const vec4 color1=vec4(0.99, 0.79, 0.29, 1.0);
const vec4 color2=vec4(0.95, 0.38, 0.33, 1.0);
const vec4 color3=vec4(0.13, 0.15, 0.3, 1.0);
const float stagger=0.3;
const float AA = 0.0015;
const float SW = 0.03;
const float SO = 0.32;
float phase(float s, float d) {
return clamp((progress - s) / d, 0.0, 1.0);
}
float radius(float t, float R) {
float u = 1.0 - t;
return mix(-SW - AA, R, mix(t, 1.0 - u * u * u, 0.8));
}
vec2 mirror(vec2 v) {
return 1.0 - abs(1.0 - mod(abs(v), 2.0));
}
vec4 layer(vec4 p, vec4 c, float r, float x) {
float k = smoothstep(r - AA, r + AA, x);
float s = SO * c.a * k * (1.0 - smoothstep(0.0, SW, x - r));
p = p * (1.0 - s) + vec4(0.0, 0.0, 0.0, s);
k = c.a * (1.0 - k);
return p * (1.0 - k) + vec4(c.rgb, 1.0) * k;
}
vec4 transition(vec2 uv) {
vec2 asp = vec2(ratio, 1.0);
float x = length((uv - center) * asp);
float R = length(max(center, 1.0 - center) * asp) + SW + AA;
float k = clamp(stagger, 0.0, 1.0);
float d = 1.0 / (1.0 + 3.0 * k);
float t = phase(0.0, d);
vec4 a = getFromColor(mirror(center + (uv - center) / (1.0 + 0.06 * t * (2.0 - t))));
vec4 p = vec4(a.rgb * a.a, a.a);
p = layer(p, color1, radius(t, R), x);
p = layer(p, color2, radius(phase(k * d, d), R), x);
float r = radius(phase(2.0 * k * d, d), R);
p = layer(p, color3, r, x);
t = phase(3.0 * k * d, d);
float h = radius(t, R);
float u = 1.0 - t;
vec4 b = getToColor(mirror(center + (uv - center) / (1.0 + 0.14 * u * u * (1.0 - 2.4 * t))));
float s = SO * color3.a * clamp((r - h) / SW, 0.0, 1.0) * (1.0 - smoothstep(0.0, SW, h - x));
vec4 q = vec4(b.rgb * b.a * (1.0 - s), b.a * (1.0 - s) + s);
p = mix(p, q, 1.0 - smoothstep(h - AA, h + AA, x));
return p.a > 0.0 ? vec4(p.rgb / p.a, p.a) : vec4(0.0);
}` },
  { id: "glGlassPills", name: "Cam çubuklar", group: "Grafik", by: "gre", code: `const float bars=5.0;
const float strength=0.16;
const float AA = 0.0025;
const float STAGGER = 0.2;
const vec2 LIGHT = vec2(-0.507, 0.862);
vec2 mirrored(vec2 v) {
return 1.0 - abs(1.0 - mod(v, 2.0));
}
float hash(float n) {
n = fract(n * 0.1031);
n *= n + 33.33;
return fract(n * (n + n));
}
vec3 sheet(vec2 q, float n) {
float h = 1.0 / n;
float lane = floor((q.y + 0.5) * n);
float thick = h * mix(0.32, 0.85, progress * progress * progress);
float m = h * (0.1 + 0.35 * progress);
vec3 d = vec3(10.0, 0.0, 0.0);
for (int i = -1; i <= 1; i++) {
float k = lane + float(i);
if (k < 0.0 || k >= n) continue;
float side = mod(k, 2.0) * 2.0 - 1.0;
float t = clamp(progress * (1.0 + STAGGER) - STAGGER * hash(k + 135.0), 0.0, 1.0);
float go = mix(t, t * t * (3.0 - 2.0 * t), 0.2);
float len = 0.5 * ratio * mix(0.35, 1.02, t * t);
float x = side * (0.5 * ratio + len + thick + 2.0 * AA) * (1.0 - go);
vec2 p = q - vec2(x, (k + 0.5) * h - 0.5);
p.x -= clamp(p.x, -len, len);
float r = length(p);
vec3 c = vec3(r - thick, p / max(r, 1e-5));
float u = clamp(0.5 + 0.5 * (d.x - c.x) / m, 0.0, 1.0);
d = mix(d, c, u);
d.x -= m * u * (1.0 - u);
}
return d;
}
vec4 transition(vec2 uv) {
vec2 aspect = vec2(ratio, 1.0);
vec2 q = (uv - 0.5) * aspect;
float n = clamp(floor(bars * (ratio > 1.0 ? 1.0 : 1.6) + 0.5), 3.0, 12.0);
vec3 glass = sheet(q, n);
float d = glass.x;
vec2 normal = glass.yz;
float rim = clamp(1.0 + d * n / 0.32, 0.0, 1.0);
float curve = rim * rim * rim;
vec4 a = getFromColor(uv);
float drop = sheet(q + vec2(-0.012, 0.022), n).x;
a.rgb *= 1.0 - 0.4 * (1.0 - smoothstep(-0.02, 0.05, drop)) * smoothstep(0.0, 0.05, progress);
vec2 off = -normal * curve * strength / aspect;
vec4 cr = getToColor(mirrored(uv + off * 0.88));
vec4 cg = getToColor(mirrored(uv + off));
vec4 cb = getToColor(mirrored(uv + off * 1.12));
float alpha = (cr.a + cg.a + cb.a) / 3.0;
vec4 b = vec4(vec3(cr.r * cr.a, cg.g * cg.a, cb.b * cb.a) / max(alpha, 1e-5), alpha);
float lit = dot(normal, LIGHT);
float line = smoothstep(-0.011, -0.004, d);
b.rgb += b.a * (line * (0.15 + 0.65 * lit * lit) + curve * 0.22 * max(lit, 0.0));
b.rgb = min(b.rgb * (1.0 - 0.25 * curve * max(-lit, 0.0)), 1.0);
return mix(b, a, smoothstep(-AA, AA, d));
}` },
  { id: "glLiquidFill", name: "Su dolumu", group: "Grafik", by: "gre", code: `const vec2 direction=vec2(0.0, 1.0);
const float amplitude=0.06;
const float waves=1.5;
const vec4 highlight=vec4(1.0, 1.0, 1.0, 0.8);
const float refraction=0.03;
const float bubbles=0.5;
const float PI = 3.141592653589793;
const float AA = 0.0015;
const float LINE = 0.006;
const float CELL = 0.08;
float hash (vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * 0.1031);
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
float surface (float x, float t) {
float k = PI * max(waves, 0.01);
return 0.6 * sin(k * x + 0.5 * PI) * cos(2.0 * PI * 1.3 * t)
+ 0.4 * sin(1.7 * k * x - 9.0 * t + 1.3);
}
vec4 transition (vec2 uv) {
vec4 a = getFromColor(uv);
vec2 dir = length(direction) > 0.0 ? normalize(direction) : vec2(0.0, 1.0);
vec2 across = vec2(-dir.y, dir.x);
vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
float e = 0.5 * (abs(dir.x) * ratio + abs(dir.y));
float w = 0.5 * (abs(dir.y) * ratio + abs(dir.x));
float d = dot(p, dir);
float x = dot(p, across);
float t = progress;
float stir = sin(PI * t);
float amp = max(amplitude, 0.0) * (0.35 + 0.65 * stir);
float margin = max(amplitude, 0.0) + 2.0 * LINE + AA;
float mean = mix(-e - margin, e + margin, mix(t, t * t * (3.0 - 2.0 * t), 0.5));
float level = mean + amp * surface(x / w, t);
float depth = level - d;
float m = smoothstep(-AA, AA, depth);
float bend = refraction * stir * exp(-max(depth, 0.0) / 0.06);
vec2 offset = bend * (dir * sin(18.0 * x - 7.0 * t) + across * cos(13.0 * x + 5.0 * t));
vec4 b = getToColor(clamp(uv + offset / vec2(ratio, 1.0), 0.0, 1.0));
float glow = 0.0;
float rise = mean + 0.5 * t;
vec2 bq = vec2(x, d - rise) / CELL;
vec2 cell = floor(bq);
float hs = hash(cell + 7.1);
float r = (0.12 + 0.18 * hash(cell + 3.7)) * stir;
float px = AA / CELL;
if (hs < bubbles * 0.6 && r > px) {
vec2 c = cell + 0.5 + (0.42 - r - px) * (vec2(hash(cell + 1.3), hash(cell + 9.4)) * 2.0 - 1.0);
c.x += 0.08 * sin(6.0 * t + 6.28 * hs);
float dist = length(bq - c);
float rim = smoothstep(0.7 * r - px, 0.7 * r + px, dist) * (1.0 - smoothstep(r - px, r + px, dist));
float glint = 1.0 - smoothstep(0.25 * r - px, 0.25 * r + px, length(bq - c - 0.45 * r * vec2(-0.7, 0.7)));
glow = max(rim * 0.6, glint) * smoothstep(0.0, 0.05, depth) * stir;
}
float line = 1.0 - smoothstep(LINE - AA, LINE + AA, abs(depth - LINE));
line += 0.35 * stir * exp(-max(depth, 0.0) / 0.03) * m;
float light = highlight.a * clamp(max(line, glow), 0.0, 1.0) * (0.4 + 0.6 * stir);
b.rgb = mix(b.rgb, highlight.rgb, light);
vec4 c = mix(vec4(a.rgb * a.a, a.a), vec4(b.rgb * b.a, b.a), m);
return c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0);
}` },
  { id: "glGooeyWipe", name: "Damlalar", group: "Grafik", by: "gre", code: `const float blobs=5.0;
const float smoothness=0.5;
const vec4 highlight=vec4(1.0, 1.0, 1.0, 0.7);
const vec4 shadow=vec4(0.0, 0.0, 0.0, 0.3);
float hash (vec2 p) {
vec3 p3 = fract(vec3(p.xyx) * 0.1031);
p3 += dot(p3, p3.yzx + 33.33);
return fract((p3.x + p3.y) * p3.z);
}
vec2 fold (vec2 p) {
return 1.0 - abs(1.0 - mod(p, 2.0));
}
vec3 blob (vec2 cell, float rStart, float rEnd) {
vec2 c = cell + 0.5 + 0.7 * (vec2(hash(cell + 0.5), hash(cell + 41.3)) - 0.5);
float t0 = 0.02 + 0.43 * hash(cell + 17.9);
float s = clamp((progress - t0) / (1.0 - t0), 0.0, 1.0);
float pop = clamp((progress - t0) / 0.12, 0.0, 1.0);
pop = 1.0 - (1.0 - pop) * (1.0 - pop) * (1.0 - pop);
float r = mix(rStart, 0.18, pop) + (rEnd - 0.18) * s * sqrt(s);
r += 0.05 * sin(pop * 9.0) * (1.0 - s) * pop;
return vec3(r, c);
}
vec4 transition (vec2 uv) {
float n = max(1.0, floor(blobs + 0.5));
float cellSize = max(ratio, 1.0) / n;
vec2 q = vec2(uv.x * ratio, uv.y) / cellSize;
vec2 base = floor(q);
float k = 0.02 + 0.25 * smoothness;
float w = 0.16;
float rStart = -(0.03 + 4.0 * k);
float rEnd = 0.85 * sqrt(2.0) + w + 0.05;
float m = 1e3;
float sum = 0.0;
vec2 grad = vec2(0.0);
float rNear = 0.0;
for (int j = -3; j <= 3; j++) {
for (int i = -3; i <= 3; i++) {
vec3 b = blob(base + vec2(float(i), float(j)), rStart, rEnd);
vec2 dq = q - b.yz;
float l = length(dq);
float dist = l - b.x;
vec2 g = dq / max(l, 1e-4);
if (dist < m) {
float scale = exp((dist - m) / k);
sum = sum * scale + 1.0;
grad = grad * scale + g;
m = dist;
rNear = b.x;
} else {
float wt = exp((m - dist) / k);
sum += wt;
grad += wt * g;
}
}
}
float d = m - k * log(sum);
grad /= sum;
float aa = 0.012 * n / 5.0;
float inside = 1.0 - smoothstep(-aa, aa, d);
float h = clamp(-d / w, 0.0, 1.0);
float settle = 1.0 - smoothstep(0.45, 0.85, progress);
float tilt = (1.0 - h) * (1.0 - h) * settle;
vec3 nrm = normalize(vec3(grad * tilt * 3.0, 1.0));
vec3 halfway = normalize(vec3(-0.35, 0.45, 1.0) + vec3(0.0, 0.0, 1.0));
float spec = pow(max(dot(nrm, halfway), 0.0), 200.0) * settle;
float shade = 1.0 - tilt * (0.25 + 0.3 * clamp(dot(grad, vec2(0.6, -0.8)) + 0.3, 0.0, 1.0));
vec4 to = getToColor(fold(uv - grad * tilt * 0.01 * cellSize / vec2(ratio, 1.0)));
float t2 = tilt * tilt;
float gloss = 0.3 * t2 * t2;
to.rgb = mix(to.rgb * shade, highlight.rgb, clamp(spec + gloss, 0.0, 1.0) * highlight.a);
vec4 from = getFromColor(uv);
float sh = shadow.a * (1.0 - smoothstep(0.0, 0.15, d + 0.03)) * smoothstep(0.0, 0.3, rNear);
from.rgb = mix(from.rgb, shadow.rgb, sh);
return mix(from, to, inside);
}` },
  { id: "glKineticStripes", name: "Kinetik şeritler", group: "Grafik", by: "gre", code: `const float stripes=8.0;
const float angle=0.65;
const float twist=0.6;
const float PI = 3.14159265359;
vec4 transition(vec2 uv) {
float env = sin(progress * PI);
vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
float theta = angle + twist * length(p) * progress;
vec2 dir = vec2(cos(theta), sin(theta));
vec2 perp = vec2(-dir.y, dir.x);
float across = dot(p, dir);
float along = dot(p, perp);
float scaled = across * stripes;
float bandId = floor(scaled);
float bandPos = fract(scaled);
float alt = mod(bandId, 2.0) * 2.0 - 1.0;
float aa = 0.015;
float ripple = 0.04 * sin(along * 5.0 * alt + progress * 6.2831853 * alt) * env;
float halfWidth = mix(-0.02, 0.52, progress) + ripple;
float dist = abs(bandPos - 0.5);
float mask = smoothstep(halfWidth + aa, halfWidth - aa, dist);
vec2 driftDir = perp * alt * 0.045;
vec2 fromUV = clamp(uv - driftDir * progress, 0.0, 1.0);
vec2 toUV = clamp(uv + driftDir * (1.0 - progress), 0.0, 1.0);
vec4 fromCol = getFromColor(fromUV);
vec4 toCol = getToColor(toUV);
vec4 result = mix(fromCol, toCol, mask);
float edge = smoothstep(aa * 2.8, 0.0, abs(dist - halfWidth)) * env;
result.rgb += vec3(0.14) * edge * result.a;
return result;
}` },
  { id: "glPrimitives", name: "Geometrik şekiller", group: "Grafik", by: "gre", code: `const float lag=0.07;
const vec4 color1=vec4(0.91, 0.27, 0.2, 1.0);
const vec4 color2=vec4(0.98, 0.76, 0.18, 1.0);
const vec4 color3=vec4(0.13, 0.27, 0.66, 1.0);
const float AA = 0.003;
float pop(float t, bool last) {
t = clamp(t, 0.0, 1.0);
float u = t - 1.0;
return last ? t * t * (3.0 - 2.0 * t) : 1.0 + u * u * (2.7 * u + 1.7);
}
float shape(vec2 p, float kind, float r, float a) {
float c = cos(a), s = sin(a);
p = vec2(c * p.x + s * p.y, c * p.y - s * p.x);
if (kind < 0.5) return length(p) - r;
if (kind < 1.5) {
vec2 d = abs(p) - r * 0.86;
return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
p.y += r * 0.25;
p.x = abs(p.x);
return max(p.x * 0.866 + p.y * 0.5, -p.y) - r * 0.6;
}
vec4 transition(vec2 uv) {
vec2 asp = vec2(ratio, 1.0);
vec2 p = (uv - 0.5) * asp;
vec4 c = getFromColor(uv);
vec4 b = getToColor(uv);
float big = 0.5 * length(asp) + 0.06;
float shortSide = min(ratio, 1.0);
float longSide = max(ratio, 1.0 / ratio);
for (int i = 0; i < 7; i++) {
float f = float(i);
vec3 s = i == 0 ? vec3(-0.42, 0.14, 0.24) : i == 1 ? vec3(0.36, -0.18, 0.22) : i == 2 ? vec3(0.04, 0.24, 0.28)
: i == 3 ? vec3(0.62, 0.28, 0.2) : i == 4 ? vec3(-0.56, -0.3, 0.24) : i == 5 ? vec3(0.16, -0.3, 0.3) : vec3(0.0, 0.0, big);
vec2 o = s.xy * vec2(longSide / 1.78, 1.0) * shortSide;
o = ratio < 1.0 ? o.yx : o;
float size = i == 6 ? big : s.z * shortSide;
float kind = mod(f, 3.0);
bool last = i == 6;
float start = last ? 0.6 : 0.1 * f;
float l = last ? 0.5 * lag : lag;
float dur = last ? 0.4 - l : 0.26;
float spin = (mod(f, 2.0) * 2.0 - 1.0) * 1.2;
vec4 col = i == 0 || i == 3 || i == 6 ? color1 : i == 1 || i == 4 ? color2 : color3;
float e = pop((progress - start) / dur, last);
float d = shape(p - o, kind, mix(-2.0 * AA, size, e), spin * (1.0 - e));
c = mix(c, col, 1.0 - smoothstep(-AA, AA, d));
e = pop((progress - start - l) / dur, last);
d = shape(p - o, kind, mix(-2.0 * AA, size, e), spin * (1.0 - e));
c = mix(c, b, 1.0 - smoothstep(-AA, AA, d));
}
return c;
}` },
  { id: "glRainbowLanes", name: "Gökkuşağı", group: "Grafik", by: "gre", code: `const float stagger=0.45;
const float streak=0.8;
const float lanes=9.0;
const vec4 violet=vec4(0.46, 0.13, 0.83, 1.0);
const vec4 blue=vec4(0.1, 0.68, 0.94, 1.0);
const vec4 green=vec4(0.2, 0.76, 0.36, 1.0);
const vec4 yellow=vec4(1.0, 0.84, 0.16, 1.0);
const vec4 red=vec4(0.94, 0.17, 0.24, 1.0);
const float PI = 3.14159265;
const float FOOT = 0.12;
const float AA = 0.0032;
const float CLEAR = 0.08;
vec4 rainbow(float x) {
vec4 c = mix(violet, blue, clamp(x * 3.0, 0.0, 1.0));
c = mix(c, green, clamp(x * 6.0 - 2.0, 0.0, 1.0));
c = mix(c, yellow, clamp(x * 6.0 - 3.0, 0.0, 1.0));
return mix(c, red, clamp(x * 3.0 - 2.0, 0.0, 1.0));
}
float delay(float id, float n) {
return 0.55 * id / n + 0.45 * fract(id * 0.618 + 0.3);
}
vec4 lane(float id, float n, float width, float r, float a, vec2 span, vec4 from, vec4 to) {
float mid = (id + 0.5) * width;
float h = width * 0.5;
float side = r - mid;
float s = 0.7 * stagger;
float clock = progress * (1.0 - s + s * (span.y - span.x));
float t = clamp((clock - s * (clamp(delay(id, n), span.x, span.y) - span.x)) / (1.0 - s), 0.0, 1.0);
float e = t * (0.6 + t * (0.7 - 0.3 * t));
float enter = max(asin(min(FOOT / (mid + h + AA), 1.0)), acos(min(0.5 * ratio / max(mid - h - AA, 1e-3), 1.0))) - 0.02 - AA / mid;
float trail = max(2.0 * streak * (1.0 - CLEAR), 1.1 * h / mid);
float head = enter + e * (PI - 2.0 * enter + trail);
float along = (a - head) * mid + h;
float cap = length(vec2(max(along, 0.0), side)) - h + min(along, 0.0);
float m = 1.0 - smoothstep(-AA, AA, cap);
float tail = clamp(1.0 + (a - head) / (2.0 * streak), 0.0, 1.0);
float paint = smoothstep(CLEAR, 0.7, tail);
vec4 fill = rainbow(id / (n - 1.0));
vec3 col = fill.rgb * (1.06 - 0.24 * side * side / (h * h));
float l = dot(to.rgb, vec3(0.299, 0.587, 0.114));
vec3 glaze = mix(col * (0.45 + 0.9 * l), col, smoothstep(0.5, 1.0, tail));
return mix(from, mix(to, vec4(glaze, fill.a), paint), m);
}
vec4 transition(vec2 uv) {
vec2 p = (uv - vec2(0.5, -FOOT)) * vec2(ratio, 1.0);
float n = max(floor(lanes + 0.5), 2.0);
float width = length(vec2(0.5 * ratio, 1.0 + FOOT)) / n;
float r = length(p);
float a = PI - atan(p.y, p.x);
vec2 span = vec2(1.0, 0.0);
for (int i = 0; i < 21; i++) {
float j = float(i);
if (j < n && (j + 0.5) * width > FOOT) {
float k = delay(j, n);
span = vec2(min(span.x, k), max(span.y, k));
}
}
vec4 from = getFromColor(uv);
vec4 to = getToColor(uv);
float x = r / width;
float id = min(floor(x), n - 1.0);
float f = x - id;
float next = clamp(id + (f < 0.5 ? -1.0 : 1.0), 0.0, n - 1.0);
float blend = 0.5 - 0.5 * smoothstep(0.0, AA, min(f, 1.0 - f) * width);
vec4 c = lane(id, n, width, r, a, span, from, to);
if (blend > 0.0) c = mix(c, lane(next, n, width, r, a, span, from, to), blend);
return c;
}` },
  { id: "glRingsWipe", name: "Halkalar", group: "Grafik", by: "gre", code: `const int count=6;
const vec2 center=vec2(0.5, 0.5);
const float stagger=0.5;
const bool radial=false;
const float borderWidth=0.008;
const vec4 borderColor=vec4(1.0, 1.0, 1.0, 1.0);
const float smoothness=0.004;
const float PI = 3.141592653589793;
const float AA = 0.0015;
float ringProgress(float i, float k, float d, float t) {
return clamp((t - i * k * d) / d, 0.0, 1.0);
}
float ringMask(float i, float lp, float w, float rad, float a, float s) {
bool odd = mod(i, 2.0) > 0.5;
if (radial) {
float e = s / w;
float f = mix(-e, 1.0 + e, lp);
float x = clamp((rad - i * w) / w, 0.0, 1.0);
float dist = (odd ? f - (1.0 - x) : f - x) * w;
return smoothstep(-s, s, dist);
}
float aa = odd ? 1.0 - a : a;
float arc = 2.0 * PI * max(rad, s);
float e = s / arc;
float lo = mix(e, -e, lp);
float hi = mix(-e, 1.0 + e, lp);
float dist = max(min(aa - lo, hi - aa), min(aa - 1.0 - lo, hi - aa + 1.0));
return smoothstep(-s, s, dist * arc);
}
vec4 transition(vec2 uv) {
vec4 a = getFromColor(uv);
vec4 b = getToColor(uv);
float n = float(count < 1 ? 1 : count);
vec2 p = (uv - center) * vec2(ratio, 1.0);
vec2 far = max(center, 1.0 - center) * vec2(ratio, 1.0);
float R = length(far) + AA;
float w = R / n;
float rad = length(p);
float turn = rad > 0.0 ? fract(atan(p.x, p.y) / (2.0 * PI)) : 0.0;
float s = max(min(smoothness, 0.25 * w), AA);
float t = mix(progress, progress * progress * (3.0 - 2.0 * progress), 0.35);
float k = clamp(stagger, 0.0, 1.0);
float d = 1.0 / (1.0 + k * (n - 1.0));
float j = floor(rad / w + 0.5);
float inner = clamp(j - 1.0, 0.0, n - 1.0);
float outer = clamp(j, 0.0, n - 1.0);
float li = ringProgress(inner, k, d, t);
float lo = ringProgress(outer, k, d, t);
float m = mix(
ringMask(inner, li, w, rad, turn, s),
ringMask(outer, lo, w, rad, turn, s),
smoothstep(-AA, AA, rad - j * w)
);
vec4 c = mix(vec4(a.rgb * a.a, a.a), vec4(b.rgb * b.a, b.a), m);
if (borderWidth > 0.0 && j >= 1.0 && j <= n - 1.0) {
float on = min(1.0, 4.0 * li * (1.0 - lo));
float hw = min(0.5 * borderWidth, 0.5 * w - AA);
float line = (1.0 - smoothstep(hw - AA, hw + AA, abs(rad - j * w)))
* min(1.0, borderWidth / (2.0 * AA));
float o = borderColor.a * line * on;
c = vec4(borderColor.rgb * o, o) + c * (1.0 - o);
}
return c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0);
}` },
  { id: "glSpiralWipe", name: "Sarmal", group: "Grafik", by: "gre", code: `#define PI 3.141592653589793
const float turns=3.0;
const float smoothness=0.05;
const bool clockwise=true;
const vec2 center=vec2(0.5, 0.5);
float arm (float s, float d) {
float end = -0.5 + (turns + 0.5) / 0.6;
float tip = mix(-0.5, end, progress);
s = max(s, -0.5);
float width = sqrt(clamp((tip - s) / max(end - s, 0.001), 0.0, 1.0));
float e = smoothness + 0.005 * turns;
return smoothstep(0.0, e, width * (0.5 + e) - d);
}
vec4 transition (vec2 uv) {
vec2 q = (uv - center) * vec2(ratio, 1.0) / length(max(center, 1.0 - center) * vec2(ratio, 1.0));
float a = dot(q, q) < 1e-12 ? 0.0 : atan(q.x, q.y) / (2.0 * PI);
a = fract(clockwise ? a : -a);
float w = length(q) * turns - a;
float n = floor(w);
float f = w - n;
float m = max(arm(n + a, abs(f - 0.5)), max(arm(n + 1.0 + a, 1.5 - f), arm(n - 1.0 + a, f + 0.5)));
return mix(getFromColor(uv), getToColor(uv), m);
}` },
  { id: "glPinwheel", name: "Rüzgâr gülü", group: "Grafik", by: "Mr Speaker", code: `const float speed=2.0;
vec4 transition(vec2 uv) {
vec2 p = uv.xy / vec2(1.0).xy;
float circPos = atan(p.y - 0.5, p.x - 0.5) + progress * speed;
float modPos = mod(circPos, 3.1415 / 4.);
float signed = sign(progress * (3.1415 / 4. + 0.01) - 0.01 - modPos);
return mix(getToColor(p), getFromColor(p), step(signed, 0.5));
}` },
  { id: "glSwirl", name: "Girdap", group: "Grafik", by: "Sergey Kosarevsky", code: `const float strength=1.0;
const float radius=0.9;
const vec2 center=vec2(0.5, 0.5);
const float PI = 3.141592653589793;
const float TAU = 6.283185307179586;
const float ZOOM = 0.12;
const float BLUR = 0.05;
const int TAPS = 12;
vec2 mirrored(vec2 v) {
vec2 m = mod(v, 2.0);
return mix(m, 2.0 - m, step(1.0, m));
}
vec4 transition(vec2 uv) {
float s = sin(PI * progress);
float amount = s * s;
float speed = PI * sin(TAU * progress);
float reveal = smoothstep(0.3, 0.7, progress);
vec2 aspect = vec2(ratio, 1.0);
vec2 d = (uv - center) * aspect;
float x = clamp(length(d) / max(radius, 1e-3), 0.0, 1.0);
float falloff = (1.0 - x) * (1.0 - x);
float twist = strength * TAU * falloff;
float angle = twist * amount;
float spread = clamp(twist * speed * BLUR, -1.2, 1.2);
d *= 1.0 - ZOOM * amount * falloff;
vec4 col = vec4(0.0);
float total = 0.0;
for (int i = 0; i < TAPS; i++) {
float k = float(i) / float(TAPS - 1) - 0.5;
float w = 1.0 - abs(k);
float a = angle + spread * k;
float c = cos(a);
float sn = sin(a);
vec2 q = mirrored(center + vec2(c * d.x - sn * d.y, sn * d.x + c * d.y) / aspect);
col += mix(getFromColor(q), getToColor(q), reveal) * w;
total += w;
}
return col / total;
}` },
  { id: "glHoneycomb", name: "Petek", group: "Grafik", by: "gre", code: `const float size=6.0;
const vec2 center=vec2(0.5, 0.5);
float hexDist(vec2 p) {
p = abs(p);
return max(p.x, dot(p, vec2(0.5, 0.8660254)));
}
mat2 rotation(float a) {
return mat2(cos(a), sin(a), -sin(a), cos(a));
}
float hexMask(vec2 local, float s, float a, float e) {
float r = (0.52 + e) * s;
return 1.0 - smoothstep(r - e, r, hexDist(rotation(-a) * local));
}
vec2 hexUv(vec2 uv, vec2 local, vec2 cellToUv, float s, float a) {
return uv + cellToUv * (rotation(-a) * local / max(s, 0.001) - local);
}
vec4 transition(vec2 uv) {
vec2 toCells = vec2(ratio, 1.0) * size / min(ratio, 1.0);
vec2 p = (uv - center) * toCells;
const vec2 grid = vec2(1.0, 1.7320508);
vec2 a = (floor(p / grid) + 0.5) * grid;
vec2 b = (floor((p - 0.5 * grid) / grid) + 1.0) * grid;
vec2 cell = dot(p - a, p - a) < dot(p - b, p - b) ? a : b;
vec2 local = p - cell;
float d = min(length(cell / toCells * vec2(ratio, 1.0)) / length(max(center, 1.0 - center) * vec2(ratio, 1.0)), 1.0);
float t = clamp((progress - 0.6 * d) / 0.4, 0.0, 1.0);
float s = 1.0 - smoothstep(0.1, 1.0, t);
float turn = 1.8 * t * (2.0 - t);
vec4 fromTile = getFromColor(hexUv(uv, local, 1.0 / toCells, s, turn));
fromTile.rgb *= 1.0 - 0.3 * t;
vec4 below = getToColor(uv);
below.rgb *= 1.0 - 0.5 * hexMask(local - vec2(0.06, -0.08) * s, s, turn, 0.2);
return mix(below, fromTile, hexMask(local, s, turn, 0.03));
}` },
  { id: "glStreamgraph", name: "Dalga şeritleri", group: "Grafik", by: "gre", code: `const float swell=0.9;
const float line=0.012;
const vec4 lineColor=vec4(0.97, 0.96, 0.93, 1.0);
const int N = 5;
float ease(float t) {
t = clamp(t, 0.0, 1.0);
return t * t * (3.0 - 2.0 * t);
}
float grow(float i, float x, float t) {
float lag = 0.1 + 0.07 * sin(2.3 * x + 1.7 * i) + 0.03 * sin(5.1 * x - 2.9 * i);
return ease((t - 0.09 * mod(3.0 * i, 5.0) - lag) / 0.34);
}
float data(float i, float x, float t, float env) {
float w = sin(1.9 * x + 2.4 * i - 4.0 * t) + 0.6 * sin(3.7 * x - 1.3 * i - 6.0 * t);
return exp(swell * env * 0.6 * w);
}
vec4 transition(vec2 uv) {
float t = progress;
float x = uv.x * ratio;
float env = sin(3.14159 * t);
float total = 0.0;
for (int k = 0; k < N; k++) {
float i = float(k);
float s = grow(i, x, t);
total += data(i, x, t, env) * (1.0 - s) + data(i + 7.0, x, t, env) * s;
}
float y = uv.y * total;
float acc = 0.0;
float edge = 1e3;
vec4 c = vec4(0.0);
for (int k = 0; k < N; k++) {
float i = float(k);
float s = grow(i, x, t);
float hf = data(i, x, t, env) * (1.0 - s);
float ht = data(i + 7.0, x, t, env) * s;
float y0 = acc, y1 = acc + hf, y2 = y1 + ht;
if (y >= y0 && y < y2) {
c = y < y1
? getFromColor(vec2(uv.x, (i + (y - y0) / max(hf, 1e-5)) / float(N)))
: getToColor(vec2(uv.x, (i + (y - y1) / max(ht, 1e-5)) / float(N)));
}
if (k > 0) edge = min(edge, abs(y - y0));
edge = min(edge, abs(y - y1));
acc = y2;
}
if (y >= acc) c = getToColor(vec2(uv.x, 1.0));
edge /= total;
float g = 0.5 * line * env;
float m = smoothstep(g - 0.003, g + 0.003, edge) + 1.0 - smoothstep(0.0, 0.003, g);
return mix(lineColor, c, clamp(m, 0.0, 1.0));
}` },
]
