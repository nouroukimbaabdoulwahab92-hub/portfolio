// =========================================================
// Globe 3D de l'accueil (Three.js / WebGL)
// - des milliers de points dessinent les continents
// - la caméra plonge vers l'Afrique de l'Ouest au chargement
// - les corridors logistiques s'allument, des « colis » lumineux circulent
// - on peut faire tourner le globe à la souris ou au doigt
// Sans WebGL, ou si l'appareil demande moins d'animations,
// la carte SVG reste affichée à la place.
// =========================================================
import * as THREE from "three";
import { LAND, LAKES } from "./land-data.js";

const root = document.querySelector(".hero__globe");
const canvas = root && root.querySelector(".globe__canvas");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglOK() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch { return false; }
}

if (root && canvas && webglOK()) start();

function start() {
  const DEG = Math.PI / 180;
  const R = 1.6;                                   // rayon du globe
  const ORANGE = new THREE.Color("#ff7a1a");
  const SAND = new THREE.Color("#ffd2a6");
  const SEA = new THREE.Color("#6b6660");

  /* ---------- Rendu, scène, caméra ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  const CAM_END = 5.6, CAM_START = 15;
  camera.position.set(0, 0, reduceMotion ? CAM_END : CAM_START);

  const world = new THREE.Group();                // tout ce qui tourne avec la Terre
  scene.add(world);

  /* ---------- Masque des terres (carte 720 x 360) ---------- */
  const MW = 720, MH = 360;
  const mc = document.createElement("canvas");
  mc.width = MW; mc.height = MH;
  const mx = mc.getContext("2d", { willReadFrequently: true });
  const draw = (poly, fill) => {
    for (const off of [-360, 0, 360]) {
      mx.beginPath();
      mx.moveTo(((poly[0] + 180 + off) / 360) * MW, ((90 - poly[1]) / 180) * MH);
      for (let i = 2; i < poly.length; i += 2) mx.lineTo(((poly[i] + 180 + off) / 360) * MW, ((90 - poly[i + 1]) / 180) * MH);
      mx.closePath();
      mx.fillStyle = fill;
      mx.fill();
    }
  };
  LAND.forEach((p) => draw(p, "#fff"));
  LAKES.forEach((p) => draw(p, "#000"));
  const mask = mx.getImageData(0, 0, MW, MH).data;
  const isLand = (lon, lat) => {
    const x = Math.min(MW - 1, Math.max(0, Math.floor(((lon + 180) / 360) * MW)));
    const y = Math.min(MH - 1, Math.max(0, Math.floor(((90 - lat) / 180) * MH)));
    return mask[(y * MW + x) * 4] > 128;
  };

  // latitude / longitude -> point sur la sphère (longitude 0 face à la caméra)
  const toVec = (lon, lat, r = R) => {
    const p = lat * DEG, l = lon * DEG;
    return new THREE.Vector3(Math.cos(p) * Math.sin(l) * r, Math.sin(p) * r, Math.cos(p) * Math.cos(l) * r);
  };

  /* ---------- Les points du globe (sphère de Fibonacci) ---------- */
  const N = window.innerWidth < 700 ? 11000 : 18000;
  const pos = new Float32Array(N * 3), aLand = new Float32Array(N), aRand = new Float32Array(N);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(1 - y * y), th = golden * i;
    const x = Math.cos(th) * rad, z = Math.sin(th) * rad;
    const lat = Math.asin(y) / DEG, lon = Math.atan2(x, z) / DEG;
    pos.set([x * R, y * R, z * R], i * 3);
    aLand[i] = isLand(lon, lat) ? 1 : 0;
    aRand[i] = Math.random();
  }
  const dotsGeo = new THREE.BufferGeometry();
  dotsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  dotsGeo.setAttribute("aLand", new THREE.BufferAttribute(aLand, 1));
  dotsGeo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));

  const uniforms = {
    uTime: { value: 0 },
    uPixel: { value: renderer.getPixelRatio() },
    uLand: { value: SAND },
    uSea: { value: SEA },
    uHot: { value: ORANGE },
    uFocus: { value: toVec(-3, 10, 1) },          // l'Afrique de l'Ouest brille plus fort
  };
  const dots = new THREE.Points(dotsGeo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime, uPixel;
      uniform vec3 uFocus;
      attribute float aLand, aRand;
      varying float vLand, vFront, vRand, vHot;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * position);
        vFront = n.z;
        vLand = aLand;
        vRand = aRand;
        vHot = smoothstep(0.86, 0.985, dot(normalize(position), uFocus)) * aLand;
        float size = mix(1.2, 2.5, aLand) * mix(0.55, 1.0, smoothstep(-0.3, 0.9, n.z));
        size *= 1.0 + vHot * 0.5;
        gl_PointSize = size * uPixel * (7.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uLand, uSea, uHot;
      varying float vLand, vFront, vRand, vHot;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.1, d);
        float front = smoothstep(-0.25, 0.55, vFront);
        float twinkle = 0.8 + 0.2 * sin(uTime * 1.7 + vRand * 60.0);
        vec3 col = mix(uSea, uLand, vLand);
        col = mix(col, uHot, vHot * (0.7 + 0.3 * sin(uTime * 2.0 + vRand * 20.0)));
        float a = soft * mix(0.04, 1.0, front) * mix(0.22, 0.95, vLand) * twinkle;
        gl_FragColor = vec4(col, a);
      }`,
  }));
  world.add(dots);

  /* ---------- Corps du globe + halo d'atmosphère ---------- */
  // corps opaque et sombre : il cache les points de la face arrière, avec un léger liseré orange au bord
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(R * 0.985, 64, 64),
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: ORANGE } },
      vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uColor; varying vec3 vN;
        void main(){ float rim = pow(1.0 - max(vN.z, 0.0), 3.0);
          vec3 base = vec3(0.028, 0.026, 0.03) + vec3(0.02, 0.012, 0.006) * vN.y;
          gl_FragColor = vec4(base + uColor * rim * 0.22, 1.0); }`,
    })
  );
  body.renderOrder = 0;
  dots.renderOrder = 1;
  world.add(body);

  // halo : un disque toujours face à la caméra, transparent au centre, lumineux au bord du globe
  const haloTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    grd.addColorStop(0, "rgba(255,122,26,0)");
    grd.addColorStop(0.74, "rgba(255,122,26,0)");
    grd.addColorStop(0.8, "rgba(255,140,50,.42)");
    grd.addColorStop(0.86, "rgba(255,122,26,.16)");
    grd.addColorStop(1, "rgba(255,122,26,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 512);
    return new THREE.CanvasTexture(c);
  })();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar((2 * R * 1.03) / 0.8);
  halo.renderOrder = -1;
  scene.add(halo);

  /* ---------- Villes et corridors ---------- */
  const CITIES = {
    abidjan: [-4.0, 5.35], ferke: [-5.2, 9.6], bamako: [-8.0, 12.65], ouaga: [-1.53, 12.37],
    niamey: [2.11, 13.51], nouakchott: [-15.98, 18.08], nouadhibou: [-17.03, 20.94], dakhla: [-15.93, 23.68],
    // grands ports reliés au port d'Abidjan (flux maritimes, décoratifs)
    rotterdam: [4.48, 51.92], shanghai: [121.47, 31.23], newyork: [-74.0, 40.71], santos: [-46.33, -23.96],
  };
  const ROUTES = [
    ["abidjan", "ferke", 1], ["ferke", "ouaga", 1], ["ouaga", "niamey", 1], ["ferke", "bamako", 1],
    ["bamako", "ouaga", 1], ["dakhla", "nouadhibou", 1], ["nouadhibou", "nouakchott", 1], ["nouakchott", "bamako", 1],
    ["abidjan", "rotterdam", 0], ["abidjan", "shanghai", 0], ["abidjan", "newyork", 0], ["abidjan", "santos", 0],
  ];

  const arcMat = (delay, speed, regional) => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: uniforms.uTime,
      uDraw: { value: reduceMotion ? 1 : 0 },
      uSpeed: { value: speed },
      uOffset: { value: Math.random() },
      uColor: { value: ORANGE },
      uBase: { value: regional ? 0.55 : 0.28 },
    },
    vertexShader: `varying float vT; void main(){ vT = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uDraw, uSpeed, uOffset, uBase; uniform vec3 uColor; varying float vT;
      void main(){
        if (vT > uDraw) discard;
        float head = fract(uTime * uSpeed + uOffset);
        float d = vT - head;
        float trail = smoothstep(-0.28, 0.0, d) * step(d, 0.0);
        float a = uBase + trail * 1.4;
        gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.93, 0.8), trail * 0.6), a);
      }`,
  });

  const arcs = [];
  const packetTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,245,230,1)");
    grd.addColorStop(0.25, "rgba(255,170,90,.9)");
    grd.addColorStop(1, "rgba(255,122,26,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  ROUTES.forEach(([a, b, regional], i) => {
    const A = toVec(...CITIES[a]), B = toVec(...CITIES[b]);
    const dist = A.distanceTo(B) / R;                // 0..2
    const lift = regional ? 0.05 + dist * 0.55 : 0.12 + dist * 0.32;
    const mid = A.clone().add(B).normalize().multiplyScalar(R * (1 + lift));
    const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
    const speed = regional ? 0.34 + Math.random() * 0.12 : 0.14 + Math.random() * 0.05;
    const mat = arcMat(i * 0.12, speed, regional);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, regional ? 48 : 96, regional ? 0.0065 : 0.0045, 6, false), mat);
    world.add(tube);
    const packet = new THREE.Sprite(new THREE.SpriteMaterial({ map: packetTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    packet.scale.setScalar(regional ? 0.085 : 0.07);
    world.add(packet);
    arcs.push({ curve, mat, packet, delay: 0.9 + i * 0.16, regional });
  });

  /* ---------- Repères des villes (anneaux qui pulsent) ---------- */
  const markers = [];
  const ringGeo = new THREE.RingGeometry(0.022, 0.028, 40);
  const dotGeo = new THREE.CircleGeometry(0.013, 24);
  const Z = new THREE.Vector3(0, 0, 1);
  Object.entries(CITIES).forEach(([key, [lon, lat]], i) => {
    const home = key === "abidjan";
    const p = toVec(lon, lat, R * 1.002);
    const q = new THREE.Quaternion().setFromUnitVectors(Z, p.clone().normalize());
    const dotM = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: home ? 0xffffff : 0xffb070, transparent: true, depthWrite: false }));
    dotM.position.copy(p); dotM.quaternion.copy(q);
    if (home) dotM.scale.setScalar(1.6);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    ring.position.copy(p); ring.quaternion.copy(q);
    world.add(dotM, ring);
    markers.push({ ring, phase: i * 0.37, home });
  });

  /* ---------- Étiquettes HTML qui suivent les villes ---------- */
  const labels = [...root.querySelectorAll(".globe__label")].map((el) => ({
    el,
    p: toVec(...CITIES[el.dataset.city], R * 1.01),
  }));

  /* ---------- Champ d'étoiles en arrière-plan ---------- */
  const SN = 1400;
  const sp = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(18 + Math.random() * 30);
    sp.set([v.x, v.y, v.z], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffe3c8, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(stars);

  /* ---------- Orientation : l'Afrique de l'Ouest face à nous ---------- */
  const BASE_Y = 6 * DEG;          // longitude visée : -6° (Côte d'Ivoire)
  const BASE_X = 13 * DEG;         // latitude visée : ~13° N
  let rotY = BASE_Y - (reduceMotion ? 0 : 2.4), rotX = BASE_X, velY = 0, velX = 0;
  world.rotation.order = "XYZ";

  /* ---------- Souris / doigt ---------- */
  let dragging = false, lastX = 0, lastY = 0, idle = 0;
  const pointer = { x: 0, y: 0 };
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    root.classList.add("is-grabbing");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    velY = (e.clientX - lastX) * 0.0045;
    velX = (e.clientY - lastY) * 0.0035;
    rotY += velY; rotX += velX;
    lastX = e.clientX; lastY = e.clientY; idle = 0;
  });
  const release = () => { dragging = false; root.classList.remove("is-grabbing"); };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX / window.innerWidth - 0.5;
    pointer.y = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });

  /* ---------- Taille ---------- */
  let W = 0, H = 0;
  function resize() {
    const r = root.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(root);
  resize();

  /* ---------- Visible ou non (on n'anime pas hors écran) ---------- */
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }).observe(root);

  /* ---------- Boucle d'animation ---------- */
  const clock = new THREE.Clock();
  let t = 0, intro = reduceMotion ? 1 : 0;
  const tmp = new THREE.Vector3(), tmpN = new THREE.Vector3(), camDir = new THREE.Vector3();
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  root.classList.add("has-webgl");

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const paused = document.documentElement.classList.contains("is-paused");
    if (!visible) return;
    if (!paused && !reduceMotion) t += dt;
    uniforms.uTime.value = t;

    // intro : la caméra plonge, le globe finit sa rotation
    const siteReady = document.documentElement.classList.contains("is-ready");
    if (intro < 1 && !paused && siteReady) intro = Math.min(1, intro + dt / 2.8);
    if (!siteReady && !reduceMotion) t = 0;      // les corridors attendent la fin de l'écran d'intro
    const k = easeInOut(intro);

    // défilement : en quittant l'accueil, le globe s'éloigne et tourne
    const box = root.getBoundingClientRect();
    const s = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height)));

    camera.position.z = THREE.MathUtils.lerp(CAM_START, CAM_END, reduceMotion ? 1 : k) + s * 2.2;
    camera.position.x += ((pointer.x * 0.35) - camera.position.x) * 0.05;
    camera.position.y += ((-pointer.y * 0.25) - camera.position.y) * 0.05;
    camera.lookAt(0, 0, 0);

    // rotation : inertie après un glisser, puis retour doux vers l'Afrique
    if (!dragging) {
      velY *= 0.94; velX *= 0.94;
      rotY += velY; rotX += velX;
      idle += dt;
      const sway = reduceMotion ? 0 : Math.sin(t * 0.18) * 0.22;
      const targetY = BASE_Y + sway + s * 0.9;
      const pull = intro < 1 ? 0.06 : (idle > 1.2 ? 0.02 : 0.004);
      rotY += (targetY - rotY) * pull;
      rotX += (BASE_X - rotX) * 0.03;
    }
    rotX = THREE.MathUtils.clamp(rotX, -0.6, 0.9);
    world.rotation.set(rotX, rotY, 0);
    stars.rotation.y = t * 0.01 + pointer.x * 0.05;
    stars.rotation.x = pointer.y * 0.04;

    // corridors qui se dessinent puis colis qui circulent
    arcs.forEach((a) => {
      const draw = reduceMotion ? 1 : easeOut(Math.min(1, Math.max(0, (t - a.delay) / 1.1)));
      a.mat.uniforms.uDraw.value = draw;
      const head = (t * a.mat.uniforms.uSpeed.value + a.mat.uniforms.uOffset.value) % 1;
      a.curve.getPoint(head, a.packet.position);
      a.packet.material.opacity = draw >= 1 ? 1 : 0;
    });

    // anneaux des villes
    markers.forEach((m) => {
      const ph = ((t * (m.home ? 0.7 : 0.5) + m.phase) % 1);
      m.ring.scale.setScalar(1 + ph * (m.home ? 1.9 : 1.1));
      m.ring.material.opacity = (1 - ph) * (intro >= 1 ? 1 : intro);
    });

    renderer.render(scene, camera);

    // étiquettes : position à l'écran, cachées quand la ville passe derrière
    camera.getWorldDirection(camDir);
    labels.forEach((l) => {
      tmp.copy(l.p).applyMatrix4(world.matrixWorld);
      tmpN.copy(tmp).normalize();
      const facing = -tmpN.dot(camDir);
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * W, y = (-tmp.y * 0.5 + 0.5) * H;
      const show = facing > 0.25 && intro > 0.85 && s < 0.6;
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      l.el.classList.toggle("is-on", show);
    });
  }
  frame();
}
