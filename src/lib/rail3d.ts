/**
 * The homepage 3D rail: a brass clothes rail with walnut hangers, each holding a
 * piece's photo as a print. Drag (or use the keys) to slide along it; the prints
 * swing as the rail moves. Tap the centred print to open the piece.
 *
 * Browser-only. Uses three.js's WebGPU renderer, which runs on WebGPU where the
 * browser has it and falls back to WebGL2 everywhere else. Everything imports
 * from "three/webgpu" so the page never ships two copies of three.js core.
 */
import {
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  BoxGeometry,
  PointLight,
  Raycaster,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Texture,
  TextureLoader,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGPURenderer,
} from "three/webgpu";

export type RailPiece = { id: string; image: string; name: string };

export type RailApi = {
  /** "webgpu" or "webgl", whichever the renderer ended up using. */
  backend: string;
  go: (index: number) => void;
  next: () => void;
  prev: () => void;
  destroy: () => void;
};

type Options = {
  onIndexChange: (index: number) => void;
  onOpen: (index: number) => void;
  /** Skip WebGPU and use the WebGL2 backend. */
  forceWebGL?: boolean;
  /**
   * Called once if drawing fails after start-up (a GPU error, a lost device, or a
   * texture the GPU won't take). The caller can then restart with forceWebGL.
   */
  onFail?: (err: unknown) => void;
};

// Layout, in scene units.
const SPACING = 2.05; // between hangers
const RAIL_Y = 1.15;
const CARD_W = 1.5;
const CARD_H = 2.0; // 3:4, like the product photos
const CARD_TOP = -0.6; // below the rail, where the hanger's clips hold it
const BRASS = "#C9A45C";
const WALNUT = "#5B3E2A";
const PAPER = "#ECE7DD";

/** Crop a photo to cover the card, like CSS object-fit: cover. */
function cover(tex: Texture, aspect: number) {
  const img = tex.image as { width?: number; height?: number };
  if (!img?.width || !img?.height) return;
  const a = img.width / img.height;
  if (a > aspect) {
    tex.repeat.set(aspect / a, 1);
    tex.offset.set((1 - aspect / a) / 2, 0);
  } else {
    tex.repeat.set(1, a / aspect);
    tex.offset.set(0, (1 - a / aspect) / 2);
  }
}

/** Hanger, built once and shared: a brass hook over the rail, walnut shoulders, two clips. */
function hangerParts(brass: MeshStandardMaterial, walnut: MeshStandardMaterial) {
  // The hook wraps the rail (whose centre is the hanger's pivot, at 0,0).
  const r = 0.062;
  const hook = new CatmullRomCurve3([
    new Vector3(-r, -0.34, 0),
    new Vector3(-r, -0.14, 0),
    new Vector3(-r, 0, 0),
    new Vector3(-r * 0.7, r * 0.7, 0),
    new Vector3(0, r, 0),
    new Vector3(r * 0.7, r * 0.7, 0),
    new Vector3(r, 0, 0),
    new Vector3(r * 0.85, -0.035, 0),
  ]);
  const shoulders = new CatmullRomCurve3([
    new Vector3(-0.8, CARD_TOP + 0.02, 0),
    new Vector3(-0.42, -0.44, 0),
    new Vector3(-r, -0.35, 0),
    new Vector3(0.3, -0.4, 0),
    new Vector3(0.8, CARD_TOP + 0.02, 0),
  ]);
  const geos = {
    hook: new TubeGeometry(hook, 48, 0.011, 8, false),
    shoulders: new TubeGeometry(shoulders, 64, 0.03, 12, false),
    clip: new BoxGeometry(0.1, 0.12, 0.05),
  };
  const build = () => {
    const g = new Group();
    g.add(new Mesh(geos.hook, brass));
    g.add(new Mesh(geos.shoulders, walnut));
    for (const x of [-0.58, 0.58]) {
      const clip = new Mesh(geos.clip, brass);
      clip.position.set(x, CARD_TOP - 0.02, 0.02);
      g.add(clip);
    }
    return g;
  };
  return { geos, build };
}

