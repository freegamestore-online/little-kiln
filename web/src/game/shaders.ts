// WebGL 1 shaders, written for this game. One studio light setup is shared by every surface.

const COMMON = /* glsl */ `
precision highp float;
uniform vec3 uEye;
uniform float uNight;   // 0 day, 1 evening
uniform float uKiln;    // 0 studio, 1 inside the kiln
uniform float uTime;

float hash(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float noise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x), f.y), f.z);
}
float box(float x, float half_, float soft){ return 1. - smoothstep(half_-soft, half_+soft, abs(x)); }

const vec3 KEY = vec3(-.548,.507,.665);

// What a shiny surface sees: a warm room, a tall paned window on the left, a softer lamp on the right.
vec3 room(vec3 d, float rough){
  float up = d.y*.5+.5;
  vec3 c = mix(vec3(.20,.13,.09), vec3(.62,.55,.47), smoothstep(.1,.95,up));
  float soft = mix(.03,.5,rough);
  vec3 u = normalize(cross(vec3(0,1,0), KEY));
  vec3 v = cross(KEY,u);
  float z = max(dot(d,KEY), .001);
  vec2 p = vec2(dot(d,u), dot(d,v))/z;
  float win = box(p.x,.34,soft)*box(p.y,.5,soft)*smoothstep(0.,.25,z);
  float bars = max(box(p.x,.018,.012), box(p.y-.1,.018,.012));
  win *= 1. - bars*.8*(1.-smoothstep(.1,.35,rough));
  c += win*mix(vec3(2.5,2.4,2.2), vec3(1.0,1.15,1.6), uNight)*mix(1.,.5,rough);
  float lamp = pow(max(dot(d, normalize(vec3(.85,.25,.2))),0.), mix(60.,5.,rough));
  c += lamp*mix(vec3(.55,.42,.3), vec3(1.5,.95,.5), uNight)*mix(1.,.6,rough);
  vec3 hot = mix(vec3(.5,.1,.02), vec3(1.6,.55,.12), smoothstep(-.6,.5,-d.y+d.x*.2));
  return mix(c, hot, uKiln);
}

vec3 light(vec3 n, float ao){
  float k = max(dot(n,KEY)*.86+.14, 0.);
  float fill = max(dot(n, normalize(vec3(.8,.2,.55))), 0.);
  float sky = n.y*.5+.5;
  vec3 day = k*vec3(1.06,1.0,.9) + fill*vec3(.2,.17,.15) + ao*mix(vec3(.17,.125,.1), vec3(.33,.33,.34), sky);
  vec3 eve = k*vec3(.52,.58,.74) + fill*vec3(.86,.6,.36) + ao*mix(vec3(.13,.09,.07), vec3(.25,.24,.27), sky);
  vec3 kiln = ao*mix(vec3(1.05,.42,.12), vec3(.35,.12,.05), sky) + fill*vec3(.3,.1,.03);
  return mix(mix(day,eve,uNight), kiln, uKiln);
}

vec3 toScreen(vec3 c){
  c = max(c, 0.);
  c = mix(c, .82 + (1.-exp(-(c-.82)*2.4))*.18*1.0, step(.82,c)); // soft shoulder, true colours below it
  return pow(c, vec3(1./2.2));
}
vec3 lin(vec3 c){ return pow(max(c,0.), vec3(2.2)); }
`;

export const SURFACE_VERT = /* glsl */ `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec2 aUv;
attribute float aPart;
uniform mat4 uViewProj;
uniform float uSpin;
varying vec3 vPos;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec2 vUv;
varying float vPart;
void main(){
  float c = cos(uSpin), s = sin(uSpin);
  mat3 m = mat3(c,0.,s, 0.,1.,0., -s,0.,c);
  vPos = m*aPos;
  vLocal = aPos;
  vNormal = m*aNormal;
  vUv = aUv;
  vPart = aPart;
  gl_Position = uViewProj*vec4(vPos,1.);
}`;

