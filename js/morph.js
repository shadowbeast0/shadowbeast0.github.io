const PLANE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const PLANE_FRAG = `
  uniform sampler2D uTex;
  uniform vec4 uCrop;
  uniform vec2 uSize;
  uniform vec2 uMouse;
  uniform float uMouseF;
  uniform float uTime;
  uniform float uAmp;
  uniform float uAlpha;
  uniform float uLight;
  uniform vec3 uTint;
  varying vec2 vUv;

  float box(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime;
    vec2 flow = vec2(
      sin(uv.y * 8.0 + t * 1.1) + 0.5 * sin(uv.y * 21.0 - t * 1.7 + uv.x * 4.0),
      cos(uv.x * 7.0 - t * 0.9) + 0.5 * cos(uv.x * 19.0 + t * 1.3 - uv.y * 5.0)
    );
    vec2 m = (uv - uMouse) * vec2(uSize.x / uSize.y, 1.0);
    float md = length(m);
    float wave = sin(md * 42.0 - t * 7.5) * exp(-md * 5.5) * uMouseF;
    vec2 dir = m / (md + 1e-4);
    vec2 disp = flow * uAmp + dir * wave * 0.03;
    vec2 tuv = clamp(uCrop.xy * (uv + disp) + uCrop.zw, 0.001, 0.999);
    vec2 ca = normalize(disp + 1e-5) * (length(disp) * 0.7 + 0.0012);
    vec3 col = vec3(
      texture2D(uTex, tuv + ca).r,
      texture2D(uTex, tuv).g,
      texture2D(uTex, tuv - ca).b
    );
    float sheen = smoothstep(0.0, 1.0, wave) * (1.0 - uLight * 0.7);
    col += (vec3(0.85) + uTint * 0.4) * sheen * 0.35;
    col += uTint * smoothstep(0.004, 0.04, uAmp) * 0.12 * (1.0 - uLight);
    vec2 px = (uv - 0.5) * uSize;
    float d = box(px, uSize * 0.5, 22.0);
    float a = smoothstep(1.0, -1.0, d) * uAlpha;
    gl_FragColor = vec4(col * a, a);
  }`;

