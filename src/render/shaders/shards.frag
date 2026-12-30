uniform float metal, t;
uniform vec3 o;
varying vec3 w, N;
void main() {
  vec3 n = normalize(N);
  vec3 c;
  if (metal>1.5) {
    // plates of the gate: cold steel with seams, red hot only near the blast
    vec2 g = abs(fract(vec2(w.x+w.z, w.y)/9.)-.5);
    vec3 steel = vec3(.15, .16, .18)*mix(.45, 1., smoothstep(.0, .05, min(g.x, g.y)))*(.7+.6*texture2D(rockMap, w.xy/23.).a);
    float hot = exp(-distance(w, burst.xyz)*.035)*exp(-t*2.2);
    c = haze(steel*(sunlight*max(dot(n, sun), 0.)+vec3(.42, .5, .66)*(n.y*.4+.7)+burstLight(w, n)*.6)+vec3(3.2, .75, .12)*hot, w);
  }
  else if (metal>.5)c = haze(vec3(.05, .055, .06)*(sunlight*max(dot(n, sun), 0.)+vec3(.3, .35, .5))+vec3(2.6, .5, .07)*exp(-t*5.)*smoothstep(.3, .9, texture2D(softMap, w.xy/40.).r), w);
  else c = stone(w, n, .9);
  gl_FragColor = vec4(c, 1.);
}
