uniform sampler2D c, g;
uniform vec2 px;
uniform float sp, fl, wh, gray, mood;
varying vec2 u;
vec3 tm(vec3 x) {
  x *= mix(.66, .90, mood);
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.);
}

vec3 S(vec2 q) {
  return tm(texture2D(c, q).rgb);
}

float L(vec3 a) {
  return dot(a, vec3(.3, .59, .11));
}

void main() {
  vec2 e = u-.5;
  float r = dot(e, e);
  vec3 m = S(u);
  vec3 a = S(u+px*vec2(-.7, -.7)), b = S(u+px*vec2(.7, -.7)), k = S(u+px*vec2(-.7, .7)), d = S(u+px*vec2(.7, .7));
  vec2 dir = vec2(-((L(a)+L(b))-(L(k)+L(d))), (L(a)+L(k))-(L(b)+L(d)));
  float mn = min(L(m), min(min(L(a), L(b)), min(L(k), L(d)))), mx = max(L(m), max(max(L(a), L(b)), max(L(k), L(d))));
  if (mx-mn>.07) {
    dir = clamp(dir/(min(abs(dir.x), abs(dir.y))+.02), -3., 3.)*px;
    m = .5*(S(u+dir*.17)+S(u-dir*.17));
  }
  else m += (m-(a+b+k+d)*.25)*.55;
  float s = sp*smoothstep(.13, .50, r)*.55;
  if (s>.002) {
    vec3 z = m;
    for (int i = 1;i<6;i++)z += S(u-e*s*float(i)*.028);
    m = mix(m, z/6., .9);
  }
  vec2 gx = px*5.;
  vec3 gr = (texture2D(g, u+gx*vec2(.5, 1.))+texture2D(g, u+gx*vec2(-1., .5))+texture2D(g, u+gx*vec2(-.5, -1.))+texture2D(g, u+gx*vec2(1., -.5))).rgb*.25;
  m = clamp(m, 0., 1.);
  m += clamp(gr, 0., 1.)*(1.-m)*.85;
  m = clamp(mix(vec3(L(m)), m, 1.12-gray), 0., 1.);
  m = mix(m, m*m*(3.-2.*m), .45);
  m *= 1.-r*.95;
  m += vec3(1., .72, .42)*fl;
  m = mix(m, vec3(1., .97, .92), wh);
  gl_FragColor = vec4(pow(m, vec3(1./2.2)), 1.);
}
