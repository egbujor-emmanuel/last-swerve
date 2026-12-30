uniform sampler2D tx;
varying vec2 u;
varying float f, l;
vec4 c(float i) {
  vec2 q = vec2(mod(i, 8.), floor(i/8.));
  return texture2D(tx, (q+(u*.485+.5))/8.);
}

void main() {
  float i = floor(f);
  gl_FragColor = mix(c(i), c(min(63., i+1.)), f-i)*l;
}
