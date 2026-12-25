import { OPEN_TRANSITIONS } from './openTransitions'

/** Geçiş ve efektlerin ekran kartında çalışan kodları. uv: sol alt 0,0; sağ üst 1,1. */
export type Shader = { id: string; name: string; group: string; code: string }

/** a(uv): önceki klip, b(uv): sonraki klip, p: 0-1 ilerleme, ratio: en/boy. */
const T = (id: string, name: string, group: string, code: string): Shader => ({ id, name, group, code: `vec4 run(vec2 uv){${code}}` })

const OWN: Shader[] = [
  T('dissolve', 'Erime', 'Temel', 'return mix(a(uv),b(uv),p);'),
  T('black', 'Siyahtan geç', 'Temel', 'return p<.5?mix(a(uv),vec4(0,0,0,1),p*2.):mix(vec4(0,0,0,1),b(uv),p*2.-1.);'),
  T('white', 'Beyazdan geç', 'Temel', 'return p<.5?mix(a(uv),vec4(1),p*2.):mix(vec4(1),b(uv),p*2.-1.);'),
  T('blur', 'Bulanık erime', 'Temel', 'float s=.06*(1.-abs(p*2.-1.));vec4 c=vec4(0);for(int i=0;i<16;i++){float t=float(i)*2.39996;vec2 o=vec2(cos(t),sin(t)*ratio)*sqrt(float(i)/16.)*s;c+=mix(a(uv+o),b(uv+o),smoothstep(.3,.7,p));}return c/16.;'),
  T('slide', 'Üstüne kay', 'Kaydırma', 'float e=ease(p);vec2 q=uv-vec2(1.-e,0);return q.x>=0.?b(q):a(uv)*(1.-.35*e);'),
  T('slideUp', 'Alttan kay', 'Kaydırma', 'float e=ease(p);vec2 q=uv+vec2(0,1.-e);return q.y<=1.?b(q):a(uv)*(1.-.35*e);'),
  T('push', 'Sola it', 'Kaydırma', 'float x=uv.x+ease(p);return x<1.?a(vec2(x,uv.y)):b(vec2(x-1.,uv.y));'),
  T('pushRight', 'Sağa it', 'Kaydırma', 'float x=uv.x-ease(p);return x>=0.?a(vec2(x,uv.y)):b(vec2(x+1.,uv.y));'),
  T('pushUp', 'Yukarı it', 'Kaydırma', 'float y=uv.y-ease(p);return y>=0.?a(vec2(uv.x,y)):b(vec2(uv.x,y+1.));'),
  T('whip', 'Hızlı savur', 'Kaydırma', 'float e=ease(p),s=.35*sin(p*3.1416);vec4 c=vec4(0);for(int i=0;i<24;i++){float x=uv.x+e*2.+(float(i)/24.-.5)*s;float k=floor(x);vec2 q=vec2(fract(x),uv.y);if(mod(k,2.)>.5)q.x=1.-q.x;c+=k<1.?a(q):b(mod(k,2.)>.5?vec2(1.-q.x,q.y):q);}return c/24.;'),
  T('stack', 'Kart destesi', 'Kaydırma', 'float e=ease(p);float s=1.-.12*e;vec2 q=(uv-.5)/s+.5;vec2 r=uv+vec2(0,1.-e);if(r.y<=1.)return b(r);return inside(q)>0.?a(q)*(1.-.4*e):vec4(0,0,0,1);'),
  T('wipe', 'Silme', 'Silme', 'return mix(a(uv),b(uv),1.-smoothstep(-.01,.01,uv.x-ease(p)*1.02+.01));'),
  T('wipeDiagonal', 'Çapraz silme', 'Silme', 'float d=(uv.x+1.-uv.y)*.5;return mix(a(uv),b(uv),1.-smoothstep(-.06,.06,d-(p*1.14-.07)));'),
  T('circle', 'Daire aç', 'Silme', 'vec2 q=(uv-.5)*vec2(ratio,1);float r=length(vec2(ratio,1))*.5;return mix(a(uv),b(uv),1.-smoothstep(-.01,.01,length(q)-r*1.02*ease(p)));'),
  T('circleClose', 'Daire kapa', 'Silme', 'vec2 q=(uv-.5)*vec2(ratio,1);float r=length(vec2(ratio,1))*.5;return mix(b(uv),a(uv),1.-smoothstep(-.01,.01,length(q)-r*1.02*(1.-ease(p))));'),
  T('clock', 'Saat', 'Silme', 'vec2 q=(uv-.5)*vec2(ratio,1);float d=fract(atan(q.x,q.y)/6.28319+1.);return mix(a(uv),b(uv),step(d,p*1.001));'),
  T('blinds', 'Jaluzi', 'Silme', 'float d=fract(uv.x*8.);return mix(a(uv),b(uv),step(d,smoothstep(0.,1.,p*1.6-uv.x*.6)));'),
  T('stripes', 'Şeritler', 'Silme', 'float i=floor(uv.y*7.);float e=ease(clamp(p*1.5-rnd(vec2(i,3.))*.5,0.,1.));float dir=mod(i,2.)*2.-1.;float x=dir>0.?uv.x:1.-uv.x;return x<e?b(uv):a(uv);'),
  T('blocks', 'Kareler', 'Silme', 'vec2 g=floor(uv*vec2(9.*ratio,9.));return mix(a(uv),b(uv),smoothstep(0.,.25,p*1.25-rnd(g)));'),
  T('heart', 'Kalp', 'Silme', 'vec2 q=(uv-vec2(.5,.46))*vec2(ratio,1)/max(.0001,p*p*2.6);q.y+=.1;float x=abs(q.x);float d=x*x+pow(q.y*1.2-sqrt(x)*.75,2.);return p>.98||d<.36?b(uv):a(uv);'),
  T('zoom', 'İçine gir', 'Kamera', 'float e=ease(p);vec4 x=vec4(0),y=vec4(0);for(int i=0;i<12;i++){float k=float(i)/12.*.12*sin(p*3.1416);x+=a((uv-.5)*(1.-.55*e-k)+.5);y+=b((uv-.5)*(1.+.5*(1.-e)-k)+.5);}return mix(x,y,smoothstep(.35,.65,p))/12.;'),
  T('zoomOut', 'Geri çekil', 'Kamera', 'float e=ease(p);vec4 x=a((uv-.5)*(1.+.6*e)+.5),y=b((uv-.5)*(1.-.5*(1.-e))+.5);return mix(x,y,smoothstep(.3,.7,p));'),
  T('spin', 'Döndür', 'Kamera', 'float e=ease(p);float s=sin(p*3.1416);vec4 c=vec4(0);for(int i=0;i<12;i++){float g=(e<.5?e*2.:(e-1.)*2.)*1.57+(float(i)/12.-.5)*.35*s;vec2 q=(uv-.5)*vec2(ratio,1);q=mat2(cos(g),sin(g),-sin(g),cos(g))*q*(1.-.35*s)/vec2(ratio,1)+.5;q=1.-abs(mod(q,2.)-1.);c+=e<.5?a(q):b(q);}return c/12.;'),
  T('cube', 'Küp', 'Kamera', 'float e=ease(p);float w=1.-e;if(uv.x<w){float k=(w-uv.x)/w;float h=1.+e*.35*k;vec2 q=vec2(uv.x/w,(uv.y-.5)*h+.5);return inside(q)>0.?a(q)*(1.-.5*e):vec4(0,0,0,1);}float k=(uv.x-w)/e;float h=1.+(1.-e)*.35*k;vec2 q=vec2(k,(uv.y-.5)*h+.5);return inside(q)>0.?b(q)*(.5+.5*e):vec4(0,0,0,1);'),
  T('flip', 'Çevir', 'Kamera', 'float g=p*3.14159;float c=abs(cos(g));vec2 q=uv-.5;float s=q.x/max(.001,c);float d=1.+s*sin(g)*(p<.5?.5:-.5);q=vec2(s,q.y*d)+.5;return inside(q)>0.?(p<.5?a(q):b(q))*(.4+.6*c):vec4(0,0,0,1);'),
  T('glitch', 'Bozulma', 'Özel', 'float s=1.-abs(p*2.-1.);float r=floor(uv.y*18.+floor(p*14.)*3.);float o=(rnd(vec2(r,floor(p*14.)))-.5)*.35*s*step(.45,rnd(vec2(r,7.)));vec2 q=vec2(fract(uv.x+o),uv.y);float h=.03*s;float m=step(rnd(vec2(floor(p*14.),r))*.5+.25,p);vec4 l=mix(a(q),b(q),m);l.r=mix(a(q+vec2(h,0)).r,b(q+vec2(h,0)).r,m);l.b=mix(a(q-vec2(h,0)).b,b(q-vec2(h,0)).b,m);return l;'),
  T('burn', 'Işık yanması', 'Özel', 'float n=noise(uv*vec2(ratio,1)*3.+p*2.)*.6+uv.x*.4;float e=p*1.5-.25;vec4 c=mix(a(uv),b(uv),smoothstep(-.08,.08,e-n));float g=exp(-pow((e-n)*5.,2.))*1.3+.5*sin(p*3.1416);return vec4(c.rgb+vec3(1.,.55,.18)*g,c.a);'),
  T('flash', 'Flaş', 'Özel', 'float f=pow(1.-abs(p*2.-1.),2.5);return vec4(mix(p<.5?a(uv):b(uv),vec4(1),f).rgb,1);'),
  T('pixel', 'Pikselleşme', 'Özel', 'float s=1.-abs(p*2.-1.);float n=mix(240.,14.,sqrt(s));vec2 g=vec2(n*ratio,n);vec2 q=s<.02?uv:(floor(uv*g)+.5)/g;return mix(a(q),b(q),step(.5,p));'),
  T('ripple', 'Dalga', 'Özel', 'vec2 d=(uv-.5)*vec2(ratio,1);float l=length(d);float s=sin(p*3.1416);vec2 q=uv+normalize(d+.0001)*sin(l*38.-p*22.)*.028*s;return mix(a(q),b(q),smoothstep(.2,.8,p));'),
  T('ink', 'Mürekkep', 'Özel', 'float n=noise(uv*vec2(ratio,1)*4.)*.55+noise(uv*vec2(ratio,1)*13.)*.25+length((uv-.5)*vec2(ratio,1))*.35;return mix(a(uv),b(uv),smoothstep(-.03,.03,p*1.25-n));'),
  T('tear', 'Kâğıt yırtma', 'Özel', 'float e=ease(p);float edge=.5+(noise(vec2(uv.y*9.,2.))-.5)*.14+(noise(vec2(uv.y*50.,5.))-.5)*.02;float o=e*.62;vec2 l=uv+vec2(o,0),r=uv-vec2(o,0);if(l.x<edge)return a(l);if(l.x<edge+.018&&o>.002)return vec4(.96,.95,.93,1);if(r.x>edge)return a(r);if(r.x>edge-.018&&o>.002)return vec4(.96,.95,.93,1);return b(uv);'),
]

