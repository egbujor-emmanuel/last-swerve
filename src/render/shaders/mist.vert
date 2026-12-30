attribute vec4 pa, pb;
varying vec2 u;
varying vec4 q;
varying vec3 w;
varying float l;
void main() {
  vec4 m = viewMatrix*vec4(pa.xyz, 1.);
  w = pa.xyz;
  float c = cos(pb.x), s = sin(pb.x);
  u = position.xy;
  q = pb;
  m.xy += mat2(c, s, -s, c)*position.xy*pa.w;
  l = smoothstep(7., 34., -m.z);
  gl_Position = projectionMatrix*m;
}
