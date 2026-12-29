// Ground-truth style ambient occlusion from the depth buffer: the soft darkening where things touch.
// Half resolution, then a depth-aware upsample. Charlie's coat writes alpha 0 and is left alone (it has its own
// shading).
import * as THREE from 'three';
import { T } from './tier.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class AOPass extends Pass {
  constructor(cam) {
    super();
    this.cam = cam;
    this.rt = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      format: THREE.RGFormat,
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.rb = this.rt.clone();
    const u = (this.u = {
      tB: { value: this.rb.texture },
      tD: { value: null },
      tC: { value: null },
      tA: { value: this.rt.texture },
      uNF: { value: new THREE.Vector2() },
      uP: { value: new THREE.Vector4() },
      uPx: { value: new THREE.Vector2() },
      uR: { value: 0.32 },
      uK: { value: 1.4 },
      uShow: { value: 0 },
      uSoft: { value: 0.00062 },
      uPhoto: { value: 0 },
      uBox: { value: new THREE.Vector4(0, 0, 0, 1) },
    });
    const head = `
      varying vec2 vUv;
      uniform highp sampler2D tD;
      uniform vec2 uNF, uPx;
      uniform vec4 uP;
      float lin(float d) {
        return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x));
      }
    `;
    this.ao = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: VS,
        depthTest: false,
        depthWrite: false,
        fragmentShader:
          head +
          `
            uniform float uR;
            vec3 T(ivec2 i) {
              i = clamp(i, ivec2(0), textureSize(tD, 0) - 1);
              float z = lin(texelFetch(tD, i, 0).x);
              return vec3(((vec2(i) + .5) * uPx * 2. - 1.) * uP.xy * z, z);
            }  // rebuilt from the exact texel read, or flat walls shade themselves in stripes
            vec3 P(vec2 v) {
              return T(ivec2(floor(v / uPx)));
            }
            void main() {
              ivec2 I = ivec2(gl_FragCoord.xy) * 2;
              vec2 c = (vec2(I) + .5) * uPx;
              vec3 p = T(I);
              if (p.z > 40.) {
                gl_FragColor = vec4(1., p.z, 0., 1.);
                return;
              }
              vec3 l = p - T(I - ivec2(1, 0)), r = T(I + ivec2(1, 0)) - p, b = p - T(I - ivec2(0, 1)),
                   t = T(I + ivec2(0, 1)) - p;
              vec3 dx = abs(l.z) < abs(r.z) ? l : r, dy = abs(b.z) < abs(t.z) ? b : t;
              vec3 n = normalize(cross(dy, dx));
              vec3 V = normalize(-p);
              if (dot(n, V) < 0.) n = -n;
              float rad = min(uR * uP.w / p.z, .22);
              ivec2 J = ivec2(gl_FragCoord.xy) & 3;
              float
                  n0 = (float(((J.x + J.y) & 3) * 4 + (J.x & 3)) + .5) / 16.,
                  n1 = (float(((J.y - J.x) & 3) * 4 + ((J.y * 3 + J.x) & 3)) + .5) / 16.,
                  a = 0.;  // a 4x4 tile, so the 4x4 blur below averages every direction exactly once and leaves no stripes
              for (int i = 0; i < ${T.ao[0]}; i++) {
                float ph = (float(i) + n0) * ${(Math.PI / T.ao[0]).toFixed(7)};
                vec2 d = vec2(cos(ph), sin(ph));
                vec2 h = vec2(-1.);
                float e;
                vec3 D = vec3(d, 0.), ax = normalize(cross(D, V)), T = cross(V, ax), pn = n - ax * dot(n, ax);
                float pl = max(length(pn), 1e-4);
                float g = sign(dot(pn, T)) * acos(clamp(dot(pn, V) / pl, -1., 1.));
                for (int s = 0; s < ${T.ao[1]}; s++) {
                  float k = (float(s) + n1) / ${T.ao[1]}.;
                  k = k * k + .012;
                  vec2 o = d * rad * k * vec2(1. / uP.z, 1.);
                  vec3 q = P(c + o) - p;
                  float L = length(q), w = clamp(1. - L / uR, 0., 1.) * smoothstep(.03, .15, dot(q, n) / max(L, 1e-5));
                  e = mix(-1., dot(q, V) / max(L, 1e-5), smoothstep(0., .5, w));
                  h.x = e > h.x ? e : mix(h.x, e, .45);  // once a thin leaf is passed, the light behind it counts again
                  q = P(c - o) - p;
                  L = length(q);
                  w = clamp(1. - L / uR, 0., 1.) * smoothstep(.03, .15, dot(q, n) / max(L, 1e-5));
                  e = mix(-1., dot(q, V) / max(L, 1e-5), smoothstep(0., .5, w));
                  h.y = e > h.y ? e : mix(h.y, e, .45);
                }
                float h0 = -acos(clamp(h.y, -1., 1.)), h1 = acos(clamp(h.x, -1., 1.));
                h0 = g + max(h0 - g, -1.5708);
                h1 = g + min(h1 - g, 1.5708);
                float cg = cos(g), sg = sin(g);
                a += pl * .25 * ((cg + 2. * h0 * sg - cos(2. * h0 - g)) + (cg + 2. * h1 * sg - cos(2. * h1 - g)));
              }
              gl_FragColor = vec4(clamp(a / ${T.ao[0]}., 0., 1.), p.z, 0., 1.);
            }
          `,
      }),
    );
    // smooth at half resolution (depth-aware), then a cheap 4-tap upsample
    this.blur = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: VS,
        depthTest: false,
        depthWrite: false,
        fragmentShader:
          head +
          `
            uniform sampler2D tA;
            void main() {
              ivec2 I = ivec2(gl_FragCoord.xy), M = textureSize(tA, 0) - 1;
              float z = texelFetch(tA, I, 0).y, a = 0., w = 1e-4;
              for (int j = -2; j < 2; j++)
                for (int i = -2; i < 2; i++) {
                  vec2 s = texelFetch(tA, clamp(I + ivec2(i, j), ivec2(0), M), 0).xy;
                  float k = exp(-abs(s.y - z) / (z * .012 + .002));
                  a += s.x * k;
                  w += k;
                }
              gl_FragColor = vec4(a / w, z, 0., 1.);
            }
          `,
      }),
    );
    this.mix = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: VS,
        depthTest: false,
        depthWrite: false,
        fragmentShader:
          head +
          `
            uniform sampler2D tC, tB;
            uniform float uK, uShow, uSoft, uPhoto;
            uniform vec4 uBox;
            // Fur is softened a touch: single hairs melt into locks, and fine tips fade into whatever is behind them. Eyes,
            // nose, collar and tag lie at the same depth as the fur but are not fur, so they are left out and stay crisp.
            // uBox keeps the work to the part of the screen Charlie is in. A pixel that is only part hair can report the
            // depth of either side, so everything is compared with the nearest hair around it, never with its own depth.
            vec4 fur(vec4 c, float z) {
              float me = 1. - clamp(c.a, 0., 1.),
                    R = clamp(uSoft * uP.w / (min(z, uBox.w) * uPx.y), .9, 3.2) * mix(1.5, 1., me);
              vec4 q[14];
              float d[14];
              float zf = me > .05 ? z : 1e3, cover = me;
              for (int i = 0; i < 14; i++) {
                float r = sqrt((float(i) + .7) / 14.), an = float(i) * 2.39996;
                vec2 v = vUv + vec2(cos(an), sin(an)) * r * R * uPx;
                q[i] = textureLod(tC, v, 0.);
                d[i] = lin(textureLod(tD, v, 0.).x);
                float f = 1. - clamp(q[i].a, 0., 1.);
                cover += f;
                if (f > .05) zf = min(zf, d[i]);
              }
              if (cover < .05) return c;
              float hard = me < .05 && z < zf + .02 ? smoothstep(7.5, 11., cover) : 1.,
                    lone = 1. - smoothstep(3., 7., cover);  // eyes, nose and tag keep their edge; a stray speck of collar
                                                            // between hairs, or a stray hair across the tag, melts away
              vec4 s = sqrt(max(c, 0.));
              float w = 1.;
              for (int i = 0; i < 14; i++) {
                float r2 = (float(i) + .7) / 14.,
                      k = (q[i].a < .95 ? 1. : max(smoothstep(.02, .05, d[i] - zf), lone)) * exp(-1.4 * r2);
                s += sqrt(max(q[i], 0.)) * k;
                w += k;
              }  // averaged the way the eye sees it, so white tips stay thin on a dark floor
              s /= w;
              s *= s;
              c = mix(c, s, clamp(cover * .35 + me, 0., 1.) * hard);
              c.a *= 1. - smoothstep(0., 1.2, cover);
              return c;
            }  // the contact shading is too coarse to follow single hairs, so it stops just short of them
            void main() {
              vec4 c = texture2D(tC, vUv);
              float z = lin(texture2D(tD, vUv).x), a = 0., w = 1e-4;
              if (all(lessThan(abs(vUv - uBox.xy), vec2(uBox.z / uP.z, uBox.z)))) c = fur(c, z);
              if(uPhoto>.5 && z > uBox.w+.35){
                float radius=smoothstep(.35,2.6,z-uBox.w)*.005;
                vec3 sum=c.rgb;
                float count=1.;
                for(int j=1;j<=12;j++){
                  float a=float(j)*2.4;
                  vec2 uv=clamp(vUv+radius*sqrt(float(j)/12.)*vec2(cos(a)/uP.z,sin(a)),.001,.999);
                  if(lin(texture2D(tD,uv).x)>uBox.w+.3){sum+=texture2D(tC,uv).rgb;count+=1.;}
                }
                c.rgb=sum/count;
              }
              ivec2 M = textureSize(tB, 0) - 1;
              vec2 g = gl_FragCoord.xy * .5 - .5;
              ivec2 G = ivec2(floor(g));
              vec2 f = fract(g);
              for (int j = 0; j < 2; j++)
                for (int i = 0; i < 2; i++) {
                  vec2 s = texelFetch(tB, clamp(G + ivec2(i, j), ivec2(0), M), 0).xy;
                  float k = (exp(-abs(s.y - z) / (z * .012 + .002)) + 1e-3) * (i == 0 ? 1. - f.x : f.x) *
                            (j == 0 ? 1. - f.y : f.y);
                  a += s.x * k;
                  w += k;
                }
              a = w > 2e-4 ? a / w : 1.;
              a = pow(a, uK);
              float l = dot(c.rgb, vec3(.3, .59, .11));
              vec3 m = mix(vec3(1.), mix(vec3(a), vec3(1.), clamp(c.rgb / (l * 3. + .02), 0., 1.) * (1. - a) * a * .9),
                           clamp(c.a, 0., 1.));
              m = mix(m, vec3(1.), smoothstep(3., 8., l));
              gl_FragColor = vec4(uShow > .5 ? m : c.rgb * m, 1.);
            }
          `,
      }),
    );
  }
  setSize(w, h) {
    for (const t of [this.rt, this.rb]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.u.uPx.value.set(1 / w, 1 / h);
  }
  render(r, write, read) {
    const c = this.cam,
      u = this.u,
      t = Math.tan((c.fov * Math.PI) / 360);
    u.tD.value = read.depthTexture;
    u.tC.value = read.texture;
    u.uNF.value.set(c.near, c.far);
    u.uP.value.set(t * c.aspect, t, c.aspect, 0.5 / t);
    r.setRenderTarget(this.rt);
    this.ao.render(r);
    r.setRenderTarget(this.rb);
    this.blur.render(r);
    r.setRenderTarget(this.renderToScreen ? null : write);
    this.mix.render(r);
  }
}
