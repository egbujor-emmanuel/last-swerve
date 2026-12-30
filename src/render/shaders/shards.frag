uniform float metal, t;
varying vec3 w, N;
void main() {
  vec3 n = normalize(N);
  vec3 c = metal>.5 ? haze(vec3(.05, .055, .06)*(SUNLIGHT*max(dot(n, sun), 0.)+vec3(.3, .35, .5))+vec3(2.6, .5, .07)*exp(-t*5.)*smoothstep(.3, .9, texture2D(softMap, w.xy/40.).r), w) : stone(w, n, .9);
  gl_FragColor = vec4(c, 1.);
}
