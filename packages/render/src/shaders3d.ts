// The 3D view's shaders (webgpu.09), GLSL for WebGL2 and WGSL for WebGPU (and G4), reading LAYOUT3D.face3d. One matrix
// (the camera's four rows, the last one w) and the view's depth range as uniforms; the colour, edges included, comes in the vertices.
// WebGL's clip z runs -1..1, WebGPU's 0..1: the WGSL maps the same depth value into its range. The uniform's layout is
// VIEW3D_UNIFORM and its packer packView3d (view3d.ts); entry points are ENTRY's (tests check). The sun's shadows
// (shadows.02) are WebGL's and raster3d's only: no WebGPU 3D renderer runs, so the WGSL draws without them.

import { ENTRY } from "./pass";

/**
 * The 3D pass's fixed state, read by every 3D renderer (WebGL and look's raster3d): depth test LEQUAL, back faces culled
 * with counter-clockwise front faces, and fills pushed back by this polygon offset so their edges, at the same depth,
 * draw on top.
 */
export const FACE3D_POLYGON_OFFSET: Readonly<{ factor: number; units: number }> = { factor: 1, units: 1 };

export const FACE3D_VS = `#version 300 es
uniform vec4 u_row0;
uniform vec4 u_row1;
uniform vec4 u_row2;
uniform vec4 u_row3; // w: (0, 0, 0, 1) in orthographic, the depth in perspective
uniform vec2 u_depth; // centre and half range of the view's depth
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_color;
layout(location = 2) in float a_alpha;
layout(location = 3) in float a_sunlit;
out vec3 v_color;
out float v_alpha;
out float v_sunlit;
out vec3 v_world;
void main() {
  vec4 p = vec4(a_pos, 1.0);
  gl_Position = vec4(dot(u_row0, p), dot(u_row1, p), (dot(u_row2, p) - u_depth.x) / u_depth.y, dot(u_row3, p));
  v_color = a_color;
  v_alpha = a_alpha;
  v_sunlit = a_sunlit;
  v_world = a_pos;
}`;

// A sunlit fragment (shadows.03) looks up the sun's map (shadows.02) as raster3d's inShadow does: the nearest texel, a
// texel nothing covers (depth 1) shading nothing, and its colour times u_shade when something lies nearer the sun.
export const FACE3D_FS = `#version 300 es
precision highp float;
uniform highp sampler2D u_shadow;
uniform vec4 u_sun0;
uniform vec4 u_sun1;
uniform vec4 u_sun2;
uniform float u_shade; // SHADOW, or 1 with no map
in vec3 v_color;
in float v_alpha;
in float v_sunlit;
in vec3 v_world;
out vec4 outColor;
void main() {
  float s = 1.0;
  if (v_sunlit > 0.5 && u_shade < 1.0) {
    vec4 p = vec4(v_world, 1.0);
    ivec2 size = textureSize(u_shadow, 0);
    ivec2 t = ivec2(floor(vec2(dot(u_sun0, p), dot(u_sun1, p)) * vec2(size)));
    if (t.x >= 0 && t.y >= 0 && t.x < size.x && t.y < size.y) {
      float nearest = texelFetch(u_shadow, t, 0).r;
      if (nearest < 1.0 && dot(u_sun2, p) > nearest) s = u_shade;
    }
  }
  outColor = vec4(v_color * s, v_alpha);
}`;

/** The sun's names in FACE3D_FS: the map's sampler, its three rows (SunFrame) and the shade. */
export const SUN3D_GLSL = { shadow: "u_shadow", rows: ["u_sun0", "u_sun1", "u_sun2"], shade: "u_shade" } as const;

/**
 * The shadow pass (shadows.02): the casters' triangles into the map's depth texture through the sun's rows, both sides,
 * with SHADOW_OFFSET as polygonOffset, as shadowMap does in software. Depth only.
 */
export const SHADOW3D_VS = `#version 300 es
uniform vec4 u_sun0;
uniform vec4 u_sun1;
uniform vec4 u_sun2;
layout(location = 0) in vec3 a_pos;
void main() {
  vec4 p = vec4(a_pos, 1.0);
  gl_Position = vec4(2.0 * dot(u_sun0, p) - 1.0, 2.0 * dot(u_sun1, p) - 1.0, 2.0 * dot(u_sun2, p) - 1.0, 1.0);
}`;

export const SHADOW3D_FS = `#version 300 es
precision mediump float;
void main() {}`;

/** WebGPU: `struct View3d` at group 0, binding 0; ENTRY's entry points; depth mapped into 0..1. */
export const WGSL_FACE3D = `struct View3d {
  row0: vec4f,
  row1: vec4f,
  row2: vec4f,
  row3: vec4f, // w: (0, 0, 0, 1) in orthographic, the depth in perspective
  depth: vec2f, // centre and half range of the view's depth
};
@group(0) @binding(0) var<uniform> view: View3d;

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) color: vec3f,
};

@vertex
fn ${ENTRY.vertex}(@location(0) a_pos: vec3f, @location(1) a_color: vec3f, @location(2) a_alpha: f32, @location(3) a_sunlit: f32) -> Varyings {
  let p = vec4f(a_pos, 1.0);
  let d = (dot(view.row2, p) - view.depth.x) / view.depth.y; // as the GLSL's clip z, -w..w
  let w = dot(view.row3, p);
  var out: Varyings;
  out.position = vec4f(dot(view.row0, p), dot(view.row1, p), 0.5 * d + 0.5 * w, w); // WebGPU's clip z runs 0..w
  out.color = a_color;
  return out;
}

@fragment
fn ${ENTRY.fragment}(v: Varyings) -> @location(0) vec4f {
  return vec4f(v.color, 1.0);
}
`;
