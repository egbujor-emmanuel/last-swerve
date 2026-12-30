out vec2 u;
void main() {
  u = position.xy;
  gl_Position = vec4(position.xy, 0., 1.);
}
