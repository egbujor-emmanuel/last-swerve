varying vec3 d;
// a few hundred points that stay where they are
float starsAt(vec3 v) {
  vec3 p = v*170., cell = floor(p);
  vec3 r = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6))))*43758.5453);
  float near = length(fract(p)-.3-.4*r);
  return step(.985, r.x)*smoothstep(.24, .02, near)*(.35+1.4*r.y)*(.8+.2*sin(time*2.+r.z*40.));
}
void main() {
  vec3 v = normalize(d);
  vec3 c = sky(v);
  float g = max(dot(v, sun), 0.);
  if (v.y>.015) {
    vec2 u = v.xz/(v.y+.13);
    float a = texture2D(softMap, u*.10+time*.0006).r, b = texture2D(softMap, u*.31-time*.0011).r, k = smoothstep(mix(.30, .50, mood), mix(.62, .78, mood), a*.72+b*.36);
    vec3 lit = mix(mix(vec3(.050, .052, .065), vec3(.42, .29, .22), smoothstep(.70, .42, a*.6+b*.5)), mix(vec3(.30, .27, .34), vec3(1.5, 1.02, .74), smoothstep(.72, .45, a*.6+b*.5)), mood);
    lit += vec3(1.6, .8, .35)*pow(g, 8.)*(.5+.5*mood);
    lit = mix(lit, sky(v)*1.25+vec3(.10, .05, .05), lift);
    c = mix(c, lit, k*smoothstep(.015, .16, v.y)*mix(.95, .82, mood));
  }
  c += vec3(30., 20., 11.)*air*smoothstep(.99935, .9997, g);
  if (stars>0.)c += vec3(.8, .9, 1.1)*starsAt(v)*stars*smoothstep(.02, .3, v.y);
  gl_FragColor = vec4(c, 1.);
}
