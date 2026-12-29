// Both renderers run these functions on the original world-space geometry.
// contact: paws xyz and weight. household: dinner left, drinking, TV, blinds.
// daylight: strength, sunset, rain, lamps.
export function response(name, d) {
  if (name === 'kibble') return 'DINNER';
  if (name === 'water') return 'BOWL';
  if (name === 'screen') return 'TELEVISION';
  if (name.startsWith('blind')) return 'SHADE_CLOTH';
  if (d.leafy) return 'FOLIAGE';
  if (d.sheen || ['cream', 'pinkblanket', 'bluefur', 'greythrow'].includes(name)) return 'PADDED';
  if (['asphalt', 'aggregate', 'concrete', 'kerb'].includes(name)) return 'PAVEMENT';
  return '';
}
export const effects = /* glsl */ `
float softShadow(vec3 p, vec4 a,vec4 b) {
  if(abs(p.y)>.02) return 1.;
  float v=smoothstep(.07,.235,length(p.xz-a.xy));
  float s=smoothstep(.06,.32,length(p.xz-a.zw));
  float c=smoothstep(.09,.24,length(p.xz-b.xy));
  float ball=smoothstep(.012,.055,length(p.xz-b.zw));
  return .38+.62*min(min(v,s),min(c,ball));
}
vec3 reactAt(vec3 p, vec2 coords, vec4 dog, vec4 home, float seconds) {
#ifdef PADDED
  vec3 q = (p - dog.xyz) * vec3(3.7, 7., 3.7);
  p.y -= .026 * dog.w * max(0., 1. - dot(q,q));
#endif
#ifdef FOLIAGE
  vec3 gap = p - dog.xyz - vec3(0.,.2,0.);
  p.xz += gap.xz * .55 * (1. - smoothstep(.12,.43,length(gap)));
  p.x += .012 * sin(2.1*seconds + p.z*3. + p.y*4.) * smoothstep(.1,1.3,p.y);
#endif
#ifdef DINNER
  // Each pellet sinks below the steel base as the leading edge moves across the bowl.
  p.y -= .065 * smoothstep(home.x-.035,home.x+.035,(p.x+3.81)*5.+.5);
#endif
#ifdef BOWL
  if(p.y < .08) p.y += home.y * .002 * sin(19.*seconds + p.x*43.);
#endif
#ifdef SHADE_CLOTH
  float drop = max(0.,-coords.y*.27);
  p.y += drop * home.w * .76;
  p.z += drop * .004 * sin(2.*seconds + p.x*5.);
#endif
  return p;
}
vec3 roomGlow(vec3 p, vec3 al, vec4 sky, vec4 home, float seconds) {
  vec3 glow = vec3(0.);
  if(sky.w > .001 && p.y >= -.01 && abs(p.x)<5.55 && p.z > -10.4 && p.z < 6.9) {
    vec3 d = vec3(mod(p.xz+vec2(2.,1.),vec2(3.5,4.))-vec2(1.75,2.),mod(p.y,3.)-1.9);
    glow = sky.w * al * vec3(1.,.54,.24) * (1.7/(.65+dot(d,d)));
  }
#ifdef BOWL
  if(p.y < .08) {
    float radius = length(p.xz - vec2(-3.5315,-3.8164));
    glow += vec3(.45,.65,.8)*home.y*pow(.5+.5*cos(270.*radius-16.*seconds),8.)*(1.-smoothstep(.04,.08,radius));
  }
#endif
#ifdef TELEVISION
  if(home.z>.5 && abs(p.z-3.143)<.018 && abs(p.x-3.556)<.952 && abs(p.y-1.16)<.54) {
    vec2 uv = vec2(3.556-p.x,p.y-1.16);
    float sea = uv.y+.12 + .008*sin(uv.x*8.+seconds);
    float sun = length(uv-vec2(.32,.055));
    glow = mix(vec3(1.,.37,.12),vec3(.05,.22,.6),smoothstep(-.12,.46,uv.y));
    glow += vec3(2.,1.6,.7)*(1.-smoothstep(.08,.09,sun));
    if(sea<0.) {
      float wave=sin(uv.y*162.+seconds*2.+sin(uv.x*20.+seconds));
      glow=vec3(.025,.12,.23)+vec3(.85,.34,.09)*max(0.,wave)*exp(-abs(uv.x-.32)*9.);
    }
  }
#endif
  return glow;
}
`;
