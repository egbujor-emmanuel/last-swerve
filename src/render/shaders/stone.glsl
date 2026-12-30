vec3 stone(vec3 w, vec3 N, float ao) {
  vec3 b = pow(abs(N), vec3(4.));
  b /= b.x+b.y+b.z;
  // three-sided mapping: every face gets rockMap from its own direction, so nothing stretches
  vec4 X = texture2D(rockMap, w.zy/vec2(74., 62.)), Y = texture2D(rockMap, w.xz/66.), Z = texture2D(rockMap, w.xy/vec2(74., 62.));
  vec4 x = texture2D(rockMap, w.zy/17.), z = texture2D(rockMap, w.xy/17.);
  vec4 A = X*b.x+Y*b.y+Z*b.z;
  vec4 D = x*(b.x+b.y*.5)+z*(b.z+b.y*.5);
  vec3 g = vec3(0., X.b-.5, X.g-.5)*b.x+vec3(Y.g-.5, 0., Y.b-.5)*b.y+vec3(Z.g-.5, Z.b-.5, 0.)*b.z+(vec3(0., x.b-.5, x.g-.5)*b.x+vec3(z.g-.5, z.b-.5, 0.)*b.z)*.75;
  vec3 n = normalize(N-g*2.3);
  float lay = w.y+A.a*8.+(D.a-.5)*3.2+(D.r-.4)*1.6+texture2D(softMap, w.xz/900.).r*46.;
  float st = 1.-smoothstep(.55, .85, abs(N.y));
  float dd = distance(w, cameraPosition);
  float f1 = fract(lay/11.), i1 = floor(lay/11.);
  float f2 = fract(lay/3.1+i1*.37), i2 = floor(lay/3.1+i1*.37);
  float r1 = fract(sin(i1*12.9)*4375.), r2 = fract(sin(i2*78.2)*4375.);
  float q1 = 1.-smoothstep(500., 1100., dd), q2 = 1.-smoothstep(150., 420., dd);
  float lip = smoothstep(0., .10, f1)*(1.-smoothstep(.90, 1., f1)*.4);
  float lip2 = smoothstep(0., .22, f2);
  n = normalize(n+vec3(0., (smoothstep(.72, 1., f1)*1.0-smoothstep(.16, 0., f1)*1.5)*q1+(smoothstep(.6, 1., f2)*.55-smoothstep(.3, 0., f2)*.8)*q2, 0.)*st);
  float s1 = texture2D(softMap, vec2(.17, lay/170.)).r, s2 = texture2D(softMap, vec2(.61, lay/47.)).r;
  vec3 c = mix(vec3(.150, .070, .043), vec3(.335, .180, .108), smoothstep(.32, .68, s1));
  c = mix(c, vec3(.47, .325, .225), smoothstep(.56, .74, s2)*.7);
  c *= mix(1., .62+.76*r1, .75*st);
  c *= mix(1., .80+.4*r2, q2*st);
  c *= mix(1., .46+.54*lip, .75*q1*st*smoothstep(.25, .6, r1+A.a*.5))*mix(1., .62+.38*lip2, .6*q2*st);
  float streak = texture2D(softMap, vec2((w.x+w.z)/38., w.y/420.)).r;
  c *= mix(.62, 1., smoothstep(.34, .58, streak+b.y));
  c *= .38+1.35*A.r+.7*(D.r-.35);
  c = mix(c, vec3(.085, .085, .04)*(.6+D.a), smoothstep(.7, .95, N.y)*smoothstep(.3, .6, A.a+.15)*.6);
  c *= mix(.34, 1., smoothstep(1., 11., w.y+A.r*5.));
  float sh = sunVisible(w+N*.7, dd), l = max(dot(n, sun), 0.)*smoothstep(-.06, .16, dot(N, sun));
  float crack = smoothstep(.10, .42, A.r)*smoothstep(.05, .36, D.r)*.75+.25;
  vec3 amb = (mix(vec3(.15, .175, .235), vec3(.20, .25, .40), mood)*(n.y*.45+.65)+vec3(.20, .10, .06)*(.55-.35*n.y))*ao*crack;
  return haze(c*(SUNLIGHT*l*sh+amb*1.15+burstLight(w, n))*1.12, w);
}
