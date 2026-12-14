import { DEFAULT_SUN_BEARING, DEFAULT_SUN_HEIGHT, colorChannels, sceneFaces, shadowCasterFaces, STYLE_3D, type Face3d, type View3d, type View3dFrame } from "@fm/editor";
import { DEFAULT_SUN, FACE3D_FS, FACE3D_POLYGON_OFFSET, FACE3D_VS, fitView3d, LAYOUT3D, SHADOW, SHADOW3D_FS, SHADOW3D_VS, SHADOW_MAP_SIZE, SHADOW_OFFSET, SUN3D_GLSL, sortGlass, sunFrame, sunVector, triangles3d, VIEW3D_GLSL, VIEW3D_UNIFORM, view3dUniform, type SunFrame, type SunVector } from "@fm/render";
import type { Renderer3d } from "./renderer3d";

const NO_GROUND: readonly Face3d[] = [];

// The 3D view on WebGL2 (heights.34, real3d.02): the scene's faces, unordered, as triangles with a depth buffer; one
// matrix (the camera's), back-face culling, the edges as lines on top. The picture fits a centred square, as look's
// raster3d draws it. No 3D library: a few hundred lines (tooling.md, bundle size).

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (shader === null) throw new Error("createShader failed");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true) throw new Error(`3D shader compile failed: ${gl.getShaderInfoLog(shader) ?? "no log"}`);
  return shader;
}

function program(gl: WebGL2RenderingContext, vs = FACE3D_VS, fs = FACE3D_FS): WebGLProgram {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (gl.getProgramParameter(p, gl.LINK_STATUS) !== true) throw new Error(`3D program link failed: ${gl.getProgramInfoLog(p) ?? "no log"}`);
  return p;
}

/**
 * The WebGL2 3D renderer on a canvas of its own in `host`, or null when WebGL2 (or its shader) is unavailable: the
 * panel then shows a note. `onLost` runs on `webglcontextlost`; there is no restore (the note takes the panel).
 * Draws at most once per animation frame, the latest frame winning, and again when the host is resized. `onFrame`
 * (`?perf`) gets each drawn frame's time, waiting for the GPU (`gl.finish`) as the plan's WebGL renderer does.
 */
