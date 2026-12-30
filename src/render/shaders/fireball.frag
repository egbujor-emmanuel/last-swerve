precision highp sampler3D;
uniform sampler3D vol;
uniform float t;
uniform vec3 sun;
in vec2 u;
out vec4 o;
float N(vec3 p) {
  return texture(vol, p/32.).r;
}

float fbm(vec3 p) {
  return N(p)*.5+N(p*2.07+3.1)*.27+N(p*4.3+7.7)*.15+N(p*8.9+1.3)*.08;
}

float den(vec3 p, out float hot) {
  float R = .22+.46*(1.-exp(-t*4.6));
  float r = length(p*vec3(1., 1.-t*.1, 1.));
  vec3 q = p*3.1+vec3(0., -t*2.4, 0.);
  float n = fbm(q+fbm(q*.8+5.)*1.6);
  float n2 = 1.-abs(2.*fbm(q*1.7+9.)-1.);
  float d = R*(.62+n*.72+n2*.12)-r;
  hot = clamp(d*3.4+(.62-t*1.35)+n*.35, 0., 1.);
  float hole = smoothstep(.22, .85, t)*smoothstep(.36, .54, fbm(p*2.6+20.));
  return clamp(d*9., 0., 1.)*(1.-hole);
}

void main() {
  vec3 ro = vec3(u*1.08, 1.3), rd = vec3(0., 0., -1.);
  vec3 C = vec3(0.);
  float T = 1.;
  float st = 2.4/46.;
  for (int i = 0;i<46;i++) {
    vec3 p = ro+rd*(float(i)+.5)*st;
    if (dot(p, p)>1.35)continue;
    float h;
    float d = den(p, h);
    if (d>.01) {
      float hh;
      float sh = den(p+sun*.16, hh);
      float a = 1.-exp(-d*st*17.);
      float heat = h*smoothstep(.95, .05, t);
      vec3 em = vec3(1., .24, .035)*pow(heat, 1.6)*4.6+vec3(1., .62, .25)*pow(heat, 6.)*5.5;
      vec3 sm = mix(vec3(.03, .026, .025), vec3(.085, .068, .06), t*.7+.1)*(1.35*exp(-sh*1.6)+.22);
      C += T*a*(em+sm);
      T *= 1.-a;
      if (T<.02)break;
    }
  }
  float f = smoothstep(1., .5, t)*smoothstep(.98, .80, length(u));
  o = vec4(C*f, (1.-T)*f);
}