/** s(uv): görüntü, k: 0-1 güç, t: saniye, ratio: en/boy. Renkler saydamlıkla çarpılmıştır. */
export const EFFECTS: Shader[] = [
  T('shake', 'Sarsıntı', 'Hareket', 'float f=floor(t*18.);vec2 o=(vec2(rnd(vec2(f,1.)),rnd(vec2(f,2.)))-.5)*.07*k;return s((uv-.5)*(1.-.07*k)+.5+o);'),
  T('pulse', 'Nabız', 'Hareket', 'float b=pow(max(0.,1.-fract(t*2.)*2.2),2.);return s((uv-.5)*(1.-.16*k*b)+.5);'),
  T('sway', 'Salınım', 'Hareket', 'float g=sin(t*1.8)*.07*k;vec2 q=(uv-.5)*vec2(ratio,1);q=mat2(cos(g),sin(g),-sin(g),cos(g))*q*(1.-.14*k)/vec2(ratio,1)+.5;return s(q);'),
  T('spinblur', 'Hız çizgisi', 'Hareket', 'vec4 c=vec4(0);for(int i=0;i<20;i++)c+=s((uv-.5)*(1.-float(i)/20.*.32*k)+.5);return c/20.;'),
  T('strobe', 'Flaş ışığı', 'Hareket', 'vec4 c=s(uv);float f=step(.5,fract(t*5.));return vec4(mix(c.rgb,vec3(c.a),f*k*.75),c.a);'),
  T('vhs', 'VHS kaset', 'Retro', 'float l=noise(vec2(uv.y*6.,t*3.))-.5;float j=(rnd(vec2(floor(uv.y*240.),floor(t*24.)))-.5)*.006;float tr=smoothstep(.02,0.,abs(uv.y-fract(t*.17)))*.05;vec2 q=uv+vec2(l*.012+j+tr,0)*k;vec4 c=s(q);c.r=s(q+vec2(.008*k,0)).r;c.b=s(q-vec2(.008*k,0)).b;float n=rnd(uv*vec2(311.,173.)+fract(t))-.5;c.rgb+=(n*.16+sin(uv.y*900.)*.035)*k*c.a;c.rgb=mix(c.rgb,c.rgb*vec3(1.06,.98,1.1)+.03*c.a,k);return c;'),
  T('oldfilm', 'Eski film', 'Retro', 'float f=floor(t*16.);vec2 q=uv+vec2(0,(rnd(vec2(f,4.))-.5)*.012*k);vec4 c=s(q);float l=dot(c.rgb,vec3(.3,.59,.11));vec3 o=vec3(l*1.07,l*.95,l*.76);float sc=step(.9975,rnd(vec2(floor(uv.x*420.),f)))*.5;float d=step(.9992,rnd(floor(uv*vec2(160.*ratio,160.))+f));float v=1.-dot(uv-.5,uv-.5)*1.3;o=(o+(rnd(uv*713.+f)-.5)*.17*c.a+sc*c.a)*v*(.93+.1*rnd(vec2(f,9.)))*(1.-d);return vec4(mix(c.rgb,o,k),c.a);'),
  T('crt', 'Tüplü ekran', 'Retro', 'vec2 q=uv-.5;q*=1.+dot(q,q)*.35*k;q+=.5;vec4 c=s(q)*inside(q);float l=.5+.5*sin(q.y*700.);vec3 m=.75+.25*cos(6.283*(q.x*320.+vec3(0,.33,.66)));c.rgb*=mix(vec3(1),(.72+.28*l)*m*1.25,k);return c;'),
  T('pixelate', 'Piksel', 'Retro', 'float n=mix(260.,26.,sqrt(k));vec2 g=vec2(n*ratio,n);return s((floor(uv*g)+.5)/g);'),
  T('halftone', 'Çizgi roman', 'Retro', 'vec4 c=s(uv);float n=95.;vec2 q=uv*vec2(ratio,1)*n;q=mat2(.707,.707,-.707,.707)*q;float l=dot(c.rgb,vec3(.3,.59,.11));float d=length(fract(q)-.5);float m=smoothstep(.06,-.06,d-(1.-l)*.68);vec3 o=mix(floor(c.rgb*4.+.6)/4.,vec3(0),m*.75);return vec4(mix(c.rgb,o*c.a,k),c.a);'),
  T('rgb', 'Renk kayması', 'Bozulma', 'vec2 o=vec2(.022,.004)*k*(1.+.4*sin(t*3.));vec4 c=s(uv);vec4 x=s(uv+o),y=s(uv-o);return vec4(x.r,c.g,y.b,max(c.a,max(x.a,y.a)));'),
  T('glitchfx', 'Dijital bozulma', 'Bozulma', 'float f=floor(t*11.);float on=step(.45,rnd(vec2(f,1.)));float r=floor(uv.y*26.);float o=(rnd(vec2(r,f))-.5)*.28*k*on*step(.72,rnd(vec2(r,f+5.)));vec2 q=vec2(uv.x+o,uv.y);float h=.014*k*on;vec4 c=s(q);c.r=s(q+vec2(h,0)).r;c.b=s(q-vec2(h,0)).b;return c;'),
  T('wavy', 'Su altı', 'Bozulma', 'return s(uv+vec2(sin(uv.y*13.+t*2.6),cos(uv.x*11.+t*2.1))*.017*k);'),
  T('fisheye', 'Balık gözü', 'Bozulma', 'vec2 q=(uv-.5)*vec2(ratio,1);float r=length(q)/length(vec2(ratio,1)*.5);q*=mix(1.,.55+.45*r*r,k);return s(q/vec2(ratio,1)+.5);'),
  T('mirror', 'Ayna', 'Bozulma', 'vec2 q=uv;q.x=q.x>.5?1.-q.x:q.x;return mix(s(uv),s(q),step(.01,k));'),
  T('kaleido', 'Kaleydoskop', 'Bozulma', 'vec2 q=(uv-.5)*vec2(ratio,1);float g=atan(q.y,q.x)+t*.25*k;float n=1.0472;g=abs(mod(g,n)-n*.5);q=vec2(cos(g),sin(g))*length(q);vec2 r=q/vec2(ratio,1)+.5;r=1.-abs(mod(r,2.)-1.);return mix(s(uv),s(r),step(.01,k));'),
  T('split', 'Dörtlü ekran', 'Bozulma', 'return mix(s(uv),s(fract(uv*2.)),step(.01,k));'),
  T('blurfx', 'Bulanıklık', 'Işık', 'vec4 c=vec4(0);for(int i=0;i<40;i++){float g=float(i)*2.39996;c+=s(uv+vec2(cos(g)/ratio,sin(g))*sqrt(float(i)/40.)*.045*k);}return c/40.;'),
  T('focus', 'Kenarı bulanık', 'Işık', 'float d=smoothstep(.18,.62,length((uv-.5)*vec2(min(ratio,1.),min(1.,1./ratio))));vec4 c=vec4(0);for(int i=0;i<32;i++){float g=float(i)*2.39996;c+=s(uv+vec2(cos(g)/ratio,sin(g))*sqrt(float(i)/32.)*.04*k*d);}return c/32.;'),
  T('bloom', 'Işıltı', 'Işık', 'vec4 c=s(uv);vec3 g=vec3(0);for(int i=0;i<36;i++){float a=float(i)*2.39996;vec3 x=s(uv+vec2(cos(a)/ratio,sin(a))*sqrt(float(i)/36.)*.06).rgb;g+=x*smoothstep(.5,1.,dot(x,vec3(.33)));}return vec4(min(c.rgb+g/36.*1.9*k,vec3(c.a)),c.a);'),
  T('leak', 'Işık sızması', 'Işık', 'vec4 c=s(uv);float a=noise(vec2(uv.x*1.6-t*.35,uv.y*1.3+t*.2)),b=noise(vec2(uv.y*1.4+t*.28,uv.x*1.2+4.));vec3 g=vec3(1.,.42,.12)*smoothstep(.45,1.,a)*1.3+vec3(1.,.15,.42)*smoothstep(.55,1.,b);return vec4(c.a-(c.a-c.rgb)*(1.-clamp(g*k,0.,1.)),c.a);'),
  T('sparkle', 'Parıltı', 'Işık', 'vec4 c=s(uv);float g=0.;for(int i=0;i<3;i++){float n=7.+float(i)*5.;vec2 q=uv*vec2(ratio,1)*n;vec2 id=floor(q);vec2 o=vec2(rnd(id+float(i)),rnd(id+9.+float(i)))*.7+.15;vec2 d=abs(fract(q)-o);float tw=pow(max(0.,sin(t*3.+rnd(id+3.)*20.)),6.);g+=tw*step(.55,rnd(id+21.))*(.006/(d.x*d.y*40.+.012)*smoothstep(.45,0.,length(d)));}return vec4(min(c.rgb+vec3(1.,.95,.8)*g*k*c.a,vec3(c.a)),c.a);'),
  T('dust', 'Uçuşan toz', 'Işık', 'vec4 c=s(uv);float g=0.;for(int i=0;i<4;i++){float n=4.+float(i)*3.;vec2 q=uv*vec2(ratio,1)*n+vec2(sin(t*.3+float(i))*.6,-t*(.25+float(i)*.12));vec2 id=floor(q);vec2 o=vec2(rnd(id+float(i)),rnd(id+5.))*.8+.1;g+=smoothstep(.09,0.,length(fract(q)-o))*step(.5,rnd(id+8.))*.55;}return vec4(min(c.rgb+vec3(1.,.93,.8)*g*k*c.a,vec3(c.a)),c.a);'),
  T('neon', 'Neon çizgi', 'Sanat', 'vec2 d=vec2(.0022/ratio,.0022);float x=0.,y=0.;vec3 L=vec3(.3,.59,.11);x=dot(s(uv+vec2(d.x,0)).rgb-s(uv-vec2(d.x,0)).rgb,L);y=dot(s(uv+vec2(0,d.y)).rgb-s(uv-vec2(0,d.y)).rgb,L);float e=clamp(length(vec2(x,y))*5.,0.,1.);vec4 c=s(uv);vec3 h=.5+.5*cos(6.283*(uv.x*.6+uv.y*.4+t*.25+vec3(0,.33,.67)));return vec4(mix(c.rgb,(c.rgb*.12+h*e*1.5)*c.a,k),c.a);'),
  T('sketch', 'Karakalem', 'Sanat', 'vec2 d=vec2(.0016/ratio,.0016);vec3 L=vec3(.3,.59,.11);float x=dot(s(uv+vec2(d.x,0)).rgb-s(uv-vec2(d.x,0)).rgb,L),y=dot(s(uv+vec2(0,d.y)).rgb-s(uv-vec2(0,d.y)).rgb,L);vec4 c=s(uv);float l=dot(c.rgb,L);float h=step(.5,fract((uv.x*ratio+uv.y)*130.))*step(l,.42)*.35+step(.5,fract((uv.x*ratio-uv.y)*130.))*step(l,.22)*.35;float o=clamp(1.-length(vec2(x,y))*7.,0.,1.)-h+(noise(uv*320.)-.5)*.1;return vec4(mix(c.rgb,vec3(o)*vec3(.98,.96,.92)*c.a,k),c.a);'),
  T('poster', 'Afiş', 'Sanat', 'vec4 c=s(uv);vec3 q=floor(c.rgb*4.+.5)/4.;float l=dot(q,vec3(.3,.59,.11));q=mix(vec3(l),q,1.6);return vec4(mix(c.rgb,clamp(q,0.,c.a),k),c.a);'),
  T('duo', 'Çift renk', 'Sanat', 'vec4 c=s(uv);float l=smoothstep(.05,.95,dot(c.rgb,vec3(.3,.59,.11)));vec3 o=mix(vec3(.16,.07,.42),vec3(1.,.52,.38),l);return vec4(mix(c.rgb,o*c.a,k),c.a);'),
  T('negative', 'Negatif', 'Sanat', 'vec4 c=s(uv);return vec4(mix(c.rgb,c.a-c.rgb,k),c.a);'),
  T('rainbow', 'Gökkuşağı', 'Sanat', 'vec4 c=s(uv);vec3 h=.5+.5*cos(6.283*(uv.x*.5+t*.3+vec3(0,.33,.67)));vec3 o=c.a-(c.a-c.rgb)*(1.-h*.55);return vec4(mix(c.rgb,o,k),c.a);'),
]

