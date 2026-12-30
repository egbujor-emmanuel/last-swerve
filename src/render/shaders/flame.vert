attribute vec2 q;
varying vec2 k;
void main() {
  k = q;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
}
