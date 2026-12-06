const METALS = {
  1: { color: 0xf5c04a, scale: 1.15 },
  2: { color: 0xd8dce4, scale: 1 },
  3: { color: 0xcd7f32, scale: 0.95 },
};

const CUP_PROFILE = [
  [0, 0.55], [0.12, 0.55], [0.09, 0.8], [0.14, 1.0], [0.42, 1.12],
  [0.62, 1.4], [0.72, 1.75], [0.76, 2.05], [0.7, 2.05], [0.66, 1.75],
  [0.56, 1.45], [0, 1.25],
];

function buildTrophy(THREE, { color, scale }) {
  const metal = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.22 });
  const plinth = new THREE.MeshStandardMaterial({ color: 0x1b1b2e, metalness: 0.3, roughness: 0.6 });

  const trophy = new THREE.Group();

  const cup = new THREE.Mesh(
    new THREE.LatheGeometry(CUP_PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), 64),
    metal,
  );
  cup.material.side = THREE.DoubleSide;

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.18, 48), metal);
  foot.position.y = 0.45;

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.4, 0.95), plinth);
  base.position.y = 0.16;

  const handleGeo = new THREE.TorusGeometry(0.26, 0.045, 16, 40, Math.PI);
  [1, -1].forEach(side => {
    const handle = new THREE.Mesh(handleGeo, metal);
    handle.position.set(side * 0.68, 1.62, 0);
    handle.rotation.z = -side * Math.PI / 2;
    trophy.add(handle);
  });

  trophy.add(cup, foot, base);
  trophy.position.y = -1.05;
  trophy.scale.setScalar(scale);
  return trophy;
}

function mountTrophy(THREE, RoomEnvironment, canvas, place, reducedMotion) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 4, 3);
  scene.add(key, new THREE.AmbientLight(0xffffff, 0.25));

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0.6, 5);
  camera.lookAt(0, 0.1, 0);

  const trophy = buildTrophy(THREE, METALS[place]);
  trophy.rotation.y = place * 0.9;
  scene.add(trophy);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  if (reducedMotion) return;

  const clock = new THREE.Clock();
  let visible = false;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    clock.getDelta();
  }).observe(canvas);

  renderer.setAnimationLoop(() => {
    if (!visible) return;
    trophy.rotation.y += clock.getDelta() * 0.9;
    renderer.render(scene, camera);
  });
}

const FIREWORK_COLORS = ['#f5c04a', '#ffe9a8', '#d8dce4', '#cd7f32', '#f04040', '#2dd4a0', '#0099d8'];
const GRAVITY = 0.045;
const ROCKET_GRAVITY = 0.25;
const DRAG = 0.985;

const rand = (min, max) => min + Math.random() * (max - min);

function initFireworks(canvas) {
  const ctx = canvas.getContext('2d');
  const rockets = [];
  const sparks = [];
  let width = 0;
  let height = 0;
  let visible = false;
  let nextLaunch = 0;
  let last = performance.now();

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const launch = () => {
    const x = rand(width * 0.1, width * 0.9);
    const targetY = rand(height * 0.08, height * 0.4);
    rockets.push({ x, y: height, px: x, py: height, vy: -Math.sqrt(2 * ROCKET_GRAVITY * (height - targetY)), color: FIREWORK_COLORS[Math.floor(rand(0, FIREWORK_COLORS.length))] });
  };

  const explode = ({ x, y, color }) => {
    const count = Math.round(rand(70, 110));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = rand(1.5, 5);
      sparks.push({ x, y, px: x, py: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, decay: rand(0.012, 0.022), color });
    }
  };

  const step = (now) => {
    requestAnimationFrame(step);
    const dt = Math.min((now - last) / 16.67, 3);
    last = now;
    if (!visible) return;

    if (now > nextLaunch) {
      launch();
      nextLaunch = now + rand(300, 750);
    }

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.px = r.x; r.py = r.y;
      r.y += r.vy * dt;
      r.vy += ROCKET_GRAVITY * dt;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r.px, r.py + 6); ctx.lineTo(r.x, r.y); ctx.stroke();
      if (r.vy >= 0) {
        explode(r);
        rockets.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.px = s.x; s.py = s.y;
      s.vx *= DRAG ** dt;
      s.vy = s.vy * DRAG ** dt + GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= s.decay * dt;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = s.life;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(s.px, s.py); ctx.lineTo(s.x, s.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(canvas);
  requestAnimationFrame(step);
}

export async function initTrophies() {
  const fireworks = document.querySelector('.podium-fireworks');
  if (fireworks && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    initFireworks(fireworks);
  }

  const canvases = document.querySelectorAll('.podium-trophy');
  if (!canvases.length) return;

  const [THREE, { RoomEnvironment }] = await Promise.all([
    import('three'),
    import('three/addons/environments/RoomEnvironment.js'),
  ]);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  canvases.forEach(canvas => {
    mountTrophy(THREE, RoomEnvironment, canvas, Number(canvas.dataset.place), reducedMotion);
  });
}
