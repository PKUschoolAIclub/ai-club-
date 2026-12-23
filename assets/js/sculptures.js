// 栏目封面。保留原来的 WebP 作为静态及无 WebGL 时的后备图。
(() => {
  "use strict";
  const page = document.body.dataset.page;
  const cover = document.querySelector(".cover");
  const form = cover.querySelector(".sculpture");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "form-scene";
  const { sin, cos, PI, sqrt } = Math;
  const tau = 2 * PI;
  const blue = [.035, .30, .94], violet = [.23, .19, .87], aqua = [.01, .63, .91];
  const ice = [.56, .78, 1], silver = [.76, .85, 1];

  // 列主序旋转矩阵，Z 轴朝向观察者。
  const X = a => [1,0,0, 0,cos(a),sin(a), 0,-sin(a),cos(a)];
  const Y = a => [cos(a),0,-sin(a), 0,1,0, sin(a),0,cos(a)];
  const Z = a => [cos(a),sin(a),0, -sin(a),cos(a),0, 0,0,1];
  function rotate(m, [x,y,z]) {
    return [0,1,2].map(i => m[i]*x + m[i+3]*y + m[i+6]*z);
  }
  function mul(a, b) {
    return [0,3,6].flatMap(i => rotate(a, b.slice(i,i+3)));
  }
  function ease(start, end, t) {
    const x = Math.max(0, Math.min(1, (t-start)/(end-start)));
    return x*x*(3-2*x);
  }

  // 招新页的环始终是闭合曲面。花瓣伸展时，波峰依次向前翻起。
  const bloom = `
    vec3 flower(float u, float v) {
      float open = .5 + .5*cos(2.*phase);
      float petal = cos(6.*u + .65*sin(3.*phase));
      float d = .405 + .13*open*petal + .006*cos(30.*v+6.*u-6.*phase);
      float r = 1.145 + (.045+.26*open)*petal + d*cos(v);
      float wave = .32*sin(3.*u-2.*phase) + .16*sin(2.*u+phase);
      return vec3(r*cos(u), r*sin(u), d*sin(v)+wave);
    }
  `;
  const vertex = `#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    uniform mat3 rotation;
    uniform vec3 offset;
    uniform vec4 view;
    uniform float phase;
    out vec3 N, local, world;
    ${page === "join" ? bloom : ""}
    void main() {
      vec3 p = point, n = normal;
      ${page === "join" ? `
        float u = point.x, v = point.y;
        p = flower(u,v);
        vec3 du = flower(u+.002,v) - flower(u-.002,v);
        vec3 dv = flower(u,v+.002) - flower(u,v-.002);
        n = normalize(cross(du,dv));
      ` : ""}
      N = rotation*n;
      local = p;
      world = rotation*p + offset;
      gl_Position = vec4(view.xy + world.xy*view.zw, -world.z*.05, 1.);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec3 N, local, world;
    uniform vec3 tint;
    uniform float radius;
    out vec4 color;
    float panel(float x, float w) {
      return 1. - smoothstep(0., w, abs(x));
    }
    void main() {
      vec3 n = normalize(N);
      vec3 r = reflect(vec3(0.,0.,-1.), n);
      float rim = 1.-abs(n.z);
      float sky = .5+.5*dot(n,vec3(-.46,.79,.4));
      float light = r.y+.25*r.x+.145*world.x+.10*world.y;
      float edge = r.x-.24*r.y+.11*world.y-.08*world.x;
      float shade = .16+.53*sky+.09*clamp(world.z,-1.8,1.8)-.04*world.x;
      vec3 base = tint * shade;
      base += vec3(.025,.055,.13)*(.5+.5*n.z);
      base += vec3(.01,.09,.14)*smoothstep(.31,.9,-r.y);
      base += vec3(.14,.17,.21)*panel(light-.57,.51);
      base += vec3(.045,.08,.18)*panel(edge-.77,.47);
      base = mix(base, tint.b*vec3(.08,.41,.85), rim*rim*.68);
      float strip = panel(light-.68,.105)*smoothstep(-.55,.35,-edge)
                  + panel(edge+.83,.075)*smoothstep(-.5,.1,light)
                  + .82*panel(light+.84,.08) + .62*panel(edge-.91,.058);
      base += vec3(.68,.8,.88)*(strip*.8 + pow(rim,4.)*.4);
      base += vec3(.48,.53,.65)*pow(max(0.,dot(r,normalize(vec3(-.4,.64,.62)))),13.);
      ${page === "news" ? `
        // 不对称的拉丝高光和弧形刻度随每张圆盘独立转动。
        vec2 q = local.xz / radius;
        float d = length(q);
        float a = atan(q.y,q.x);
        base += vec3(.13,.19,.28)*pow(.5+.5*cos(2.*a+.6*d),5.)*d;
        float arc = smoothstep(.15,.18,sin(a)) * panel(d-.876,.006);
        float mark = smoothstep(.92,.95,cos(32.*a))*panel(d-.875,.022);
        base += vec3(.45,.72,.95)*(arc*.6+mark)*step(.65,cos(a-.87));
        base += vec3(.40,.74,1.)*panel(cos(a)-1.,.024)*smoothstep(.9,1.,d);
      ` : ""}
      // 高光柔和过渡到白色，保留金属表面的色阶。
      vec3 excess = max(base-.68,0.);
      color = vec4(min(base,.68) + .32*(1.-exp(-excess*3.125)),1.);
    }`;

  function renderer(gl) {
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, vertex);
    attach(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    const uniform = name => gl.getUniformLocation(program, name);
    const rotation = uniform("rotation"), offset = uniform("offset"), tint = uniform("tint");
    const radius = uniform("radius"), phase = uniform("phase"), view = uniform("view");

    // 每种零件只在初始化时生成一次顶点和索引。
    function mesh(rows, cols, surfaces, sample) {
      const vertices = [], indices = [];
      for (let k = 0; k < surfaces; k++) {
        for (let i = 0; i <= rows; i++) {
          for (let j = 0; j <= cols; j++) {
            const a = vertices.length/6, b = a+cols+1;
            vertices.push(...sample(i,j,k));
            if (i < rows && j < cols) indices.push(a,b,a+1, b,b+1,a+1);
          }
        }
      }
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
      for (let i = 0; i < 2; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,12*i);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
      return (m, position, color, size=1) => {
        gl.bindVertexArray(vao);
        gl.uniformMatrix3fv(rotation,false,m);
        gl.uniform3fv(offset,position);
        gl.uniform3fv(tint,color);
        gl.uniform1f(radius,size);
        gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
      };
    }
    const scene = {news: discs, projects: blocks, join: ring}[page](mesh);
    return (time, camera) => {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4fv(view,camera);
      gl.uniform1f(phase,tau*(time%12)/12);
      scene(time);
    };
  }

  function discs(mesh) {
    const colors = [aqua,aqua,ice,blue,blue,silver,violet,blue,ice,blue,blue];
    const layers = colors.map((color,i) => {
      const h = (i-5)*.29, radius = sqrt(1.81**2-h*h);
      const draw = mesh(160,17,1,(row,j) => {
        const u = tau*row/160;
        const sign = j < 9 ? -1 : 1;
        const angle = sign*Math.min(1, (j < 9 ? 8-j : j-9)/7)*PI/2;
        const r = j === 0 || j === 17 ? 0 : radius-.067+.067*cos(angle);
        return [r*cos(u), sign*.017+.067*sin(angle), r*sin(u),
                cos(angle)*cos(u), sin(angle), cos(angle)*sin(u)];
      });
      return {draw,h,radius,color};
    });
    return time => {
      const cycle = 9.6, t = (time+3.05)%cycle, a = tau*t/cycle;
      const axis = mul(Z(-.54+.24*sin(a)), X(.58+.20*cos(a)));
      layers.forEach(({draw,h,radius,color},i) => {
        // 只在视野外重置位置。上一批顶层飞出时，下一批底层已经开始飞入。
        const delay = i*.40;
        const age = (t+cycle-delay)%cycle;
        if (age >= 8.45) return;
        const incoming = 1-ease(0,1.65,age), outgoing = ease(6.65,8.45,age);
        const spread = 1+.24*sin(a+.4)**4;
        const p = rotate(axis,[0,h*spread,0]);
        p[0] += 5.8*incoming + 1.4*outgoing + -.055 + .14*sin(a);
        p[1] += (1.55-1.25*h)*incoming - 6.8*outgoing + .13*cos(a);
        // 换轮时，飞出的上层整体退到新一轮的后方。
        p[2] += 3.4*incoming - 5.4*outgoing - 5.5*ease(9.3,10.24,age+delay);
        const spin = (i%2 ? -1 : 1)*(age*1.9+i*1.7+6.4*(outgoing-incoming));
        const m = mul(axis,mul(Z((incoming-outgoing)*1.24),Y(spin)));
        draw(m,p,color,radius);
      });
    };
  }

  function blocks(mesh) {
    // 六个面投影到带圆角的立方体上，边缘法线连续。
    const grid = [-.415,-.402,-.384,-.36,-.332,-.315,.315,.332,.36,.384,.402,.415];
    const draw = mesh(11,11,6,(i,j,k) => {
      const p = [grid[i],grid[j]];
      p.splice(k%3,0,k<3 ? .415 : -.415);
      const core = p.map(v => Math.max(-.315,Math.min(.315,v)));
      const delta = p.map((v,a) => v-core[a]);
      const norm = Math.hypot(...delta);
      const n = delta.map(v => v/norm);
      return [...core.map((v,a) => v+.10*n[a]),...n];
    });
    const palette = [blue,ice,silver,blue,violet,aqua,ice,blue,ice];
    const cells = [];
    for (let i=0; i<27; i++) {
      const x = i%3-1, y = Math.floor(i/3)%3-1, z = Math.floor(i/9)-1;
      cells.push({point:[x,y,z], color:palette[(x*3+y+z*5+9)%9]});
    }
    // 先拉开轴向间隙，三层错时转动，回弹后卡合。四段动作恰好复原每个色块。
    const moves = [[1,Y,1],[0,X,1],[0,X,-1],[1,Y,-1]];
    return time => {
      const t = time%16, a = tau*t/16, step = Math.floor(t/4), s = t%4;
      const open = ease(.12,.95,s)-ease(2.8,3.58,s);
      const latch = .048*(ease(3.44,3.6,s)-ease(3.6,3.82,s));
      const body = mul(Z(.16+.21*sin(2*a)),mul(X(.5+.19*sin(a)),Y(.63-a)));
      for (const {point,color} of cells) {
        let p = point;
        for (let k=0; k<=step; k++) {
          const [axis,turn,dir] = moves[k];
          const row = Math.round(p[axis]);
          const u = k === step ? s-(row+1)*.26 : 3;
          const fraction = 1.045*ease(.84,1.98,u)-.045*ease(1.98,2.25,u);
          const m = turn(dir*(row === 0 ? -1 : 1)*PI/2*fraction);
          if (k < step) {
            p = rotate(m,p);
          } else {
            const spacing = p.map((v,i) => v*(.91-latch+open*(i === axis ? .35 : .155)));
            const orientation = mul(body,m);
            draw(orientation,rotate(orientation,spacing),color);
          }
        }
      }
    };
  }

  function ring(mesh) {
    const draw = mesh(320,240,1,(i,j) => [tau*i/320,tau*j/240,0,0,0,0]);
    return time => {
      const a = tau*(time%12)/12;
      const m = mul(Y(-.22+.50*sin(2*a)),mul(X(.34*cos(a)),Z(.24+a)));
      const color = violet.map((v,i) => v+(aqua[i]-v)*(.42-.42*cos(2*a)));
      draw(m,[.13*sin(a),.16*sin(2*a),0],color);
    };
  }

  let render, camera, frame, last, visible = false, failed = false, time = 0;
  function resize() {
    if (!render || !canvas.isConnected || !cover.clientWidth) return;
    const bounds = cover.getBoundingClientRect(), box = form.getBoundingClientRect();
    const {width:w, height:h} = bounds;
    const ratio = Math.min(devicePixelRatio, 2, sqrt(2200000/(w*h)));
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
    const unit = box.width / (page === "projects" ? 4.98 : 4.18);
    const x = box.left-bounds.left+box.width*.445;
    const y = box.top-bounds.top+box.height*(box.width > w ? .53 : .5);
    camera = [2*x/w-1,1-2*y/h,2*unit/w,2*unit/h];
    render(time,camera);
  }

  function tick(now) {
    if (last != null) time += Math.min((now-last)/1000,.1);
    last = now;
    render(time,camera);
    frame = requestAnimationFrame(tick);
  }

  function update() {
    cancelAnimationFrame(frame);
    last = null;
    if (reduce.matches || failed) {
      form.classList.remove("live");
      canvas.remove();
      return;
    }
    if (!visible || document.hidden) return;
    if (!canvas.isConnected) {
      if (!render) {
        const gl = canvas.getContext("webgl2",{alpha:true,antialias:true});
        if (!gl) { failed = true; return; }
        try { render = renderer(gl); }
        catch (error) { console.warn(error); failed = true; return; }
      }
      form.classList.add("live");
      cover.prepend(canvas);
      resize();
    }
    if (!cover.classList.contains("paused")) frame = requestAnimationFrame(tick);
  }

  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    failed = true;
    render = null;
    update();
  });
  canvas.addEventListener("webglcontextrestored", () => { failed = false; update(); });
  new ResizeObserver(resize).observe(cover);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(cover);
  new MutationObserver(update).observe(cover,{attributes:true,attributeFilter:["class"]});
  reduce.addEventListener("change",update);
  document.addEventListener("visibilitychange",update);
})();
