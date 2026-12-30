varying vec2 k;
void main() {
  float f = .82+.18*sin(time*71.+k.x*9.)*sin(time*43.);
  float d = .75+.25*cos(k.x*30.-1.);
  vec3 c = mix(vec3(1.7, 1.7, 2.1), vec3(2.4, .80, .22), smoothstep(0., .35, k.x))*d;
  gl_FragColor = vec4(c*pow(1.-k.x, 1.7)*f*(k.y>.9 ? .5 : 1.1), 1.);
}