export const POT_FRAG = `${COMMON}
varying vec3 vPos;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec2 vUv;
varying float vPart;
uniform sampler2D uPaint;
uniform sampler2D uMetal;
uniform vec3 uWet;
uniform vec3 uFired;
uniform float uDry;       // 0 wet on the wheel, 1 fired
uniform float uSpeckle;
uniform float uGloss;     // glaze shine
uniform float uGlazed;    // 0 while painting, 1 once finished
uniform float uCrackle;
uniform float uHeat;      // kiln glow
uniform float uTone;      // -1 underfired and pale, 1 overfired and dark
uniform vec4 uHandle;     // rgb, a = painted
uniform vec4 uInside;
uniform float uHandleMetal;
uniform float uInsideMetal;
uniform float uHeight;
uniform float uFinger;    // height being touched
uniform float uTouch;
uniform float uCursorV;

float cracks(vec2 p){
  vec2 g = floor(p), f = fract(p);
  float a = 8., b = 8.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 o = vec2(float(i),float(j));
    vec2 q = o + .5 + .42*sin(6.2831*vec2(hash(vec3(g+o,1.)), hash(vec3(g+o,2.)))) - f;
    float d = dot(q,q);
    if(d<a){ b=a; a=d; } else if(d<b){ b=d; }
  }
  return 1. - smoothstep(.0,.055, sqrt(b)-sqrt(a));
}

void main(){
  vec3 n = normalize(vNormal);
  vec3 view = normalize(uEye - vPos);
  float inner = step(.5,vPart)*(1.-step(1.5,vPart));
  float handle = step(1.5,vPart);

  // Clay: a little cloudy, with a spiral of throwing marks.
  float cloud = noise(vLocal*vec3(3.,5.,3.));
  float grain = noise(vLocal*46.);
  float ang = atan(vLocal.z, vLocal.x);
  float spiral = sin((vLocal.y*46. + ang) + cloud*1.5);
  float rings = (spiral*.5+.5)*(1.-handle);
  vec3 wet = lin(uWet)*(.86+.22*cloud+.08*rings);
  vec3 fired = lin(uFired)*(.9+.16*cloud+.06*grain);
  fired *= mix(vec3(1.), vec3(.62,.55,.52), max(uTone,0.)*.75);
  fired = mix(fired, fired*vec3(.96,1.02,1.06)+.05, max(-uTone,0.)*.8);
  float fleck = smoothstep(.79,.84, noise(vLocal*vec3(27.)+7.));
  fired = mix(fired, vec3(.10,.065,.045), fleck*uSpeckle*.8);
  vec3 clay = mix(wet, fired, uDry);

  // Paint
  vec4 px = texture2D(uPaint, vUv);
  float cover = px.a;
  vec3 paint = lin(px.rgb/max(px.a,.004));
  float metal = texture2D(uMetal, vUv).r*cover;
  float solid = max(handle, inner);
  vec4 plain = mix(uInside, uHandle, handle);
  cover = mix(cover, plain.a, solid);
  paint = mix(paint, lin(plain.rgb), solid);
  metal = mix(metal, mix(uInsideMetal,uHandleMetal,handle)*plain.a, solid);

  // Fine relief: throwing rings show through, paint sits slightly proud.
  float relief = cos(vLocal.y*46.+ang+cloud*1.5)*mix(.05,.026,uDry)*(1.-cover*.65)*(1.-handle);
  n = normalize(n + vec3(0.,relief,0.) + (grain-.5)*mix(.03,.07,uDry)*(1.-cover*.8));

  float crack = 0.;
  if(uCrackle>.01){
    vec2 q = vUv*vec2(26.,13.); if(solid>.5) q = vLocal.xy*7.+vLocal.zz*5.;
    q += (vec2(noise(vLocal*6.),noise(vLocal*6.+9.))-.5)*.9;
    crack = cracks(q)*uCrackle*uGlazed;
  }

  vec3 base = mix(clay, paint*(.95+.08*cloud), cover);
  base = mix(base, base*vec3(.34,.27,.22), crack*.75);

  // Occlusion: dark inside, dark where the pot meets the wheel.
  float depth = clamp((uHeight - vPos.y)/max(uHeight*.75,.4),0.,1.);
  float ao = mix(1., mix(.85,.16,depth), inner);
  ao *= mix(.45,1.,smoothstep(0.,.28,vPos.y));
  float shade = mix(1., mix(.95,.22,smoothstep(0.,.55,depth)), inner);

  float fres = pow(1.-max(dot(n,view),0.),5.);
  vec3 ref = reflect(-view,n);
  float shine = mix(mix(.55,0.,uDry), 1., 0.);
  float glaze = mix(cover*.25, max(cover,.45), uGlazed)*uGloss*uDry;
  glaze = max(glaze, shine*(.75+.25*cloud));
  float rough = mix(mix(.75,.1,uGloss*uGlazed), .32, 1.-uDry);
  vec3 col = base*light(n,ao)*shade;
  col += room(ref,rough)*(.035+.5*fres)*glaze*shade;
  col += room(ref,.95)*.02*shade;

  // Metals are nearly all reflection.
  vec3 tint = paint*1.15+.03;
  vec3 shiny = pow(tint,vec3(1.15))*(room(ref, mix(.36,.12,uGlazed*uGloss))*1.5 + light(n,ao)*.35)*mix(vec3(1.),vec3(1.25),fres)*mix(.3,1.,ao)*shade;
  col = mix(col, shiny, metal);

  // A soft band of light where a finger touches the clay.
  float band = exp(-pow((vPos.y-uFinger)*9.,2.))*uTouch*(1.-inner)*(1.-handle);
  col += band*vec3(.10,.08,.06);

  // Where a wrap-around band would land.
  float cur = (1.-smoothstep(.0,.004,abs((1.-vUv.y)-uCursorV)))*step(0.,uCursorV)*(1.-solid);
  col = mix(col, vec3(1.), cur*.6);

  // Glowing hot
  float flick = .9+.1*noise(vec3(vLocal.xz*3., vLocal.y*3.-uTime*1.5));
  vec3 ember = mix(vec3(.55,.03,.0), mix(vec3(1.35,.34,.03), vec3(1.7,1.05,.42), smoothstep(.62,1.,uHeat)), smoothstep(.15,.7,uHeat));
  col = mix(col, ember*flick*(.62+.5*pow(1.-max(dot(n,view),0.),1.6)+.18*max(-n.y,0.)+.12*n.x)*mix(1.,1.25,inner), smoothstep(.05,.75,uHeat)*.88);

  gl_FragColor = vec4(toScreen(col),1.);
}`;

