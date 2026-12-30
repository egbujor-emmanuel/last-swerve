attribute vec4 pa, pb;
varying vec2 u;
varying float f, l;
void main() {
  vec4 m = viewMatrix*vec4(pa.xyz, 1.);
  float c = cos(pb.y), s = sin(pb.y);
  u = position.xy;
  f = pb.x*63.;
  m.xy += mat2(c, s, -s, c)*position.xy*pa.w;
  m.z += pa.w*.25;
  l = smoothstep(8., 70., -m.z);
  gl_Position = projectionMatrix*m;
}