const POINT_VERT = `
  #define PI 3.14159265
  uniform sampler2D uA;
  uniform sampler2D uB;
  uniform vec4 uCropA;
  uniform vec4 uCropB;
  uniform vec4 uRect;
  uniform vec2 uMouse;
  uniform float uMouseF;
  uniform float uT;
  uniform float uTime;
  uniform float uPx;
  uniform float uD;
  uniform float uSize;
  uniform float uShape;
  attribute vec2 aUvA;
  attribute vec2 aUvB;
  attribute vec4 aR;
  varying vec3 vC;
  varying float vGlow;

  vec3 home(vec2 uv) {
    return vec3(uRect.x + (uv.x - 0.5) * uRect.z, uRect.y + (uv.y - 0.5) * uRect.w, 0.0);
  }

  mat2 rot(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
  }

  vec3 form(vec4 r) {
    float R = uRect.w * 0.46;
    vec3 p;
    if (uShape < 0.5) {
      float th = r.x * 2.0 * PI;
      float ph = acos(2.0 * r.y - 1.0);
      p = vec3(sin(ph) * cos(th), cos(ph), sin(ph) * sin(th)) * R * (0.97 + 0.03 * r.z);
    } else if (uShape < 1.5) {
      float a = r.x * 2.0 * PI;
      float b = r.y * 2.0 * PI;
      float tube = R * 0.16 * (0.8 + 0.2 * r.z);
      p = vec3((R * 0.9 + tube * cos(b)) * cos(a), tube * sin(b), (R * 0.9 + tube * cos(b)) * sin(a));
    } else if (uShape < 2.5) {
      float y = (r.x - 0.5) * R * 2.05;
      float a = r.x * PI * 7.0 + step(0.5, r.y) * PI;
      float rad = R * 0.45;
      float k = r.w > 0.86 ? r.z * 2.0 - 1.0 : 1.0 + (r.z - 0.5) * 0.18;
      p = vec3(cos(a) * rad * k, y, sin(a) * rad * k);
    } else {
      float rad = pow(r.x, 0.55) * R * 1.3;
      float arm = floor(r.y * 3.0);
      float a = rad / R * 2.8 + arm * 2.0944 + (r.z - 0.5) * 0.6;
      p = vec3(cos(a) * rad, (r.w - 0.5) * R * 0.18 * (1.0 - r.x), sin(a) * rad);
    }
    p.xz = rot(uTime * 0.32) * p.xz;
    p.yz = rot(0.46) * p.yz;
    return p + vec3(uRect.x, uRect.y, 0.0);
  }

  vec3 liquid(vec3 p, float t) {
    return vec3(
      sin(p.y * 0.008 + t) + sin(p.z * 0.011 - t * 1.3),
      sin(p.z * 0.009 + t * 1.1) + sin(p.x * 0.007 + t * 0.7),
      sin(p.x * 0.010 - t * 0.8) + sin(p.y * 0.012 + t * 1.2)
    );
  }

  void main() {
    float dA = mix(aUvA.x * 0.75 + (1.0 - aUvA.y) * 0.25, aR.z, 0.3);
    float dB = mix((1.0 - aUvB.x) * 0.75 + aUvB.y * 0.25, aR.w, 0.3);
    float s1 = clamp(uT / 0.4 * 1.5 - dA * 0.5, 0.0, 1.0);
    float s2 = clamp((uT - 0.6) / 0.4 * 1.5 - (1.0 - dB) * 0.5, 0.0, 1.0);
    s1 = s1 * s1 * (3.0 - 2.0 * s1);
    s2 = s2 * s2 * (3.0 - 2.0 * s2);
    float m = s1 * (1.0 - s2);
    float e = s2;
    vec3 A = home(aUvA);
    vec3 B = home(aUvB);
    vec3 M = form(aR);
    vec3 swirlA = vec3(-(A.y - uRect.y), A.x - uRect.x, 0.0) * 0.6;
    vec3 swirlB = vec3(B.y - uRect.y, -(B.x - uRect.x), 0.0) * 0.6;
    vec3 p = s2 > 0.0
      ? mix(M, B, s2) + swirlB * sin(s2 * PI) + vec3(0.0, 0.0, uRect.w * 0.5) * sin(s2 * PI)
      : mix(A, M, s1) + swirlA * sin(s1 * PI) + vec3(0.0, 0.0, uRect.w * 0.5) * sin(s1 * PI);
    float churn = sin(s1 * PI) + sin(s2 * PI);
    p += liquid(p, uTime * 0.9 + aR.w * 6.0) * (churn * 0.07 + m * 0.006) * uRect.w;
    vec2 d = p.xy - uMouse;
    float dl = length(d);
    p.xy += d / (dl + 1.0) * exp(-dl * dl / 32000.0) * 110.0 * (0.25 + m) * uMouseF;
    vec3 cA = texture2D(uA, uCropA.xy * aUvA + uCropA.zw).rgb;
    vec3 cB = texture2D(uB, uCropB.xy * aUvB + uCropB.zw).rgb;
    vC = mix(cA, cB, smoothstep(0.15, 0.6, e));
    vGlow = m;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPx * (uD / -mv.z) * (1.0 - m * 0.12);
  }`;

const POINT_FRAG = `
  uniform float uAlpha;
  uniform float uLight;
  uniform vec3 uTint;
  varying vec3 vC;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.18, d) * uAlpha;
    float g = vGlow;
    vec3 dark = mix(vC, vC * 0.55 + uTint * 0.4 + 0.08, g) * (1.0 - g * 0.3);
    vec3 ink = mix(vC, uTint * 0.42, smoothstep(0.0, 0.6, g));
    vec3 c = mix(dark, ink, uLight);
    gl_FragColor = vec4(c * a, a * (1.0 - g * 0.75 * (1.0 - uLight)));
  }`;

const parseTint = (el) => getComputedStyle(el).getPropertyValue("--tint").trim().split(/\s+/).map((v) => Number(v) / 255);

