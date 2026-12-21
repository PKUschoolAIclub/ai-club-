// 首页三叶结。原图负责首屏、减少动态效果和 WebGL 不可用的情况。
(() => {
  const knot = document.querySelector(".knot");
  const canvas = knot.querySelector("canvas");
  const toggle = document.querySelector(".knot-toggle");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  // 每个实例是一束中的一根丝线，粒子和丝线共享曲线的局部坐标系。
  const vertex = `#version 300 es
    uniform float time;
    uniform vec2 tilt;
    uniform bool particles;
    uniform float scale;
    out vec4 color;
    const float TAU = 6.2831853;

    mat2 rotate(float a) {
      return mat2(cos(a), sin(a), -sin(a), cos(a));
    }

    vec3 project(vec3 p) {
      p.xz = rotate(.18 + .21 * sin(.43*time) + tilt.x) * p.xz;
      p.yz = rotate(.18 + .15 * sin(.61*time) + tilt.y) * p.yz;
      p.xy = rotate(-.32 + .14 * sin(.32*time)) * p.xy;
      return p * vec3(96., 82., 94.);
    }

    float random(float id) {
      return fract(52.982 * fract(.06711056 * id));
    }

    void main() {
      float id = float(gl_VertexID);
      float k = float(gl_InstanceID);
      float t = TAU * id / 500.;
      if (particles) {
        k = 205. * random(id * 7.13);
        t = TAU * random(id) + time * (.22 + .19 * random(id * 3.73));
      }
      float a = TAU * k / 205.;
      vec3 center = project(vec3(sin(t) + 2.*sin(2.*t), cos(t) - 2.*cos(2.*t), -1.13*sin(3.*t)));
      vec3 tangent = normalize(project(vec3(cos(t) + 4.*cos(2.*t), -sin(t) + 4.*sin(2.*t), -3.39*cos(3.*t))));
      vec3 normal = normalize(vec3(-tangent.y, tangent.x, 0.));
      vec3 binormal = cross(tangent, normal);

      float phase = 3.*t - .84*time;
      float angle = a + 2.*t + .4*sin(phase) + .24*time;
      float shell = k < 170. ? 1. + .04*sin(8.*a) : 1. + .44 * random(k);
      if (particles) shell += .40 * pow(random(id * 2.13), 4.);
      float radius = shell * (62. + 10.*cos(phase + .8));
      vec3 point = center + radius * (normal * cos(angle) + binormal * sin(angle));
      gl_Position = vec4((point.xy * .965 + vec2(-20., 5.)) / vec2(400., -333.333), 0., 1.);

      float hue = 214. + 14.*sin(2.*t + 1.) + 7.*sin(a);
      float light = .49 + .15*sin(phase - .7) + .09*cos(4.*a) + .06*sin(.27*k);
      vec3 blue = vec3(0., (240.-hue)/60., 1.);
      vec3 ink = vec3(light) + (blue * 2. - 1.) * min(light, 1.-light);
      float alpha = (k < 170. ? .53 : .16) * clamp(scale, .74, 1.52);
      gl_PointSize = 1.;
      if (particles) {
        float size = random(id * 5.21);
        gl_PointSize = max(1., scale * (.85 + 3.1 * size * size * size));
        ink = blue;
        alpha = .25 + .55 * size;
      }
      color = vec4(ink, alpha);
    }`;

  const fragment = `#version 300 es
    precision mediump float;
    uniform bool particles;
    in vec4 color;
    out vec4 pixel;
    void main() {
      pixel = color;
      if (particles) pixel.a *= 1. - smoothstep(.31, .5, length(gl_PointCoord - .5));
    }`;

  let gl, program, uniforms;
  function initialize() {
    program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn(gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      program = null;
      return false;
    }
    gl.useProgram(program);
    uniforms = {};
    for (const name of ["time", "tilt", "particles", "scale"]) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }

  let lost = false, visible = false, paused = motion.matches, frame = 0, last = 0, time = 0;
  let x = 0, y = 0, targetX = 0, targetY = 0;
  function draw() {
    const width = Math.min(1440, Math.round(knot.clientWidth * Math.min(devicePixelRatio, 2)));
    const height = Math.round(width * 5 / 6);
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, canvas.height);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uniforms.time, time);
    gl.uniform2f(uniforms.tilt, x, y);
    gl.uniform1f(uniforms.scale, width / 800);
    gl.uniform1i(uniforms.particles, 0);
    gl.drawArraysInstanced(gl.LINE_STRIP, 0, 501, 205);
    gl.uniform1i(uniforms.particles, 1);
    gl.drawArrays(gl.POINTS, 0, width < 850 ? 5200 : 11000);
  }

  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (last && now - last < 32) return;
    const dt = last ? Math.min(.08, (now - last) / 1000) : 0;
    last = now;
    time += dt;
    const ease = 1 - Math.exp(-5 * dt);
    x += (targetX - x) * ease;
    y += (targetY - y) * ease;
    draw();
  }

  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    toggle.classList.toggle("paused", paused);
    toggle.setAttribute("aria-label", paused ? "播放三叶结动画" : "暂停三叶结动画");
    if (lost || !visible || document.hidden) return;
    if (!gl) {
      gl = canvas.getContext("webgl2", { depth: false, antialias: true, powerPreference: "low-power" });
    }
    if (!gl || (!paused && !program && !initialize())) {
      toggle.hidden = true;
      return;
    }
    toggle.hidden = false;
    if (paused) return;
    draw();
    knot.classList.add("ready");
    frame = requestAnimationFrame(animate);
  }

  knot.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || paused) return;
    const rect = knot.getBoundingClientRect();
    targetX = .35 * ((event.clientX - rect.left) / rect.width - .5);
    targetY = .35 * ((event.clientY - rect.top) / rect.height - .5);
  });
  knot.addEventListener("pointerleave", () => { targetX = targetY = 0; });
  toggle.addEventListener("click", () => { paused = !paused; sync(); });
  motion.addEventListener("change", () => {
    paused = motion.matches;
    if (paused) knot.classList.remove("ready");
    sync();
  });
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frame);
    program = null;
    knot.classList.remove("ready");
    toggle.hidden = true;
  });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; sync(); });
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(knot);
})();
