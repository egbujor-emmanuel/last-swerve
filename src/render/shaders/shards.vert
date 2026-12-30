attribute vec3 cen;
attribute float rn;
uniform vec3 o, sz, imp;
uniform float hd, t;
varying vec3 w, N;
vec3 rt(vec3 p, vec3 k, float a) {
  return p*cos(a)+cross(k, p)*sin(a)+k*dot(k, p)*(1.-cos(a));
}

void main() {
  vec3 k = normalize(vec3(sin(rn*91.), cos(rn*57.), sin(rn*33.+1.)));
  float a = t*(1.+rn*4.5);
  float c = cos(hd), s = sin(hd);
  mat3 H = mat3(c, 0., s, 0., 1., 0., -s, 0., c);
  vec3 p = rt(H*(position*sz), k, a);
  vec3 e = H*(cen*sz);
  float d = max(0., t-(.5-cen.y*.5)*.22);
  vec3 v = normalize(e+.001)*(14.+rn*34.)+imp*(.35+fract(rn*7.3)*.9)+vec3(0., 14.+rn*22., 0.);
  vec3 at = o+e+v*d-vec3(0., 46., 0.)*d*d;
  // a big piece shrinks as it comes close, so that it never covers the player's view
  float big = min(60., 2.2*max(sz.x, max(sz.y, sz.z)));
  w = at+p*smoothstep(.2*big, big, distance(at, cameraPosition));
  N = rt(H*normalize(normal/sz), k, a);
  gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
}