export async function startMorph(state) {
  const section = document.querySelector(".work");
  const canvas = section.querySelector(".work__warp");
  const cases = [...section.querySelectorAll(".case")];
  if (!section.work || cases.length < 2) return;
  let THREE;
  let renderer;
  try {
    THREE = await import("three");
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  } catch {
    return;
  }
  if (!renderer.capabilities.maxVertexTextures) return;

  const loader = new THREE.TextureLoader();
  const textures = await Promise.all(
    cases.map((c) => new Promise((res) => {
      const img = c.querySelector(".case__shot img");
      loader.load(img.currentSrc || img.src, res, undefined, () => res(null));
    }))
  );
  if (textures.some((t) => !t)) return;
  for (const t of textures) {
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
  }
  const tints = cases.map(parseTint);

  const lite = state.lite;
  const GX = lite ? 200 : 320;
  const GY = lite ? 125 : 200;
  const N = GX * GY;
  const uvA = new Float32Array(N * 2);
  const uvB = new Float32Array(N * 2);
  const rnd = new Float32Array(N * 4);
  const order = new Uint32Array(N);
  for (let i = 0; i < N; i++) order[i] = i;
  for (let i = N - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const t = order[i]; order[i] = order[j]; order[j] = t;
  }
  for (let i = 0; i < N; i++) {
    uvA[i * 2] = ((i % GX) + 0.5) / GX;
    uvA[i * 2 + 1] = (((i / GX) | 0) + 0.5) / GY;
    const k = order[i];
    uvB[i * 2] = ((k % GX) + 0.5) / GX;
    uvB[i * 2 + 1] = (((k / GX) | 0) + 0.5) / GY;
    for (let c = 0; c < 4; c++) rnd[i * 4 + c] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  geo.setAttribute("aUvA", new THREE.BufferAttribute(uvA, 2));
  geo.setAttribute("aUvB", new THREE.BufferAttribute(uvB, 2));
  geo.setAttribute("aR", new THREE.BufferAttribute(rnd, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

  const rect = new THREE.Vector4(0, 0, 1, 1);
  const mouse = new THREE.Vector2(-1e5, -1e5);
  const mouseUv = new THREE.Vector2(-5, -5);
  const tint = new THREE.Color(tints[0][0], tints[0][1], tints[0][2]);
  const blend = {
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  };

  const pointU = {
    uA: { value: textures[0] },
    uB: { value: textures[1] },
    uCropA: { value: new THREE.Vector4(1, 1, 0, 0) },
    uCropB: { value: new THREE.Vector4(1, 1, 0, 0) },
    uRect: { value: rect },
    uMouse: { value: mouse },
    uMouseF: { value: 0 },
    uT: { value: 0 },
    uTime: { value: 0 },
    uPx: { value: 1 },
    uD: { value: 1 },
    uSize: { value: 1 },
    uShape: { value: 0 },
    uAlpha: { value: 0 },
    uLight: { value: 0 },
    uTint: { value: tint },
  };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: pointU, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, ...blend }));
  points.frustumCulled = false;

  const planeU = {
    uTex: { value: textures[0] },
    uCrop: { value: new THREE.Vector4(1, 1, 0, 0) },
    uSize: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: mouseUv },
    uMouseF: { value: 0 },
    uTime: { value: 0 },
    uAmp: { value: 0 },
    uAlpha: { value: 1 },
    uLight: { value: 0 },
    uTint: { value: tint },
  };
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: planeU, vertexShader: PLANE_VERT, fragmentShader: PLANE_FRAG, ...blend }));

  const scene = new THREE.Scene();
  scene.add(plane, points);
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 10000);

  const crops = textures.map(() => new THREE.Vector4(1, 1, 0, 0));
  const cropFor = (tex, out) => {
    const img = tex.image;
    const ia = img.width / img.height;
    const ra = rect.z / rect.w;
    if (ia > ra) out.set(ra / ia, 1, (1 - ra / ia) / 2, 0);
    else out.set(1, ia / ra, 0, 1 - ia / ra);
  };

  const shot = cases[0].querySelector(".case__shot");
  const layout = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.25 : 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const D = (h / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, 0, D);
    camera.near = 1;
    camera.far = D * 6;
    camera.updateProjectionMatrix();
    const c = canvas.getBoundingClientRect();
    const r = shot.getBoundingClientRect();
    rect.set(r.left + r.width / 2 - (c.left + c.width / 2), -(r.top + r.height / 2 - (c.top + c.height / 2)), r.width, r.height);
    plane.position.set(rect.x, rect.y, 0);
    plane.scale.set(rect.z, rect.w, 1);
    planeU.uSize.value.set(rect.z, rect.w);
    pointU.uD.value = D;
    pointU.uPx.value = renderer.getPixelRatio();
    pointU.uSize.value = (rect.z / GX) * 1.5;
    textures.forEach((t, i) => cropFor(t, crops[i]));
  };
  layout();
  addEventListener("resize", layout);
  new ResizeObserver(layout).observe(canvas);

  let mx = -1e5, my = -1e5, speed = 0, lastX = 0, lastY = 0;
  section.addEventListener("pointermove", (e) => {
    const c = canvas.getBoundingClientRect();
    mx = e.clientX - (c.left + c.width / 2);
    my = -(e.clientY - (c.top + c.height / 2));
    speed = Math.min(1, speed + Math.hypot(e.clientX - lastX, e.clientY - lastY) / 120);
    lastX = e.clientX;
    lastY = e.clientY;
  }, { passive: true });
  section.addEventListener("pointerleave", () => { mx = my = -1e5; });

  let visible = false;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(section);
  let time = 0;
  let last = performance.now();
  let ready = false;
  const target = new THREE.Color();

  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible || !section.classList.contains("is-3d")) return;
    if (!state.paused) time += dt;
    const { i, t } = section.work.seg(section.work.f);

    mouse.x += (mx - mouse.x) * 0.2;
    mouse.y += (my - mouse.y) * 0.2;
    if (mx < -1e4) mouse.set(-1e5, -1e5);
    mouseUv.set((mouse.x - rect.x) / rect.z + 0.5, (mouse.y - rect.y) / rect.w + 0.5);
    speed *= 0.94;
    const mf = 0.35 + speed * 0.65;

    const light = document.documentElement.dataset.theme === "light" ? 1 : 0;
    const ta = tints[i], tb = tints[i + 1];
    target.setRGB(ta[0] + (tb[0] - ta[0]) * t, ta[1] + (tb[1] - ta[1]) * t, ta[2] + (tb[2] - ta[2]) * t);
    tint.lerp(target, 0.1);

    pointU.uA.value = textures[i];
    pointU.uB.value = textures[i + 1];
    pointU.uCropA.value.copy(crops[i]);
    pointU.uCropB.value.copy(crops[i + 1]);
    pointU.uT.value = t;
    pointU.uTime.value = time;
    pointU.uShape.value = i % 4;
    pointU.uMouseF.value = mf;
    pointU.uLight.value = light;
    const pa = Math.min(1, t / 0.05) * Math.min(1, (1 - t) / 0.05);
    pointU.uAlpha.value = pa;
    points.visible = pa > 0.001;

    const showB = t >= 0.5;
    const k = showB ? i + 1 : i;
    planeU.uTex.value = textures[k];
    planeU.uCrop.value.copy(crops[k]);
    const melt = showB ? 1 - Math.min(1, (t - 0.88) / 0.1) : Math.min(1, (t - 0.01) / 0.1);
    const m = Math.max(0, Math.min(1, melt));
    planeU.uAlpha.value = 1 - m;
    planeU.uAmp.value = 0.0022 + 0.04 * m * m;
    planeU.uTime.value = time;
    planeU.uMouseF.value = mf;
    planeU.uLight.value = light;
    plane.visible = planeU.uAlpha.value > 0.001;

    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      section.classList.add("gl-ready");
    }
  };
  requestAnimationFrame(frame);
}
