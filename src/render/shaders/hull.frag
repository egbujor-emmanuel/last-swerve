varying vec3 w, N, l;
varying vec4 c;
void main() {
  vec3 v = normalize(w-cameraPosition), n = normalize(N);
  if (dot(n, v)>0.)n = -n;
  if (c.a>1.5) {
    gl_FragColor = vec4(c.rgb*(1.8+.3*sin(time*60.)), 1.);
    return;
  }
  vec2 q = l.xz;
  vec2 g = abs(fract(q*vec2(.55, .42)+vec2(.5, .1))-.5);
  float line = smoothstep(.0, .022, min(g.x, g.y));
  float grime = texture2D(rockMap, l.xz/11.+l.y*.1).a;
  vec3 a = c.rgb*(.72+.5*grime)*mix(.62, 1., line);
  float sh = sunVisible(w+n*.35, distance(w, cameraPosition));
  vec3 r = reflect(v, n);
  vec3 env = mix(vec3(.20, .10, .06), sky(vec3(r.x, abs(r.y), r.z)), smoothstep(-.12, .22, r.y));
  float F = .04+.96*pow(1.-max(dot(-v, n), 0.), 5.);
  float gl = mix(.10, .55, c.a);
  float nl = max(dot(n, sun), 0.)*sh;
  float sp = pow(max(dot(r, sun), 0.), mix(18., 150., c.a))*sh;
  vec3 k = a*(sunlight*nl+vec3(.34, .40, .54)*(n.y*.5+.6)+vec3(.34, .20, .13)*(.5-.5*n.y)+burstLight(w, n))+env*mix(F*.6, gl, .35+.4*c.a)*.55+sunlight*sp*(.25+c.a*1.1);
  gl_FragColor = vec4(haze(k, w), 1.);
}