export function createWebgl3dRenderer(host: HTMLElement, onLost: () => void, onFrame?: (ms: number) => void, transparent = false): Renderer3d | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: transparent }); // transparent: a project card's grid shows through
  if (gl === null || gl.isContextLost()) {
    console.warn("WebGL2 3D renderer unavailable: the 3D panel shows a note");
    return null;
  }
  let prog: WebGLProgram;
  let shadowProg: WebGLProgram;
  try {
    prog = program(gl);
    shadowProg = program(gl, SHADOW3D_VS, SHADOW3D_FS);
  } catch (error) {
    console.error(error);
    return null;
  }
  const fillBuffer = gl.createBuffer();
  const edgeBuffer = gl.createBuffer();
  const glassBuffer = gl.createBuffer();
  const groundFillBuffer = gl.createBuffer();
  const groundEdgeBuffer = gl.createBuffer();
  const vao = gl.createVertexArray();
  // The sun's map (shadows.02): a depth texture drawn from the casters, kept while they stay.
  const casterBuffer = gl.createBuffer();
  const shadowTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const shadowFramebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTexture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const sunAt = SUN3D_GLSL.rows.map((name) => gl.getUniformLocation(prog, name));
  const shadowSunAt = SUN3D_GLSL.rows.map((name) => gl.getUniformLocation(shadowProg, name));
  const shadeAt = gl.getUniformLocation(prog, SUN3D_GLSL.shade);
  const samplerAt = gl.getUniformLocation(prog, SUN3D_GLSL.shadow);
  const at = (name: string) => gl.getUniformLocation(prog, name);
  const uniforms = VIEW3D_UNIFORM.map((field) => ({ field, at: at(VIEW3D_GLSL[field.name]) }));
  const { strideFloats, attributes } = LAYOUT3D.face3d;
  host.replaceChildren(canvas);

  let last: View3dFrame | null = null;
  let frame: number | null = null;
  let lost = false;
  // The frame on the canvas, and its triangles (graphics step 04): the editor keeps a frame's identity while nothing it
  // shows changes, so a pan, a hover or a drag's move draws nothing, and a resize redraws without building them again.
  let drawn: View3dFrame | null | undefined; // undefined: nothing drawn yet
  let drawnDpr = 0; // a new devicePixelRatio (browser zoom, another screen) resizes the canvas: the next render redraws
  type Built = { scene: View3d; direction: number; height: number; fill: Float32Array; glass: Float32Array; edges: Float32Array };
  let built: Built | null = null;
  let uploaded: Built | null = null; // the triangles in the GL buffers: uploaded once per scene, not per drag step
  // The surroundings' ground (about 5000 faces, surroundings.21) apart, in buffers of its own: the editor keeps it while
  // the walls' box stays, so a flip's frames and a selection rebuild only the house's triangles.
  type BuiltGround = { ground: readonly Face3d[]; direction: number; height: number; fill: Float32Array; glass: Float32Array; edges: Float32Array };
  let builtGround: BuiltGround | null = null;
  let uploadedGround: BuiltGround | null = null;
  // What casts (shadows.20): the house with no wall hidden, so a wall the cutaway hides keeps its shadow, and the map is
  // drawn again only when the casters change, never when the camera turns.
  type Cast = { items: View3d["items"]; roof: View3d["roof"]; structure: View3d["structure"]; trailer: View3d["trailer"]; roofCasters: View3dFrame["roofCasters"]; direction: number; height: number; shadows: boolean; frame: SunFrame | null };
  let cast: Cast | null = null;
  const lighting = (f: View3dFrame): { direction: number; height: number; shadows: boolean } => ({ direction: f.lighting?.sunDirection ?? DEFAULT_SUN_BEARING, height: f.lighting?.sunHeight ?? DEFAULT_SUN_HEIGHT, shadows: f.lighting?.shadows ?? true });
  const vectorFor = (f: View3dFrame): SunVector => {
    const l = lighting(f);
    return l.direction === DEFAULT_SUN_BEARING && l.height === DEFAULT_SUN_HEIGHT ? DEFAULT_SUN : sunVector(l.direction, l.height);
  };
  const castersChanged = (f: View3dFrame): boolean => {
    const l = lighting(f);
    return cast === null || cast.items !== f.scene.items || cast.roof !== f.scene.roof || cast.structure !== f.scene.structure || cast.trailer !== f.scene.trailer || cast.roofCasters !== f.roofCasters || cast.direction !== l.direction || cast.height !== l.height || cast.shadows !== l.shadows;
  };
  const drawMap = (f: View3dFrame): void => {
    const { scene } = f;
    const l = lighting(f);
    if (!l.shadows) {
      cast = { items: scene.items, roof: scene.roof, structure: scene.structure, trailer: scene.trailer, roofCasters: f.roofCasters, direction: l.direction, height: l.height, shadows: false, frame: null };
      return;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
    const faces = shadowCasterFaces(scene, f.roofCasters);
    const vector = vectorFor(f);
    const casters = triangles3d(faces, STYLE_3D.edge, vector).fill;
    const frame = sunFrame(casters, undefined, vector);
    cast = { items: scene.items, roof: scene.roof, structure: scene.structure, trailer: scene.trailer, roofCasters: f.roofCasters, direction: l.direction, height: l.height, shadows: true, frame };
    gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (frame) {
      gl.useProgram(shadowProg);
      frame.rows.forEach((row, k) => gl.uniform4f(shadowSunAt[k] ?? null, row[0] ?? 0, row[1] ?? 0, row[2] ?? 0, row[3] ?? 0));
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, casterBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, casters, gl.DYNAMIC_DRAW);
      for (const { location, floats, offset } of attributes) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, floats, gl.FLOAT, false, strideFloats * 4, offset * 4);
      }
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.CULL_FACE); // both sides cast
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(SHADOW_OFFSET.factor, SHADOW_OFFSET.units);
      gl.drawArrays(gl.TRIANGLES, 0, casters.length / strideFloats);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindVertexArray(null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  const draw = (): void => {
    frame = null;
    if (lost) return;
    const dpr = window.devicePixelRatio || 1;
    drawnDpr = dpr;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const started = onFrame && last !== null ? performance.now() : 0; // the frame's time includes the sun's map when it is redrawn
    if (last !== null && castersChanged(last)) drawMap(last); // before the picture: it binds its own framebuffer
    gl.viewport(0, 0, w, h);
    if (transparent) gl.clearColor(0, 0, 0, 0); // a card's grid shows through, whatever the scene's background
    else {
      // The surroundings' background, which their ground fades into; the palette's with none, or with no frame.
      const [br, bg, bb] = colorChannels(last?.scene.background ?? STYLE_3D.background);
      gl.clearColor(br, bg, bb, 1);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawn = last;
    if (last === null) return;
    const { scene } = last;
    const sun = vectorFor(last);
    const light = lighting(last);
    if (built?.scene !== scene || built.direction !== light.direction || built.height !== light.height) built = { scene, direction: light.direction, height: light.height, ...triangles3d(sceneFaces(scene), STYLE_3D.edge, sun) }; // once per scene and light (real3d.11)
    const ground = scene.ground ?? NO_GROUND;
    if (builtGround?.ground !== ground || builtGround.direction !== light.direction || builtGround.height !== light.height) builtGround = { ground, direction: light.direction, height: light.height, ...triangles3d(ground, STYLE_3D.edge, sun) }; // once per ground and light
    const { fill, glass, edges } = built;
    gl.viewport(0, 0, w, h); // the picture fills the canvas, at its shorter side's scale (camera3d.49)
    gl.useProgram(prog);
    const packed = fitView3d(view3dUniform(last.scene.bounds, last.view), w, h); // the uniform's one layout and depth range (webgpu.12)
    for (const { field, at: loc } of uniforms) {
      const value = packed.subarray(field.offset / 4, field.offset / 4 + field.floats);
      if (field.floats === 4) gl.uniform4fv(loc, value);
      else gl.uniform2fv(loc, value);
    }
    // The sun (shadows.02): the map on texture unit 0, its rows, and the shade; no map, no shade.
    const shadowsOn = lighting(last).shadows;
    if (shadowsOn) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
      gl.uniform1i(samplerAt, 0);
    }
    const rows = shadowsOn ? cast?.frame?.rows : undefined;
    sunAt.forEach((loc, k) => {
      const row = rows?.[k];
      gl.uniform4f(loc, row?.[0] ?? 0, row?.[1] ?? 0, row?.[2] ?? 0, row?.[3] ?? 0);
    });
    gl.uniform1f(shadeAt, rows ? SHADOW : 1);
    gl.bindVertexArray(vao);
    const fresh = uploaded !== built;
    uploaded = built;
    const freshGround = uploadedGround !== builtGround;
    uploadedGround = builtGround;
    const bind = (buffer: WebGLBuffer, data: Float32Array, upload = fresh): void => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      if (upload) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      for (const { location, floats, offset } of attributes) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, floats, gl.FLOAT, false, strideFloats * 4, offset * 4);
      }
    };
    // The ground's fills or edges, drawn before the house's as look lists them; none without surroundings.
    const groundPart = (buffer: WebGLBuffer, data: Float32Array, mode: number): void => {
      if (data.length === 0) return;
      bind(buffer, data, freshGround);
      gl.drawArrays(mode, 0, data.length / strideFloats);
    };
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.POLYGON_OFFSET_FILL); // the fills step back so their edges, at the same depth, draw on top
    gl.polygonOffset(FACE3D_POLYGON_OFFSET.factor, FACE3D_POLYGON_OFFSET.units);
    groundPart(groundFillBuffer, builtGround.fill, gl.TRIANGLES);
    bind(fillBuffer, fill);
    gl.drawArrays(gl.TRIANGLES, 0, fill.length / strideFloats);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    groundPart(groundEdgeBuffer, builtGround.edges, gl.LINES);
    bind(edgeBuffer, edges); // in the edge colour, carried by the vertices (webgpu.09)
    gl.drawArrays(gl.LINES, 0, edges.length / strideFloats);
    // Glass last, as raster3d (shadows.06): far to near for this view, depth-tested with the fills' offset so a pane's
    // outline stays on top, never written, blended at its alpha; the canvas's own alpha kept for the cards.
    if (glass.length > 0) {
      bind(glassBuffer, sortGlass(glass, packed), true);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, glass.length / strideFloats);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    gl.bindVertexArray(null);
    if (onFrame) {
      gl.finish();
      onFrame(performance.now() - started);
    }
  };
  const schedule = (): void => {
    if (frame === null && !lost) frame = requestAnimationFrame(draw);
  };
  const resized = new ResizeObserver(schedule);
  resized.observe(canvas);
  const onContextLost = (): void => {
    lost = true;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    onLost();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);

  return {
    render(next) {
      last = next;
      if (next !== drawn || (window.devicePixelRatio || 1) !== drawnDpr) schedule();
    },
    dispose() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      resized.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      if (!gl.isContextLost()) {
        gl.deleteBuffer(fillBuffer);
        gl.deleteBuffer(edgeBuffer);
        gl.deleteBuffer(glassBuffer);
        gl.deleteBuffer(groundFillBuffer);
        gl.deleteBuffer(groundEdgeBuffer);
        gl.deleteVertexArray(vao);
        gl.deleteProgram(prog);
        gl.deleteProgram(shadowProg);
        gl.deleteBuffer(casterBuffer);
        gl.deleteTexture(shadowTexture);
        gl.deleteFramebuffer(shadowFramebuffer);
      }
      canvas.remove();
    },
  };
}
