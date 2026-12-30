attribute vec4 col;
varying vec3 w, N, l;
varying vec4 c;
void main() {
  vec4 p = modelMatrix*vec4(position, 1.);
  w = p.xyz;
  l = position;
  N = mat3(modelMatrix)*normal;
  c = col;
  gl_Position = projectionMatrix*viewMatrix*p;
}
