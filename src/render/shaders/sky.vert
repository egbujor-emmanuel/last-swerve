varying vec3 d;
void main() {
  d = position;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
}