export const WHEEL_FRAG = `${COMMON}
varying vec3 vPos;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec2 vUv;
varying float vPart;
uniform float uPotR;
uniform float uPotH;
uniform float uKind;   // 0 metal wheel head, 1 splash pan, 2 wooden stand
uniform float uMess;
uniform vec3 uWet;
void main(){
  vec3 n = normalize(vNormal);
  vec3 view = normalize(uEye - vPos);
  float r = length(vLocal.xz);
  vec3 ref = reflect(-view,n);
  float grain = noise(vec3(r*60., atan(vLocal.z,vLocal.x)*2., 1.));
  vec3 base; float spec; float rough;
  if(uKind < .5){
    float groove = smoothstep(.86,1.,sin(r*30.));
    base = vec3(.20,.195,.19)*(.8+.3*grain)*(1.-groove*.35);
    float sl = smoothstep(.45,.95, noise(vec3(r*5., atan(vLocal.z,vLocal.x)*1.3, 2.))*.75 + .55*(1.-smoothstep(uPotR,uPotR+.55,r)))*uMess;
    base = mix(base, lin(uWet)*.9, sl*.8);
    spec = .9; rough = .3;
  } else if(uKind < 1.5){
    base = vec3(.05,.115,.112)*(.92+.12*grain); spec = .3; rough = .45;
    float sl = smoothstep(.66,.8, noise(vLocal*vec3(7.,11.,7.)))*uMess*.7;
    base = mix(base, lin(uWet)*.9, sl*.7);
  } else {
    float w = noise(vec3(vLocal.x*2., vLocal.y*1.5, vLocal.z*16.));
    base = mix(vec3(.34,.19,.10), vec3(.50,.30,.165), w); spec = .1; rough = .7;
  }
  // The pot's shadow, falling away from the window.
  float ao = 1.;
  if(n.y > .5){
    float d = r - uPotR;
    ao = mix(.1,1.,smoothstep(-.06,.62,d));
    vec2 dir = normalize(vec2(-KEY.x,-KEY.z));
    float along = dot(vPos.xz,dir), side = abs(dot(vPos.xz,vec2(-dir.y,dir.x)));
    float len = uPotH*1.35;
    float sh = (1.-smoothstep(uPotR*.75,uPotR*1.25,side))*smoothstep(-.1,.2,along)*(1.-smoothstep(len*.8,len*1.1,along));
    ao *= 1.-.55*sh*(1.-uKiln);
  }
  vec3 col = base*light(n,ao)*mix(.55,1.,ao);
  float fres = pow(1.-max(dot(n,view),0.),5.);
  col += room(ref,rough)*(.05+.5*fres)*spec*ao;
  col = mix(col, base*vec3(2.2,.7,.2)*ao, uKiln*.6);
  gl_FragColor = vec4(toScreen(col),1.);
}`;