export async function createRailScene(
  host: HTMLElement,
  pieces: RailPiece[],
  { onIndexChange, onOpen, forceWebGL = false, onFail }: Options,
): Promise<RailApi> {
  const renderer = new WebGPURenderer({ antialias: true, alpha: true, forceWebGL });
  await renderer.init();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(new Color(0x000000), 0);
  const backend = (renderer as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend?.isWebGPUBackend
    ? "webgpu"
    : "webgl";

  // WebGPU reports most failures asynchronously; treat any of them as a reason to
  // hand over to WebGL rather than show an empty rail.
  let failed = false;
  let destroyed = false;
  const fail = (err: unknown) => {
    if (failed || destroyed) return;
    failed = true;
    setRunning(false);
    onFail?.(err);
  };
  const device = (renderer as unknown as { backend?: { device?: GPUDevice } }).backend?.device;
  // Some WebGPU calls (texture uploads, buffer creation) fail inside promises
  // three.js doesn't await, so they surface as uncaught page errors instead.
  const isGpuError = (x: unknown) => /GPU(Queue|Device|Buffer|Texture|Adapter)/.test(String((x as Error)?.message ?? x));
  const onWinError = (ev: ErrorEvent) => isGpuError(ev.error ?? ev.message) && fail(ev.error ?? ev.message);
  const onRejection = (ev: PromiseRejectionEvent) => isGpuError(ev.reason) && fail(ev.reason);
  if (backend === "webgpu") {
    window.addEventListener("error", onWinError);
    window.addEventListener("unhandledrejection", onRejection);
    if (device) {
      device.addEventListener("uncapturederror", (ev) => fail((ev as GPUUncapturedErrorEvent).error));
      device.lost.then((info) => fail(info));
    }
  }

  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.touchAction = "pan-y"; // vertical swipes still scroll the page
  canvas.style.cursor = "grab";
  host.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const lookAt = new Vector3(0, -0.25, 0);

  scene.add(new HemisphereLight(0xfff1dd, 0x15120e, 1.1));
  const key = new DirectionalLight(0xffe7c4, 2.4);
  key.position.set(-3, 4, 6);
  scene.add(key);
  const rim = new PointLight(0xffd9a0, 6, 12);
  rim.position.set(2.5, 2.4, 2.5);
  scene.add(rim);

  const brass = new MeshStandardMaterial({ color: BRASS, metalness: 0.6, roughness: 0.32 });
  const walnut = new MeshStandardMaterial({ color: WALNUT, metalness: 0.05, roughness: 0.55 });
  const paper = new MeshStandardMaterial({ color: PAPER, metalness: 0, roughness: 0.9 });
  const hanger = hangerParts(brass, walnut);

  // The rail: a brass bar hung from the ceiling by two rods, with ball finials.
  const rail = new Group();
  scene.add(rail);
  const n = pieces.length;
  const x0 = -SPACING * 0.85;
  const x1 = (n - 1) * SPACING + SPACING * 0.85;
  const barGeo = new CylinderGeometry(0.035, 0.035, x1 - x0, 24);
  const bar = new Mesh(barGeo, brass);
  bar.rotation.z = Math.PI / 2;
  bar.position.set((x0 + x1) / 2, RAIL_Y, 0);
  rail.add(bar);
  const rodGeo = new CylinderGeometry(0.018, 0.018, 4, 12);
  const ballGeo = new SphereGeometry(0.065, 20, 14);
  for (const x of [x0, x1]) {
    const rod = new Mesh(rodGeo, brass);
    rod.position.set(x + (x === x0 ? 0.25 : -0.25), RAIL_Y + 2, 0);
    rail.add(rod);
    const ball = new Mesh(ballGeo, brass);
    ball.position.set(x, RAIL_Y, 0);
    rail.add(ball);
  }

  // One hanger and print per piece. Each swings about its hook on the rail.
  const loader = new TextureLoader();
  loader.setCrossOrigin("anonymous");
  const cardGeo = new PlaneGeometry(CARD_W, CARD_H);
  const backGeo = new BoxGeometry(CARD_W + 0.06, CARD_H + 0.06, 0.02);
  const swings: { pivot: Group; photo: Mesh; mat: MeshBasicMaterial; angle: number; spin: number; lift: number }[] = [];
  const textures: Texture[] = [];
  pieces.forEach((p, i) => {
    const pivot = new Group();
    pivot.position.set(i * SPACING, RAIL_Y, 0);
    pivot.add(hanger.build());
    const back = new Mesh(backGeo, paper);
    back.position.set(0, CARD_TOP - CARD_H / 2, -0.012);
    pivot.add(back);
    const mat = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const photo = new Mesh(cardGeo, mat);
    photo.position.set(0, CARD_TOP - CARD_H / 2, 0.001);
    photo.userData.index = i;
    pivot.add(photo);
    loader.load(p.image, (tex) => {
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = 8;
      cover(tex, CARD_W / CARD_H);
      mat.map = tex;
      mat.needsUpdate = true;
      textures.push(tex);
    });
    rail.add(pivot);
    swings.push({ pivot, photo, mat, angle: 0, spin: 0, lift: 0 });
  });

  // ---- motion state -----------------------------------------------------------
  let pos = 0; // current position along the rail, in pieces
  let vel = 0; // pieces per second
  let prevVel = 0;
  let target: number | null = 0; // where to settle; null while coasting
  let active = 0;
  let hovered = -1;
  let dragging = false;
  let dragMoved = 0;
  let lastX = 0;
  let lastT = 0;
  let width = 1;
  const clampPos = (v: number) => Math.max(-0.35, Math.min(n - 1 + 0.35, v));

  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const pick = (e: PointerEvent): number => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(swings.map((s) => s.photo), false)[0];
    return hit ? (hit.object.userData.index as number) : -1;
  };

  const onDown = (e: PointerEvent) => {
    dragging = true;
    dragMoved = 0;
    lastX = e.clientX;
    lastT = performance.now();
    target = null;
    vel = 0;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) {
      hovered = pick(e);
      canvas.style.cursor = hovered >= 0 ? "pointer" : "grab";
      return;
    }
    const now = performance.now();
    const dx = e.clientX - lastX;
    const units = dx / (width / visibleUnits()) / SPACING; // px → pieces
    pos = clampPos(pos - units);
    const dt = Math.max(1, now - lastT) / 1000;
    vel = 0.7 * vel + 0.3 * (-units / dt);
    dragMoved += Math.abs(dx);
    lastX = e.clientX;
    lastT = now;
  };
  const onUp = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    canvas.style.cursor = "grab";
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    if (dragMoved < 6) {
      // A tap: open the centred piece, or bring another one to the centre.
      vel = 0;
      const i = pick(e);
      if (i === active) onOpen(i);
      else if (i >= 0) target = i;
      else target = Math.round(pos);
    }
    // otherwise coast on the release velocity, then settle
  };
  const onWheel = (e: WheelEvent) => {
    // Only sideways scrolling moves the rail; vertical scrolling stays with the page.
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    target = null;
    pos = clampPos(pos + e.deltaX / 400);
    vel = e.deltaX / 400 / 0.016;
  };
  const onLeave = () => {
    hovered = -1;
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  // ---- sizing ------------------------------------------------------------------
  let aspect = 1;
  const visibleUnits = () => 2 * camera.position.distanceTo(lookAt) * Math.tan((camera.fov * Math.PI) / 360) * aspect;
  const resize = () => {
    const r = host.getBoundingClientRect();
    width = Math.max(1, r.width);
    const height = Math.max(1, r.height);
    aspect = width / height;
    camera.aspect = aspect;
    // Narrow screens step back a little so the centred print and a sliver of its
    // neighbours fit; wide screens show four or five hangers.
    const dist = aspect < 0.9 ? 6.4 : aspect < 1.4 ? 7.0 : 6.7;
    camera.position.set(0, 0.15, dist);
    camera.lookAt(lookAt);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ---- frame loop --------------------------------------------------------------
  let last = performance.now();
  const frame = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    if (!dragging) {
      if (target === null) {
        // coast with friction, then pick the nearest piece
        pos = clampPos(pos + vel * dt);
        vel *= Math.exp(-4 * dt);
        if (Math.abs(vel) < 0.35) target = Math.round(pos);
      } else {
        // critically damped spring to the target
        const k = 38;
        const c = 2 * Math.sqrt(k);
        vel += (k * (target - pos) - c * vel) * dt;
        pos += vel * dt;
      }
    }
    const accel = (vel - prevVel) / Math.max(dt, 1e-3);
    prevVel = vel;

    rail.position.x = -pos * SPACING;
    const nearest = Math.max(0, Math.min(n - 1, Math.round(pos)));
    if (nearest !== active) {
      active = nearest;
      onIndexChange(active);
    }

    swings.forEach((s, i) => {
      // Pendulum: pushed back by the rail's acceleration, plus a faint breeze.
      const breeze = Math.sin(t * 0.7 + i * 1.7) * 0.012;
      const push = -accel * 0.018;
      s.spin += (-26 * (s.angle - breeze) - 3.2 * s.spin + push) * dt;
      s.angle += s.spin * dt;
      s.angle = Math.max(-0.5, Math.min(0.5, s.angle));
      s.pivot.rotation.z = s.angle;

      // The centred print comes forward and lights up; the rest fan back a little.
      const d = i - pos;
      const focus = Math.max(0, 1 - Math.abs(d));
      const wantLift = focus * 0.55 + (i === hovered ? 0.12 : 0);
      s.lift += (wantLift - s.lift) * Math.min(1, dt * 8);
      s.pivot.position.z = s.lift;
      s.pivot.rotation.y = Math.max(-0.35, Math.min(0.35, -d * 0.16));
      const shade = 0.62 + 0.38 * focus;
      s.mat.color.setRGB(shade, shade, shade);
    });

    try {
      renderer.render(scene, camera);
    } catch (err) {
      fail(err);
    }
  };

  // Only animate while the rail is on screen and the tab is visible.
  let running = false;
  const setRunning = (on: boolean) => {
    if (on === running) return;
    running = on;
    last = performance.now();
    renderer.setAnimationLoop(on ? frame : null);
  };
  let onScreen = true;
  const io = new IntersectionObserver((es) => {
    onScreen = es.some((e) => e.isIntersecting);
    setRunning(onScreen && !document.hidden);
  });
  io.observe(host);
  const onVis = () => setRunning(onScreen && !document.hidden);
  document.addEventListener("visibilitychange", onVis);
  setRunning(true);
  onIndexChange(0);

  const go = (i: number) => {
    target = Math.max(0, Math.min(n - 1, i));
  };

  return {
    backend,
    go,
    next: () => go((target ?? active) + 1),
    prev: () => go((target ?? active) - 1),
    destroy: () => {
      setRunning(false);
      destroyed = true;
      window.removeEventListener("error", onWinError);
      window.removeEventListener("unhandledrejection", onRejection);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      textures.forEach((t) => t.dispose());
      scene.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mm) => {
          (mm as MeshBasicMaterial).map?.dispose?.();
          mm.dispose();
        });
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}

