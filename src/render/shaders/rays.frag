uniform sampler2D c, d;
uniform vec3 p;
varying vec2 u;
float h(vec2 q) {
  return fract(sin(dot(q, vec2(12.98, 78.23)))*43758.5);
}

void main() {
  vec2 s = (p.xy-u)*.94/26.;
  vec2 q = u+s*h(gl_FragCoord.xy);
  vec3 a = vec3(0.);
  float w = 1.;
  for (int i = 0;i<26;i++) {
    if (q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) {
      float k = step(.99999, texture2D(d, q).r);
      a += min(texture2D(c, q).rgb, vec3(5.))*k*w;
    }
    w *= .955;
    q += s;
  }
  gl_FragColor = vec4(a/26.*p.z, 1.);
}