export const ROOM_VERT = /* glsl */ `
attribute vec2 aXy;
varying vec2 vXy;
void main(){ vXy = aXy; gl_Position = vec4(aXy,.9999,1.); }`;

export const ROOM_FRAG = `${COMMON}
varying vec2 vXy;
uniform float uAspect;
uniform float uTable;   // screen height of the table's back edge
uniform float uZoom;

float pot(vec2 p, vec3 s){ // soft jar silhouette: half width, height, neck
  float t = clamp(p.y/s.y,0.,1.);
  float w = s.x*(mix(1., s.z, smoothstep(.45,.85,t)) + .25*smoothstep(.86,1.,t)*(1.-s.z))*(.72+.38*sin(min(t*2.4,1.9)));
  float soft = .02;
  return (1.-smoothstep(w-soft,w+soft,abs(p.x)))*smoothstep(-soft,soft,p.y)*(1.-smoothstep(s.y-soft,s.y+soft,p.y));
}

void main(){
  vec2 p = vec2(vXy.x*uAspect, vXy.y);
  vec3 dayWall = mix(vec3(.30,.205,.145), vec3(.56,.43,.315), smoothstep(-.9,1.,p.y - p.x*.35));
  vec3 eveWall = mix(vec3(.018,.015,.022), vec3(.085,.056,.043), smoothstep(-1.4,1.2,p.x*.7 - p.y*.35));
  vec3 wall = mix(dayWall, eveWall, uNight);
  wall *= .96+.07*noise(vec3(p*3.,1.));

  // Slanted window light on the wall
  vec2 q = vec2(p.x + p.y*.38 + .10, p.y - .18);
  float patch_ = box(q.x,.62,.07)*box(q.y,.60,.07);
  patch_ *= 1. - .8*max(box(q.x,.03,.03), box(q.y,.03,.03));
  wall += patch_*mix(vec3(.24,.20,.13), vec3(.012,.018,.036), uNight);

  // Out-of-focus shelf of pots
  float sy = .60;
  float board = box(p.y-sy+.03,.022,.014);
  vec3 wood = mix(vec3(.20,.105,.055), vec3(.035,.02,.014), uNight);
  wall *= 1.-.22*smoothstep(-.16,.0,p.y-sy)*(1.-step(sy-.03,p.y));
  for(int i=0;i<7;i++){
    float f = float(i);
    float x = (f-3.)*.42 + .07*sin(f*5.1);
    vec3 s = vec3(.085+.035*sin(f*2.3+1.), .17+.075*cos(f*3.7), .5+.4*sin(f*1.9));
    float m = pot(vec2(p.x-x, p.y-sy), s);
    vec3 c = mod(f,3.)<.5 ? vec3(.42,.16,.08) : (mod(f,3.)<1.5 ? vec3(.10,.20,.23) : vec3(.62,.50,.36));
    c *= .82+.35*smoothstep(.1,-.1,p.x-x);
    wall = mix(wall, mix(mix(c,dayWall,.25), c*.12+.006, uNight), m*.9);
  }
  wall = mix(wall, wood, board);

  // Table
  float edge = smoothstep(uTable+.012, uTable-.012, p.y);
  float d = max(uTable - p.y, 0.);
  float g = noise(vec3(p.x*2.2/(d*.9+.5), d*26., 3.));
  vec3 table = mix(vec3(.17,.082,.04), vec3(.29,.155,.08), g)*(1.05-.35*d);
  table = mix(table, table*vec3(.20,.17,.19)+vec3(.02,.01,.0)*smoothstep(-.5,1.,p.x), uNight);
  table *= .55+.45*smoothstep(.15,1.05, length(vec2(p.x*.8, (p.y-uTable+.35)*1.7)));
  vec3 col = mix(wall, table, edge);
  col *= 1.-.16*dot(vXy,vXy)*.5;

  if(uKiln>.001){
    // Brick arch lit from below
    vec2 b = vec2(p.x*5.2, p.y*8.5);
    b.x += .5*mod(floor(b.y),2.);
    vec2 f = fract(b);
    float mortar = max(smoothstep(.07,.02,f.x)+smoothstep(.93,.98,f.x), smoothstep(.12,.04,f.y)+smoothstep(.88,.96,f.y));
    float tone = hash(vec3(floor(b),4.));
    float flick = .85 + .15*noise(vec3(p*1.5, uTime*2.6)) + .08*sin(uTime*7.);
    float glow = exp(-1.15*(p.y+1.05))*flick;
    vec3 brick = mix(vec3(.30,.10,.05), vec3(.46,.17,.08), tone)*(1.-.55*clamp(mortar,0.,1.));
    vec3 k = brick*(.25+1.7*glow) + vec3(1.2,.38,.06)*pow(max(glow-.18,0.),1.6)*.55;
    // flames
    float fl = noise(vec3(p.x*3.6, p.y*1.9-uTime*1.9, uTime*.55))*.65 + noise(vec3(p.x*8., p.y*4.-uTime*3.4, 5.))*.35;
    float hgt = 1.9*fl - (p.y+1.15);
    k += mix(vec3(1.2,.24,.02), vec3(1.5,.95,.3), smoothstep(.1,.7,hgt))*smoothstep(0.,.5,hgt)*.95;
    // sparks
    for(int i=0;i<10;i++){
      float s = float(i);
      float t = fract(uTime*(.13+.05*hash(vec3(s,1.,1.))) + hash(vec3(s,2.,3.)));
      vec2 sp = vec2((hash(vec3(s,4.,floor(uTime*.13)))-.5)*2.*uAspect + .08*sin(t*9.+s), -1.+2.1*t);
      k += vec3(1.6,.7,.15)*smoothstep(.014,.0,length(p-sp))*(1.-t);
    }
    float mouth = length(vec2(p.x/uAspect, (p.y+.25)*.72));
    k *= 1.-.5*smoothstep(.7,1.15,mouth);
    col = mix(col, k, uKiln);
  }
  gl_FragColor = vec4(toScreen(col),1.);
}`;
