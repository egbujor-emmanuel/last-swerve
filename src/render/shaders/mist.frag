varying vec2 u;
varying vec4 q;
varying vec3 w;
varying float l;
void main() {
  float r = length(u);
  if (r>1.)discard;
  vec4 t = texture2D(softMap, u*.30+q.x*.4), t2 = texture2D(softMap, u*.9+q.x);
  float a = smoothstep(0., .62, 1.-r+(t.r-.5)*1.7+(t2.r-.5)*.9-.16)*smoothstep(1., .75, r)*q.z*l;
  if (a<.008)discard;
  float g = pow(max(dot(normalize(w-cameraPosition), sun), 0.), 4.);
  float sh = .45+.55*sunVisible(w, 60.);
  float top = mix(1., smoothstep(-.35, .95, u.y+(t.r-.5)*1.9), lift);
  vec3 c = mix(vec3(.10, .09, .09), vec3(.80, .78, .77), q.y)*mix(vec3(.55, .55, .68)+sunlight*(.22+.30*g)*sh, vec3(.115, .125, .235)+sunlight*vec3(.25, .15625, .111628)*(.20+1.15*g)*top*top+stars*mix(vec3(-.085, -.07, -.09), vec3(.10, .27, .56), top*top), lift)+burstLight(w, vec3(0., 1., 0.))*.10;
  c = haze(c, w);
  c = mix(c, vec3(7., 2.6, .7), q.w);
  gl_FragColor = vec4(c*a, a*(1.-q.w*.9));
}
