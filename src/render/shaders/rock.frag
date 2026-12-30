varying vec3 w, N;
varying float a;
void main() {
  vec3 n = normalize(N);
  if (!gl_FrontFacing)n = -n;
  gl_FragColor = vec4(stone(w, n, a), 1.);
}
