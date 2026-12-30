precision highp sampler2DShadow;
uniform vec3 sun;
uniform float time, lift, mood, stars;
uniform vec4 jet;
uniform sampler2D rockMap, softMap;
uniform sampler2DShadow shadowNear, shadowFar;
uniform mat4 nearMatrix, farMatrix;
uniform vec4 burst;
// each level has its own light: the colour of the sun, and of the air
uniform vec3 sunlight, air;
vec3 sky(vec3 d) {
  float g = max(dot(d, sun), 0.), h = max(d.y, 0.);
  vec3 c = mix(vec3(.80, .52, .36), vec3(.16, .29, .56), smoothstep(0., .34, h));
  c = mix(c, vec3(.035, .10, .30), smoothstep(.25, 1., h));
  vec3 s = mix(vec3(.40, .27, .205), vec3(.145, .150, .185), smoothstep(0., .30, h));
  s = mix(s, vec3(.035, .045, .07), smoothstep(.2, .9, h));
  c = mix(s, c, mood);
  c += vec3(1., .50, .19)*(pow(g, 5.)*.40+pow(g, 40.)*1.1)*(.62+.38*mood);
  // above the clouds: an orange band on the horizon under a deep evening blue
  vec3 evening = mix(mix(vec3(.92, .37, .14), vec3(.70, .66, .40), stars), mix(vec3(.30, .19, .30), vec3(.22, .24, .20), stars), smoothstep(0., .16, h));
  evening = mix(evening, vec3(.030, .060, .185), smoothstep(.10, .46, h));
  evening += vec3(1., .46, .15)*(pow(g, 9.)*.34*(1.-.7*stars)+pow(g, 90.)*1.5);
  return mix(c, evening, lift)*air;
}

float sunVisible(vec3 p, float d) {
  float o = .55;
  vec4 a = nearMatrix*vec4(p, 1.);
  vec3 q = a.xyz*.5+.5;
  if (all(greaterThan(q.xy, vec2(.01))) && all(lessThan(q.xy, vec2(.99))) && q.z<1.) {
    float e = .7/1024.;
    o = .25*(texture(shadowNear, vec3(q.xy+vec2(-e, -e), q.z-.0011))+texture(shadowNear, vec3(q.xy+vec2(e, -e), q.z-.0011))+texture(shadowNear, vec3(q.xy+vec2(-e, e), q.z-.0011))+texture(shadowNear, vec3(q.xy+vec2(e, e), q.z-.0011)));
  }
  else {
    a = farMatrix*vec4(p, 1.);
    q = a.xyz*.5+.5;
    if (all(greaterThan(q.xy, vec2(.01))) && all(lessThan(q.xy, vec2(.99))) && q.z<1.)o = .5*(texture(shadowFar, vec3(q.xy+.0004, q.z-.0024))+texture(shadowFar, vec3(q.xy-.0004, q.z-.0024)));
  }
  return o;
}

vec3 haze(vec3 c, vec3 p) {
  vec3 v = p-cameraPosition;
  float d = length(v);
  v /= d;
  float g = max(dot(v, sun), 0.);
  vec3 f = mix(mix(vec3(.135, .115, .12), vec3(.62, .36, .21), pow(g, 3.)), mix(vec3(.30, .27, .33), vec3(1.25, .72, .40), pow(g, 3.)), mood);
  float k = 1.-exp(-d*.00046-d*d*3.6e-7);
  k = max(k, (1.-exp(-d*.0034))*exp(-max(p.y, 0.)*.06)*.42);
  f = mix(f, mix(vec3(.40, .22, .22), vec3(.50, .40, .26), stars)+vec3(.85, .38, .12)*pow(g, 6.), lift);
  k *= 1.-lift*.62;
  return mix(c, f*air, k);
}

vec3 burstLight(vec3 p, vec3 n) {
  vec3 l = burst.xyz-p;
  float d = length(l);
  return vec3(9., 3.6, 1.1)*burst.w*(max(dot(n, l/d), 0.)*.8+.2)/(1.+d*d*.0011);
}
