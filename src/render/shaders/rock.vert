attribute float ao;
varying vec3 w, N;
varying float a;
void main() {
  vec4 p = modelMatrix*vec4(position, 1.);
  w = p.xyz;
  N = normal;
  a = ao;
  gl_Position = projectionMatrix*viewMatrix*p;
}