/** `open`: gl-transitions biçiminde yazılmış geçiş. */
export const TRANSITIONS: (Shader & { open?: boolean })[] = [...OWN, ...OPEN_TRANSITIONS.map((t) => ({ ...t, open: true }))]

export const COMMON = `
uniform float p,k,t,ratio; uniform vec2 size;
float ease(float x){return x<.5?4.*x*x*x:1.-pow(-2.*x+2.,3.)*.5;}
float inside(vec2 q){return step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);}
float rnd(vec2 q){vec3 x=fract(vec3(q.xyx)*.1031);x+=dot(x,x.yzx+33.33);return fract((x.x+x.y)*x.z);}
float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1,1)),f.x),f.y);}
`

/** Yeşil perde ve maske: mk türü, mr yarı boyu, mf kenar yumuşaklığı. */
export const CUTOUT = `
uniform vec3 key; uniform vec4 keyOpt; uniform int mk; uniform vec4 mr; uniform float mInvert;
vec2 cc(vec3 c){return vec2(-.169*c.r-.331*c.g+.5*c.b,.5*c.r-.419*c.g-.081*c.b);}
float heart(vec2 q){q.x=abs(q.x);q.y+=.55;if(q.y+q.x>1.)return length(q-vec2(.25,.75))-.3536;return sqrt(min(dot(q-vec2(0,1),q-vec2(0,1)),dot(q-.5*max(q.x+q.y,0.),q-.5*max(q.x+q.y,0.))))*sign(q.x-q.y);}
float star(vec2 q){vec2 k=vec2(.809017,-.587785);q.x=abs(q.x);q-=2.*max(dot(k,q),0.)*k;q-=2.*max(dot(vec2(-k.x,k.y),q),0.)*vec2(-k.x,k.y);q.x=abs(q.x);q.y-=1.;vec2 e=.45*vec2(-k.y,k.x)-vec2(0,1);float h=clamp(dot(q,e)/dot(e,e),0.,1.);return length(q-e*h)*sign(q.y*e.x-q.x*e.y);}
vec4 run(vec2 uv){
  vec4 c=s(uv);
  if(keyOpt.x>.5&&c.a>0.){
    vec3 r=c.rgb/c.a;float d=distance(cc(r),cc(key));
    float m=smoothstep(keyOpt.y,keyOpt.y+keyOpt.z,d);
    float sp=smoothstep(keyOpt.y+keyOpt.z*2.+.12,keyOpt.y,d);
    float l=dot(r,vec3(.3,.59,.11));r=mix(r,vec3(l),sp*.8);
    c=vec4(r,1.)*c.a*m;
  }
  if(mk>0){
    vec2 q=(uv-.5)*vec2(ratio,1)*2./min(ratio,1.);float z=mr.x,d;
    float g=mr.z;q=mat2(cos(g),sin(g),-sin(g),cos(g))*q;
    vec2 full=vec2(ratio,1)/min(ratio,1.);
    if(mk==1)d=length(q)-z;
    else if(mk==2){vec2 b=full*z,w=abs(q)-b+mr.w*z;d=length(max(w,0.))+min(max(w.x,w.y),0.)-mr.w*z;}
    else if(mk==3)d=q.y+(z-1.)*full.y;
    else if(mk==4)d=abs(q.y)-z;
    else if(mk==5)d=heart(q/z/1.65)*z*1.65;
    else d=star(q/z)*z;
    float f=max(mr.y,2./size.y);
    float m=1.-smoothstep(-f,f,d);
    c*=mInvert>.5?1.-m:m;
  }
  return c;
}`
