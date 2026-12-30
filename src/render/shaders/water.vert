attribute float edge;
attribute vec2 su;
varying vec3 w;
varying float e;
varying vec2 q;
void main() {
  w = position;
  e = edge;
  q = su;
  gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.);
}
