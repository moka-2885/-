'use strict';
/*
 * メイン画面の3D自然シーン(Three.js r149 / 低ポリ・やわらか配色)
 *  - Nature.update({progress, tickets}) : 週ゲージ(0〜1)とチケット枚数を反映
 *  - Nature.celebrate()                 : 花びらの演出
 * デバッグ: ?hour=21 で時刻を固定(昼夜の確認)。
 */
(function () {
  window.Nature = { update() {}, celebrate() {}, setTodos() {}, onTodoClick: null };
  const canvas = document.getElementById('scene');
  if (!window.THREE || !canvas) { document.body.classList.add('no-webgl'); return; }

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
  catch (e) { document.body.classList.add('no-webgl'); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 400);
  const CAM_TARGET = new THREE.Vector3(0, 2.4, -2);

  // ---------- ユーティリティ ----------
  let seed = 11;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rr = (a, b) => a + rnd() * (b - a);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const M = (c, o) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  function mesh(geo, mat, x, y, z, shadow) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; }
    return m;
  }
  const sphere = (r, mat, x, y, z, sx, sy, sz) => {
    const m = mesh(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    return m;
  };
  const FONT = '"Zen Maru Gothic","Hiragino Maru Gothic ProN","Yu Gothic",sans-serif';

  // ---------- ライト ----------
  const hemi = new THREE.HemisphereLight(0xffffff, 0x88aa66, 0.9);
  const sunL = new THREE.DirectionalLight(0xfff4dc, 0.9);
  sunL.castShadow = true;
  sunL.shadow.mapSize.set(2048, 2048);
  Object.assign(sunL.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 });
  sunL.shadow.bias = -0.0006;
  scene.add(hemi, sunL, sunL.target);
  const themeMeadow = new THREE.Group();   // 「のどかな草原」テーマの飾り
  scene.add(themeMeadow);

  // ---------- 地面・丘 ----------
  const ground = new THREE.Mesh(new THREE.CircleGeometry(110, 64), M(0x8ed36b));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);
  const meadow = new THREE.Mesh(new THREE.CircleGeometry(15, 64), M(0x9fe07c));
  meadow.rotation.x = -Math.PI / 2; meadow.position.y = 0.04; meadow.receiveShadow = true;
  scene.add(meadow);

  [[-30, -32, 17, 6, 0x7fc65f], [12, -40, 22, 8, 0x76bd5a], [36, -30, 15, 5, 0x84cc64],
   [-8, -52, 28, 10, 0x6fb455], [55, -46, 24, 9, 0x6cb055], [-50, -44, 22, 8, 0x78bf5c],
   [-14, -24, 9, 2.6, 0x86cf66], [20, -22, 8, 2.4, 0x88d068]].forEach(h => {
    const m = sphere(1, M(h[4]), h[0], 0, h[1], h[2], h[3], h[2] * 0.9);
    m.castShadow = false; m.receiveShadow = true;
    themeMeadow.add(m);
  });

  // 小道
  const pathCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1, 0, 18), new THREE.Vector3(-1.6, 0, 11), new THREE.Vector3(1.8, 0, 6),
    new THREE.Vector3(0.2, 0, 1.8), new THREE.Vector3(1.6, 0, -1.2)]);
  const pathMat = M(0xf0dcae);
  for (let i = 0; i <= 46; i++) {
    const p = pathCurve.getPoint(i / 46);
    const s = mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.05, 18), pathMat, p.x + rr(-0.12, 0.12), 0.07, p.z, false);
    s.receiveShadow = true;
    themeMeadow.add(s);
  }

  // 池
  const pond = new THREE.Group(); pond.position.set(-8, 0, 3.8);
  const shore = mesh(new THREE.CylinderGeometry(1, 1, 0.06, 40), M(0xf0dcae), 0, 0.06, 0, false);
  shore.scale.set(3.9, 1, 2.6);
  const water = mesh(new THREE.CylinderGeometry(1, 1, 0.06, 40), new THREE.MeshPhongMaterial({ color: 0x74d0ee, shininess: 90, specular: 0xffffff, transparent: true, opacity: 0.92 }), 0, 0.1, 0, false);
  water.scale.set(3.4, 1, 2.2);
  pond.add(shore, water);
  const ripples = [0, 1].map(i => {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.position.set(i ? 1.2 : -0.6, 0.15, i ? 0.4 : -0.3); pond.add(r); return r;
  });
  // 池のまわりの石とアヒル
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + rr(-0.2, 0.2);
    const st = sphere(rr(0.16, 0.3), M(0xbfc4c9), Math.cos(a) * 4.1, 0.1, Math.sin(a) * 2.8, 1, 0.7, 1);
    pond.add(st);
  }
  const duck = new THREE.Group();
  duck.add(sphere(0.34, M(0xffe066), 0, 0.3, 0, 1.2, 0.9, 1), sphere(0.22, M(0xffe066), 0.3, 0.62, 0),
    mesh(new THREE.ConeGeometry(0.08, 0.18, 8), M(0xff9f43), 0.52, 0.6, 0), sphere(0.04, M(0x333333), 0.42, 0.7, 0.12), sphere(0.04, M(0x333333), 0.42, 0.7, -0.12));
  duck.children[2].rotation.z = -Math.PI / 2;
  pond.add(duck);
  themeMeadow.add(pond);

  // ---------- 木 ----------
  function roundTree(s, col) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.2 * s, 0.32 * s, 1.5 * s, 10), M(0x9b6b43), 0, 0.75 * s, 0));
    g.add(sphere(1.25 * s, M(col), 0, 2.3 * s, 0));
    g.add(sphere(0.9 * s, M(col), -0.85 * s, 1.9 * s, 0.25 * s));
    g.add(sphere(0.85 * s, M(col), 0.85 * s, 2.0 * s, -0.2 * s));
    return g;
  }
  function pineTree(s) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.18 * s, 0.28 * s, 1.1 * s, 10), M(0x9b6b43), 0, 0.55 * s, 0));
    [[1.35, 1.7, 1.2], [1.05, 1.6, 2.2], [0.75, 1.4, 3.1]].forEach(c =>
      g.add(mesh(new THREE.ConeGeometry(c[0] * s, c[1] * s, 14), M(0x4fb673), 0, c[2] * s, 0)));
    return g;
  }
  [[-12.5, -2, 'r', 1.2], [11.5, -4.5, 'p', 1.3], [9, -10, 'r', 1.5], [-6.5, -11, 'p', 1.6], [14.5, 2.5, 'r', 1.1],
   [-15, 4, 'p', 1.2], [5, -15, 'r', 1.7], [-2, -14, 'p', 1.4], [-17, -9, 'r', 1.6], [18, -10, 'p', 1.5],
   [-11, 9, 'r', 1], [12, 8.5, 'r', 0.95], [16, -2, 'p', 1.1], [-20, 0, 'p', 1.3]].forEach(t => {
    const g = t[2] === 'r' ? roundTree(t[3], [0x62c46b, 0x6fcf6f, 0x58ba66][Math.floor(rnd() * 3)]) : pineTree(t[3]);
    g.position.set(t[0], 0, t[1]); g.rotation.y = rnd() * 6;
    themeMeadow.add(g);
  });

  // ---------- 成長の木(週ゲージ) ----------
  const growTree = new THREE.Group(); growTree.position.set(3.6, 0, -2.6);
  growTree.add(mesh(new THREE.CylinderGeometry(0.28, 0.46, 2.2, 12), M(0x9b6b43), 0, 1.1, 0));
  const foliage = new THREE.Group();
  const leafMat = M(0x5fc56a);
  const blobs = [[1.5, 0, 3.1, 0], [1.1, -1.1, 2.6, 0.3], [1.15, 1.15, 2.7, -0.2], [0.95, 0.1, 3.9, 0.2]];
  blobs.forEach(b => foliage.add(sphere(b[0], leafMat, b[1], b[2], b[3])));
  growTree.add(foliage);
  const blossomMat = M(0xffb3cf, { emissive: 0x552233 }), fruitMat = M(0xff5a5f, { emissive: 0x330000 });
  const blossoms = [], fruits = [];
  function onFoliage() {
    const b = blobs[Math.floor(rnd() * blobs.length)];
    const th = rnd() * Math.PI * 2, ph = rr(0.2, 1.5);
    return new THREE.Vector3(b[1] + Math.cos(th) * Math.sin(ph) * b[0], b[2] + Math.cos(ph) * b[0] * 0.95, b[3] + Math.sin(th) * Math.sin(ph) * b[0]);
  }
  for (let i = 0; i < 22; i++) { const m = sphere(0.13, blossomMat); m.position.copy(onFoliage()); m.visible = false; foliage.add(m); blossoms.push(m); }
  for (let i = 0; i < 12; i++) { const m = sphere(0.19, fruitMat); m.position.copy(onFoliage()); m.visible = false; foliage.add(m); fruits.push(m); }
  scene.add(growTree);
  // 木の根元の切り株ベンチ風の石
  for (let i = 0; i < 5; i++) growTree.add(sphere(rr(0.18, 0.3), M(0xc9ced3), rr(-1.4, 1.4), 0.12, rr(0.7, 1.7), 1, 0.7, 1));

  // ---------- 花 ----------
  const FLOWERS = 110;
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 5), M(0x58b85f), FLOWERS);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 10, 8), M(0xffffff), FLOWERS);
  const palette = [0xff9eb5, 0xffffff, 0xffe27a, 0xc7a6ff, 0xffb27a, 0x9fd8ff].map(c => new THREE.Color(c));
  const dm = new THREE.Object3D();
  for (let i = 0; i < FLOWERS; i++) {
    const a = rnd() * Math.PI * 2, r = rr(2.5, 17);
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.85 - 1;
    dm.position.set(x, 0.2, z); dm.updateMatrix(); stems.setMatrixAt(i, dm.matrix);
    dm.position.set(x, 0.42, z); dm.updateMatrix(); heads.setMatrixAt(i, dm.matrix);
    heads.setColorAt(i, palette[Math.floor(rnd() * palette.length)]);
  }
  themeMeadow.add(stems, heads);

  // ---------- 家 ----------
  const house = new THREE.Group(); house.position.set(-10.5, 0, -6); house.rotation.y = 0.5;
  house.add(mesh(new THREE.BoxGeometry(3.2, 2.3, 2.8), M(0xfff0d2), 0, 1.15, 0));
  const roof = mesh(new THREE.ConeGeometry(2.9, 1.8, 4), M(0xf0866a), 0, 3.2, 0); roof.rotation.y = Math.PI / 4;
  house.add(roof,
    mesh(new THREE.BoxGeometry(0.7, 1.3, 0.1), M(0x9b6b43), 0, 0.65, 1.42),
    mesh(new THREE.BoxGeometry(0.6, 0.6, 0.1), M(0xa9e0ff, { emissive: 0x223344 }), 1.0, 1.4, 1.42),
    mesh(new THREE.BoxGeometry(0.6, 0.6, 0.1), M(0xa9e0ff, { emissive: 0x223344 }), -1.0, 1.4, 1.42),
    mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), M(0xd98b6f), 0.9, 3.4, -0.5));
  themeMeadow.add(house);

  // ---------- 看板とチケット ----------
  function texFrom(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    const redraw = () => { draw(ctx, w, h); t.needsUpdate = true; };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
    return t;
  }
  const signX = -3.7, signZ = 1.4;
  const sign = new THREE.Group(); sign.position.set(signX, 0, signZ);
  sign.add(mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.1, 10), M(0x9b6b43), 0, 1.55, 0));
  sign.add(mesh(new THREE.BoxGeometry(2.6, 1, 0.16), M(0xc58a58), 0, 2.7, 0));
  const signTex = texFrom(520, 200, (x, w, h) => {
    x.fillStyle = '#f6e3b8'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#b07a48'; x.lineWidth = 12; x.strokeRect(6, 6, w - 12, h - 12);
    x.fillStyle = '#6b4a2b'; x.font = `800 74px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('外食チケット', w / 2, h / 2 + 4);
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.92), new THREE.MeshBasicMaterial({ map: signTex }));
  face.position.set(0, 2.7, 0.09); sign.add(face);
  const signFace = face;
  scene.add(sign);

  // ---------- TODOの立て看板(黒板) ----------
  const CHALK_FONT = '"Yomogi","Zen Maru Gothic",cursive';
  const todoCv = document.createElement('canvas'); todoCv.width = 640; todoCv.height = 520;
  const todoCtx = todoCv.getContext('2d');
  const todoTex = new THREE.CanvasTexture(todoCv);
  let todoItems = [];
  function drawTodo() {
    const x = todoCtx, w = todoCv.width, h = todoCv.height;
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#355a47'); g.addColorStop(1, '#27453a');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,255,255,0.05)';            // チョークの消し跡
    for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(60 + i * 90, 120 + (i % 3) * 120, 80, 26, 0.4, 0, 6.3); x.fill(); }
    x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillStyle = '#ffe58a'; x.font = `54px ${CHALK_FONT}`; x.fillText('きょうのTODO', 36, 54);
    x.strokeStyle = 'rgba(244,241,232,.8)'; x.lineWidth = 4; x.setLineDash([16, 8]);
    x.beginPath(); x.moveTo(30, 98); x.lineTo(w - 30, 98); x.stroke(); x.setLineDash([]);
    const show = todoItems.slice(0, 5);
    if (!show.length) {
      x.fillStyle = 'rgba(244,241,232,.85)'; x.font = `40px ${CHALK_FONT}`; x.textAlign = 'center';
      x.fillText('やることを追加しよう', w / 2, 250); x.textAlign = 'left';
    }
    show.forEach((t, i) => {
      const y = 148 + i * 66;
      x.strokeStyle = '#f4f1e8'; x.lineWidth = 4; x.strokeRect(40, y - 18, 36, 36);
      if (t.done) { x.strokeStyle = '#ffe58a'; x.lineWidth = 6; x.beginPath(); x.moveTo(46, y); x.lineTo(56, y + 12); x.lineTo(80, y - 20); x.stroke(); }
      x.font = `38px ${CHALK_FONT}`; x.fillStyle = t.done ? 'rgba(244,241,232,.5)' : (t.overdue ? '#ffb3a8' : '#f4f1e8');
      let s = t.text; const maxW = w - 150;
      while (x.measureText(s).width > maxW && s.length > 1) s = s.slice(0, -1);
      if (s !== t.text) s += '…';
      x.fillText(s, 96, y + 2);
      if (t.done) { x.strokeStyle = 'rgba(244,241,232,.6)'; x.lineWidth = 3; x.beginPath(); x.moveTo(96, y + 2); x.lineTo(96 + x.measureText(s).width, y + 2); x.stroke(); }
    });
    const left = todoItems.filter(t => !t.done).length;
    x.textAlign = 'right'; x.fillStyle = 'rgba(244,241,232,.75)'; x.font = `32px ${CHALK_FONT}`;
    const more = todoItems.length > 5 ? `(ほか${todoItems.length - 5}件) ` : '';
    x.fillText(`${more}のこり ${left} 件`, w - 34, h - 34);
    todoTex.needsUpdate = true;
  }
  drawTodo();
  if (document.fonts && document.fonts.load) document.fonts.load('32px Yomogi', 'あ').then(drawTodo).catch(() => {});

  const easel = new THREE.Group(); easel.position.set(6.4, 0, 2.6); easel.rotation.y = -0.38;
  const woodM = M(0xc58a58), woodD = M(0x9b6b43);
  const boardFrame = mesh(new THREE.BoxGeometry(3.4, 2.7, 0.22), woodM, 0, 2.55, 0);
  const todoFace = new THREE.Mesh(new THREE.PlaneGeometry(3.04, 2.34), new THREE.MeshBasicMaterial({ map: todoTex }));
  todoFace.position.set(0, 2.55, 0.12);
  easel.add(boardFrame, todoFace);
  [-1, 1].forEach(s => { const l = mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8), woodD, s * 1.25, 1.55, -0.05); l.rotation.z = -s * 0.07; easel.add(l); });
  const back = mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.3, 8), woodD, 0, 1.6, -0.75); back.rotation.x = -0.32; easel.add(back);
  easel.add(mesh(new THREE.BoxGeometry(3.1, 0.14, 0.4), woodD, 0, 1.12, 0.22));
  [[-0.9, 0xffffff], [-0.6, 0xffe58a], [0.8, 0xffb3cf]].forEach(c => { const ch = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), M(c[1]), c[0], 1.24, 0.28); ch.rotation.z = Math.PI / 2; ch.rotation.y = c[0]; easel.add(ch); });
  scene.add(easel);
  const todoHit = [boardFrame, todoFace];

  // クリックでTODOポップアップへ
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let hoverTodo = false;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(todoHit, false).length > 0;
  }
  canvas.addEventListener('pointermove', e => { hoverTodo = pick(e); canvas.style.cursor = hoverTodo ? 'pointer' : ''; });
  canvas.addEventListener('click', e => { if (pick(e) && window.Nature && Nature.onTodoClick) Nature.onTodoClick(); });

  const ticketShape = (() => {
    const w = 0.58, h = 0.34, r = 0.09, s = new THREE.Shape();
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r);
    s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r);
    s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return s;
  })();
  const ticketGeo = new THREE.ExtrudeGeometry(ticketShape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3 });
  const ticketMat = new THREE.MeshPhongMaterial({ color: 0xffc83d, shininess: 70, emissive: 0x6b4300 });
  const ticketTex = texFrom(256, 148, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = '#fff3c4'; x.lineWidth = 7; x.setLineDash([14, 9]); x.strokeRect(14, 14, w - 28, h - 28);
    x.setLineDash([]); x.fillStyle = '#7a4a00'; x.font = `800 54px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('外食券', w / 2, h / 2 + 4);
  });
  const ticketDecalMat = new THREE.MeshBasicMaterial({ map: ticketTex, transparent: true, depthWrite: false });
  const MAX_T = 12;
  const tickets = [];
  for (let i = 0; i < MAX_T; i++) {
    const g = new THREE.Group();
    const body = mesh(ticketGeo, ticketMat, 0, 0, -0.035); body.castShadow = true;
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.62), ticketDecalMat); decal.position.z = 0.075;
    const back = decal.clone(); back.position.z = -0.005 - 0.035 * 0 - 0.04; back.rotation.y = Math.PI;
    g.add(body, decal, back); g.visible = false; g.scale.setScalar(0.001);
    scene.add(g); tickets.push({ g, s: 0, ph: rnd() * 6 });
  }

  // ---------- どうぶつ ----------
  const eye = (x, y, z, r) => sphere(r || 0.05, M(0x2d2a2a), x, y, z);
  function makeRabbit() {
    const g = new THREE.Group(), w = M(0xfffaf5), pk = M(0xffb3c6);
    g.add(sphere(0.5, w, 0, 0.55, 0, 1, 0.9, 1.2), sphere(0.38, w, 0, 1.0, 0.5), sphere(0.2, w, 0, 0.5, -0.65),
      eye(-0.15, 1.05, 0.84), eye(0.15, 1.05, 0.84), sphere(0.06, pk, 0, 0.95, 0.88),
      sphere(0.1, pk, -0.26, 0.97, 0.78, 1, 0.7, 0.5), sphere(0.1, pk, 0.26, 0.97, 0.78, 1, 0.7, 0.5));
    [-1, 1].forEach(s => {
      const ear = sphere(0.13, w, s * 0.15, 1.55, 0.42, 0.9, 3.2, 0.7); ear.rotation.z = -s * 0.15;
      const in_ = sphere(0.07, pk, s * 0.15, 1.55, 0.47, 0.8, 2.6, 0.5); in_.rotation.z = -s * 0.15;
      g.add(ear, in_);
    });
    return g;
  }
  function makeBear() {
    const g = new THREE.Group(), b = M(0xc98f5a), l = M(0xf1d3a6);
    g.add(sphere(0.78, b, 0, 0.85, 0, 1, 1, 0.9), sphere(0.46, l, 0, 0.8, 0.5, 1, 1.1, 0.5),
      sphere(0.58, b, 0, 1.75, 0.2), sphere(0.26, l, 0, 1.62, 0.7, 1.1, 0.8, 0.8), sphere(0.08, M(0x3b2a20), 0, 1.7, 0.93),
      eye(-0.2, 1.88, 0.7, 0.06), eye(0.2, 1.88, 0.7, 0.06),
      sphere(0.2, b, -0.42, 2.2, 0.1), sphere(0.2, b, 0.42, 2.2, 0.1),
      sphere(0.11, l, -0.42, 2.2, 0.22), sphere(0.11, l, 0.42, 2.2, 0.22),
      sphere(0.28, b, -0.7, 0.8, 0.3), sphere(0.28, b, 0.7, 0.8, 0.3),
      sphere(0.3, b, -0.4, 0.22, 0.25, 1, 0.8, 1.2), sphere(0.3, b, 0.4, 0.22, 0.25, 1, 0.8, 1.2));
    // 赤いマフラー
    const sc = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.1, 10, 24), M(0xff6b6b)); sc.position.set(0, 1.28, 0.15); sc.rotation.x = Math.PI / 2; sc.castShadow = true;
    g.add(sc);
    return g;
  }
  function wanderer(group, home, radius, hop, speed) {
    scene.add(group);
    const st = { g: group, home: new THREE.Vector3(home[0], 0, home[1]), radius, hop, speed, wait: rr(0.5, 2), tgt: null, ph: 0, face: 0 };
    group.position.copy(st.home);
    return st;
  }
  const rabbit = wanderer(makeRabbit(), [0.9, 3.2], 3, true, 1.6);
  const bear = wanderer(makeBear(), [-3.2, 5.6], 1.8, false, 0.9);
  bear.g.scale.setScalar(0.85);
  const walkers = [rabbit, bear];
  function stepWalker(w, dt, t) {
    const p = w.g.position;
    if (!w.tgt) {
      w.wait -= dt;
      w.g.position.y = 0;
      w.g.children[1] && 0;
      if (w.wait <= 0) {
        const a = rnd() * Math.PI * 2, r = rnd() * w.radius;
        w.tgt = new THREE.Vector3(w.home.x + Math.cos(a) * r, 0, w.home.z + Math.sin(a) * r);
      }
      if (!w.hop) w.g.rotation.z = Math.sin(t * 1.5) * 0.03;
      return;
    }
    const dx = w.tgt.x - p.x, dz = w.tgt.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.1) { w.tgt = null; w.wait = rr(1.5, 4.5); p.y = 0; w.g.rotation.z = 0; return; }
    const want = Math.atan2(dx, dz);
    let da = want - w.g.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da));
    w.g.rotation.y += da * Math.min(1, dt * 8);
    p.x += dx / d * w.speed * dt; p.z += dz / d * w.speed * dt;
    w.ph += dt * (w.hop ? 3.2 : 4);
    p.y = w.hop ? Math.abs(Math.sin(w.ph * Math.PI)) * 0.45 : Math.abs(Math.sin(w.ph * Math.PI)) * 0.07;
    w.g.rotation.z = w.hop ? 0 : Math.sin(w.ph * Math.PI) * 0.06;
  }

  // 鳥
  function makeBird(col) {
    const g = new THREE.Group(), m = M(col);
    g.add(sphere(0.28, m, 0, 0, 0, 1, 0.9, 1.3), sphere(0.17, m, 0, 0.12, 0.3),
      mesh(new THREE.ConeGeometry(0.06, 0.16, 8), M(0xffb347), 0, 0.1, 0.5, false));
    g.children[2].rotation.x = Math.PI / 2;
    const wl = sphere(0.3, m, -0.3, 0.05, 0, 1.4, 0.15, 0.7), wr = sphere(0.3, m, 0.3, 0.05, 0, 1.4, 0.15, 0.7);
    g.add(wl, wr); g.userData = { wl, wr };
    scene.add(g); return g;
  }
  const birds = [makeBird(0xff8fa3), makeBird(0x6ec6ff)];

  // ちょうちょ
  const butterflies = [];
  [0xffb3d9, 0xffe27a, 0xb4a7ff, 0x9fe6c1, 0xffa86b].forEach((c, i) => {
    const g = new THREE.Group(), wm = new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide });
    const mk = s => { const w = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10), wm); w.position.x = s * 0.2; w.rotation.x = -Math.PI / 2; const p = new THREE.Group(); p.add(w); return p; };
    const l = mk(-1), r = mk(1); g.add(l, r, sphere(0.04, M(0x333333), 0, 0, 0, 1, 1, 3));
    g.userData = { l, r, ph: rnd() * 6, cx: rr(-6, 6), cz: rr(-2, 8), sp: rr(0.4, 0.8) };
    scene.add(g); butterflies.push(g);
  });

  // 雲
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x777777 });
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(), n = 4 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const s = sphere(rr(1.2, 2.2), cloudMat, (k - n / 2) * 1.5, rr(-0.2, 0.5), rr(-0.4, 0.4), 1, 0.75, 0.9);
      s.castShadow = false; s.receiveShadow = false; g.add(s);
    }
    g.position.set(rr(-60, 60), rr(13, 24), rr(-70, -32)); g.userData.sp = rr(0.4, 1);
    scene.add(g); clouds.push(g);
  }

  // 太陽・月・星・蛍
  function glowTex(inner) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  }
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }));
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,236,150,0.95)'), transparent: true, fog: false, depthWrite: false })); sunGlow.scale.set(26, 26, 1);
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf6f3df, fog: false }));
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(200,215,255,0.8)'), transparent: true, fog: false, depthWrite: false })); moonGlow.scale.set(18, 18, 1);
  scene.add(sunMesh, sunGlow, moonMesh, moonGlow);

  const starGeo = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 380; i++) { const a = rnd() * Math.PI * 2, e = rr(0.08, 1.2); const r = 150; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r * 0.7 + 10, Math.sin(a) * Math.cos(e) * r - 20); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  scene.add(new THREE.Points(starGeo, starMat));

  const fireflies = [];
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff08a, transparent: true, opacity: 0 }));
    m.userData = { x: rr(-12, 12), y: rr(0.6, 2.6), z: rr(-8, 9), ph: rnd() * 6 };
    scene.add(m); fireflies.push(m);
  }

  // ---------- 追加の背景テーマ(4種) ----------
  let butterflyOn = true;
  const litMats = [];   // 夜に灯るもの(窓・街灯・ライン)
  function plainTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    return new THREE.CanvasTexture(c);
  }
  // 楕円体の山の表面に木を並べる
  function forestOn(g, cx, cy, cz, rx, h, rz, n, s, cols) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.9, q = 1 - r * r;
      if (q <= 0.04) continue;
      const t = rnd() < 0.62 ? pineTree(s * rr(0.8, 1.3)) : roundTree(s * rr(0.7, 1.05), cols[Math.floor(rnd() * cols.length)]);
      t.position.set(cx + Math.cos(a) * r * rx, cy + h * Math.sqrt(q) - 0.3, cz + Math.sin(a) * r * rz);
      t.traverse(o => { o.castShadow = false; });
      g.add(t);
    }
  }
  function dome(g, cx, cy, cz, rx, h, rz, col) {
    const m = sphere(1, M(col), cx, cy, cz, rx, h, rz); m.castShadow = false; g.add(m); return m;
  }
  function stones(g, n, x0, x1, z0, z1, col) {
    for (let i = 0; i < n; i++) g.add(sphere(rr(0.1, 0.28), M(col || 0xb9b8b0), rr(x0, x1), 0.08, rr(z0, z1), 1, 0.55, 1));
  }

  // 1) 川と山の渓谷
  function buildRiver() {
    const g = new THREE.Group();
    const greens = [0x3a9a58, 0x2f8a4c, 0x48a860];
    dome(g, -30, -3, -22, 18, 17, 16, 0x2f7d4a); forestOn(g, -30, -3, -22, 18, 17, 16, 46, 1.2, greens);
    dome(g, 34, -4, -26, 22, 24, 18, 0x3a8a52);  forestOn(g, 34, -4, -26, 22, 24, 18, 60, 1.35, greens);
    dome(g, -8, -4, -48, 26, 16, 14, 0x4f8f6a);  forestOn(g, -8, -4, -48, 26, 16, 14, 34, 1.6, greens);
    dome(g, 26, -3, -62, 28, 18, 14, 0x7b9bb6); dome(g, -34, -3, -60, 24, 14, 12, 0x86a6c2); dome(g, 0, -4, -84, 44, 20, 12, 0x9db8d0);
    // 川(空と雲を映す)
    const water = plainTex(256, 256, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#2c7fcf'); gr.addColorStop(0.55, '#62b6f2'); gr.addColorStop(1, '#c9e8fb');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(255,255,255,.55)';
      [[60, 150, 52, 16], [170, 190, 70, 18], [120, 90, 40, 10], [220, 120, 34, 9]].forEach(c => { x.beginPath(); x.ellipse(c[0], c[1], c[2], c[3], 0, 0, 6.3); x.fill(); });
    });
    const rv = new THREE.Mesh(new THREE.PlaneGeometry(90, 8), new THREE.MeshPhongMaterial({ map: water, shininess: 90, specular: 0x99bbee }));
    rv.rotation.x = -Math.PI / 2; rv.position.set(0, 0.07, -11); g.add(rv);
    const refl = new THREE.Mesh(new THREE.PlaneGeometry(90, 2.4), new THREE.MeshBasicMaterial({ color: 0x2b6a47, transparent: true, opacity: 0.5 }));
    refl.rotation.x = -Math.PI / 2; refl.position.set(0, 0.09, -13.6); g.add(refl);
    const gravel = new THREE.Mesh(new THREE.PlaneGeometry(90, 2.4), M(0xcbc8bd));
    gravel.rotation.x = -Math.PI / 2; gravel.position.set(0, 0.06, -6.2); gravel.receiveShadow = true; g.add(gravel);
    stones(g, 60, -30, 30, -7.3, -5.2);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(90, 14), M(0xd1dc7a));
    far.rotation.x = -Math.PI / 2; far.position.set(0, 0.05, -21); far.receiveShadow = true; g.add(far);
    // 小屋と木
    const hut = new THREE.Group(); hut.position.set(-7, 0, -17);
    hut.add(mesh(new THREE.BoxGeometry(3.4, 1.5, 2), M(0xe9dcc3), 0, 0.75, 0), mesh(new THREE.BoxGeometry(3.7, 0.22, 2.4), M(0x7a6a5a), 0, 1.6, 0), mesh(new THREE.BoxGeometry(0.5, 0.8, 0.1), M(0x8f6b48), 0, 0.4, 1.02));
    g.add(hut);
    const lone = pineTree(1.9); lone.position.set(-2.5, 0, -15); g.add(lone);
    [[-13, 1, 'r', 1.9], [-17, -5, 'p', 1.7], [14, 2, 'p', 1.6], [17, -4, 'r', 1.8], [11, -9, 'p', 1.3], [-10, -8, 'r', 1.3], [-20, 6, 'p', 1.5], [21, 7, 'r', 1.5]].forEach(t => {
      const tr = t[2] === 'r' ? roundTree(t[3], 0x3f9a58) : pineTree(t[3]); tr.position.set(t[0], 0, t[1]); tr.rotation.y = rnd() * 6; g.add(tr);
    });
    return g;
  }

  // 2) 翡翠色の湖
  function buildLake() {
    const g = new THREE.Group();
    const phong = c => new THREE.MeshPhongMaterial({ color: c, shininess: 110, specular: 0xbbffee });
    [[0, -11, 17, 7.5, 0x2a9d84], [1, -11.4, 14, 5.6, 0x1cc4a6], [-3, -11.6, 9.5, 3.4, 0x45e6cb], [4, -10.6, 5.6, 2, 0x7bf6e0]].forEach((l, i) => {
      const m = mesh(new THREE.CylinderGeometry(1, 1, 0.05, 48), phong(l[4]), l[0], 0.05 + i * 0.012, l[1], false);
      m.scale.set(l[2], 1, l[3]); m.receiveShadow = true; g.add(m);
    });
    const shade = mesh(new THREE.CylinderGeometry(1, 1, 0.05, 40), new THREE.MeshBasicMaterial({ color: 0x1d6f55, transparent: true, opacity: 0.55 }), 0, 0.12, -15.5, false);
    shade.scale.set(15, 1, 2.2); g.add(shade);
    const ycols = [0xb5d84a, 0x8fc83d, 0x6fb83a, 0xd9e05a, 0x9ad04a];
    const N = 30;
    for (let i = 0; i < N; i++) {
      const a = Math.PI * (0.02 + 0.96 * i / (N - 1)), rr0 = rr(19, 25);
      const x = Math.cos(a) * rr0, z = -11 - Math.sin(a) * rr(12, 17);
      const t = rnd() < 0.5 ? pineTree(rr(1.7, 2.4)) : roundTree(rr(1.4, 2), ycols[Math.floor(rnd() * ycols.length)]);
      t.position.set(x, 0, z); t.rotation.y = rnd() * 6; g.add(t);
    }
    [[-14, 2, 'p', 1.7], [15, 1, 'r', 1.6], [-19, 9, 'r', 1.4], [20, 9, 'p', 1.5], [-9, -4, 'r', 1.1]].forEach(t => {
      const tr = t[2] === 'r' ? roundTree(t[3], 0xb5d84a) : pineTree(t[3]); tr.position.set(t[0], 0, t[1]); g.add(tr);
    });
    for (let i = 0; i < 26; i++) { // 湖畔の枯れ草と茂み
      const a = rnd() * Math.PI * 2;
      const b = sphere(rr(0.25, 0.55), M([0xc9a64a, 0x9ac34a, 0xb5895a][i % 3]), Math.cos(a) * rr(14, 19), 0.25, -11 + Math.sin(a) * rr(5.5, 8), 1, 0.8, 1);
      g.add(b);
    }
    dome(g, -34, -3, -50, 24, 11, 14, 0xa8c8a8); dome(g, 30, -3, -55, 26, 12, 14, 0xb0cdb0); dome(g, 0, -4, -75, 44, 14, 12, 0xbcd4c4);
    return g;
  }

  // 3) 並木のオフィス街
  function facadeTex(wall, lit) {
    return plainTex(128, 256, (x, w, h) => {
      x.fillStyle = lit ? '#000' : wall; x.fillRect(0, 0, w, h);
      const cols = 4, rows = 10, cw = w / cols, ch = h / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const on = ((r * 7 + c * 3) % 5) < 2;
        x.fillStyle = lit ? (on ? '#ffe08a' : '#000') : '#8fb8d6';
        x.fillRect(c * cw + 6, r * ch + 7, cw - 12, ch - 14);
        if (!lit) { x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(c * cw + 6, r * ch + 7, cw - 12, (ch - 14) * 0.35); }
      }
    });
  }
  function building(g, x, z, w, h, d, wall) {
    const m = facadeTex(wall, false), l = facadeTex(wall, true);
    [m, l].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 6))); });
    const mat = new THREE.MeshLambertMaterial({ map: m, emissive: 0xffffff, emissiveMap: l, emissiveIntensity: 0 });
    litMats.push(mat);
    g.add(mesh(new THREE.BoxGeometry(w, h, d), mat, x, h / 2, z));
  }
  function buildStreet() {
    const g = new THREE.Group();
    const flat = (w, d, col, x, y, z) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M(col)); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; g.add(p); return p; };
    flat(7, 130, 0x7d838b, 0, 0.06, -45);
    flat(4.6, 130, 0xebe6da, -5.9, 0.055, -45); flat(4.6, 130, 0xebe6da, 5.9, 0.055, -45);
    for (let z = 16; z > -85; z -= 5) flat(0.2, 1.9, 0xf3f1ea, 0, 0.07, z);
    const walls = ['#e8e0d2', '#cfd8e0', '#b8c6d4', '#f0e6d6', '#d9d2c4', '#c3d3de'];
    [-1, 1].forEach(side => {
      let z = -1;
      while (z > -75) {
        const w = rr(7, 11), d = rr(8, 13), h = rr(14, 34);
        building(g, side * (8.3 + w / 2), z - d / 2, w, h, d, walls[Math.floor(rnd() * walls.length)]);
        z -= d + 0.3;
      }
    });
    for (let i = 0; i < 4; i++) building(g, rr(-12, 12), -88 - i * 6, rr(9, 14), rr(40, 60), 9, '#c4d7e6');
    const treeZ = [-8, -12.5, -17, -22, -27, -32, -38];
    treeZ.forEach(z => [-1, 1].forEach(s => {
      const t = roundTree(rr(1.05, 1.3), 0x78d44a); t.position.set(s * 5.8, 0, z); t.rotation.y = rnd() * 6; g.add(t);
    }));
    [-9, -17, -25, -33].forEach(z => [-1, 1].forEach(s => {
      const lamp = new THREE.Group(); lamp.position.set(s * 3.9, 0, z);
      const head = sphere(0.22, M(0xfff6d0, { emissive: 0xffd070, emissiveIntensity: 0 }), 0, 4.2, 0);
      litMats.push(head.material);
      lamp.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.1, 8), M(0x59606a), 0, 2.05, 0), head);
      g.add(lamp);
    }));
    return g;
  }

  // 4) 空中都市
  function palm(s) {
    const g = new THREE.Group();
    const trunk = mesh(new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 3.6 * s, 8), M(0xb08a5a), 0, 1.8 * s, 0); trunk.rotation.z = 0.12; g.add(trunk);
    const hub = new THREE.Group(); hub.position.set(-0.22 * s, 3.6 * s, 0);
    for (let i = 0; i < 7; i++) {
      const lf = sphere(1, M(0x3fae5a), 1.1 * s, 0, 0, 1.5 * s, 0.07 * s, 0.38 * s); lf.rotation.z = -0.32;
      const hold = new THREE.Group(); hold.rotation.y = i / 7 * Math.PI * 2; hold.add(lf); hub.add(hold);
    }
    g.add(hub); return g;
  }
  function buildFuture() {
    const g = new THREE.Group();
    const white = M(0xf5f9ff, { emissive: 0x1b2a3a }), accent = new THREE.MeshLambertMaterial({ color: 0x4aa8ff, emissive: 0x66ccff, emissiveIntensity: 0 });
    litMats.push(accent);
    const pool = new THREE.MeshPhongMaterial({ color: 0x5fd0f2, shininess: 100, specular: 0xffffff });
    [[-9, 4.5, 3.2], [10.5, -2.5, 2.8], [2, -12, 4.4], [-13, -8, 3.6], [14, 8, 2.4]].forEach(p => {
      const lawn = mesh(new THREE.CylinderGeometry(1, 1, 0.06, 40), M(0x8fdc7a), p[0], 0.06, p[1], false); lawn.scale.set(p[2] + 1.3, 1, p[2] + 1.3); g.add(lawn);
      const rim = mesh(new THREE.CylinderGeometry(1, 1, 0.14, 40), white, p[0], 0.1, p[1], false); rim.scale.set(p[2] + 0.35, 1, p[2] + 0.35); g.add(rim);
      const w = mesh(new THREE.CylinderGeometry(1, 1, 0.16, 40), pool, p[0], 0.13, p[1], false); w.scale.set(p[2], 1, p[2]); g.add(w);
    });
    function tower(x, z, h, r) {
      const t = new THREE.Group(); t.position.set(x, 0, z);
      t.add(mesh(new THREE.CylinderGeometry(r * 0.72, r, h, 20), white, 0, h / 2, 0), mesh(new THREE.ConeGeometry(r * 0.72, h * 0.22, 20), white, 0, h + h * 0.11, 0));
      t.add(mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, h * 0.5, 8), accent, 0, h + h * 0.4, 0));
      for (let i = 1; i <= 3; i++) { const ring = mesh(new THREE.TorusGeometry(r * 1.3, r * 0.1, 8, 28), accent, 0, h * i / 4.2, 0); ring.rotation.x = Math.PI / 2; t.add(ring); }
      if (h > 16) { // 空中テラス
        const ty = h * 0.46, tr = r * 3.4;
        t.add(mesh(new THREE.CylinderGeometry(tr, tr * 0.8, 0.7, 28), white, 0, ty, 0), mesh(new THREE.CylinderGeometry(tr * 0.92, tr * 0.92, 0.12, 28), M(0x8fdc7a), 0, ty + 0.4, 0));
        const p1 = palm(0.9); p1.position.set(tr * 0.5, ty + 0.4, 0.3); const p2 = palm(0.75); p2.position.set(-tr * 0.45, ty + 0.4, -0.4); t.add(p1, p2);
      }
      g.add(t);
    }
    [[-9, -60, 20, 1.4], [9, -64, 24, 1.5], [-24, -62, 17, 1.2], [24, -60, 19, 1.4], [0, -85, 28, 2], [-38, -80, 22, 1.7], [38, -82, 24, 1.8], [-16, -100, 30, 2], [17, -104, 32, 2.2]].forEach(t => tower(t[0], t[1], t[2], t[3]));
    [[-16, -15, 7], [17, -13, 6.4]].forEach(d => { // 円盤型の建物
      const b = sphere(1, white, d[0], 0, d[1], d[2], d[2] * 0.3, d[2]); g.add(b);
      const r = mesh(new THREE.TorusGeometry(d[2] * 0.96, 0.12, 8, 40), accent, d[0], d[2] * 0.14, d[1]); r.rotation.x = Math.PI / 2; g.add(r);
    });
    [[-9, -2, 0.9], [10, -6, 0.9], [-13, -5, 1], [14, 1, 1], [-7, -9, 1], [8, -11, 1], [-17, 3, 0.9], [18, -4, 1]].forEach(p => { const pm = palm(p[2]); pm.position.set(p[0], 0, p[1]); pm.rotation.y = rnd() * 6; g.add(pm); });
    [[-28, 22, -72, 9], [4, 26, -78, 11], [32, 20, -70, 8], [-6, 30, -90, 14]].forEach(c => { // 大きな入道雲
      for (let k = 0; k < 6; k++) { const s = sphere(c[3] * rr(0.55, 1), cloudMat, c[0] + rr(-c[3], c[3]), c[1] + rr(-3, 4), c[2] + rr(-3, 3), 1, 0.85, 1); s.castShadow = false; g.add(s); }
    });
    [[0, 11, -46, 15, 0.9], [-8, 8, -52, 20, 1.1]].forEach(a => { // 空に伸びるアーチ
      const arc = new THREE.Mesh(new THREE.TorusGeometry(a[3], 0.2, 8, 64, Math.PI * a[4]), white);
      arc.position.set(a[0], a[1], a[2]); arc.rotation.z = 0.3; g.add(arc);
    });
    return g;
  }

  // ---------- 時間帯 ----------
  const qs = new URLSearchParams(location.search);
  const fixedHour = qs.has('hour') ? parseFloat(qs.get('hour')) : NaN;
  const hourNow = () => { if (!isNaN(fixedHour)) return fixedHour; const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  const C = hex => new THREE.Color(hex);
  const SKY = { night: C(0x1b2858), dusk: C(0xf6b08a), day: C(0x9adcff) };
  const tmp = new THREE.Color(), skyCol = new THREE.Color();
  scene.fog = new THREE.Fog(0x9adcff, 40, 125);
  scene.background = skyCol;
  const sunDir = new THREE.Vector3();
  function applyTime(h) {
    const a = (h - 6) / 12 * Math.PI, el = Math.sin(a);
    const k = clamp((el + 0.15) / 0.55, 0, 1);
    if (k < 0.5) skyCol.copy(SKY.night).lerp(SKY.dusk, k * 2); else skyCol.copy(SKY.dusk).lerp(SKY.day, (k - 0.5) * 2);
    scene.fog.color.copy(skyCol);
    const sx = -Math.cos(a) * 40, sy = el * 17 + 1;
    sunMesh.position.set(sx, sy, -58); sunGlow.position.copy(sunMesh.position);
    moonMesh.position.set(-sx, -el * 17 + 1, -58); moonGlow.position.copy(moonMesh.position);
    sunMesh.visible = sunGlow.visible = el > -0.12; moonMesh.visible = moonGlow.visible = el < 0.12;
    sunDir.set(el >= -0.05 ? -Math.cos(a) : Math.cos(a), Math.max(Math.abs(el), 0.32) , 0.55).normalize();
    sunL.position.copy(sunDir).multiplyScalar(60);
    sunL.intensity = lerp(0.22, 0.5, k);
    sunL.color.set(k < 0.5 ? 0xaab8ff : 0xfff4dc).lerp(C(0xffb070), k > 0.4 && k < 0.8 ? 0.5 : 0);
    hemi.intensity = lerp(0.4, 0.62, k);
    hemi.color.copy(tmp.set(0x7080c0).lerp(C(0xffffff), k));
    hemi.groundColor.copy(tmp.set(0x2c3a5a).lerp(C(0x88aa66), k));
    starMat.opacity = clamp(1 - k * 2.2, 0, 1);
    cloudMat.color.copy(tmp.set(0x6c78a8).lerp(C(0xffffff), k));
    cloudMat.emissive.copy(tmp.set(0x10142a).lerp(C(0x777777), k));
    const lit = clamp(1 - k * 1.8, 0, 1);            // 夜は窓や街灯が灯る
    litMats.forEach(m => { m.emissiveIntensity = lit; });
    return k;
  }
  let dayK = 1;

  // ---------- 演出(お祝いの花びら) ----------
  const petals = [];
  const petalGeo = new THREE.PlaneGeometry(0.22, 0.22);
  function celebrate() {
    const cols = [0xff9eb5, 0xffd35c, 0xffffff, 0xb4a7ff, 0x9fe6c1];
    for (let i = 0; i < 70; i++) {
      const m = new THREE.Mesh(petalGeo, new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide }));
      m.position.set(growTree.position.x + rr(-1, 1), 4.5 + rr(0, 1.5), growTree.position.z + rr(-1, 1));
      m.userData = { v: new THREE.Vector3(rr(-3, 3), rr(3, 7), rr(-2, 2)), r: new THREE.Vector3(rr(-6, 6), rr(-6, 6), rr(-6, 6)), life: rr(2.4, 4) };
      scene.add(m); petals.push(m);
    }
  }

  // ---------- 外部連携 ----------
  // ---------- 背景テーマの切り替え ----------
  const THEMES = {
    meadow: { build: () => themeMeadow, ground: 0x8ed36b, stage: 0x9fe07c, sky: 0x9adcff, far: 125, butterflies: true },
    river:  { build: buildRiver,  ground: 0x90c056, stage: 0xa6cf62, sky: 0x6fbdf0, far: 130, butterflies: true },
    lake:   { build: buildLake,   ground: 0x9ccf62, stage: 0xaed96e, sky: 0xdcecf4, far: 115, butterflies: true },
    street: { build: buildStreet, ground: 0x9aa0a8, stage: 0xd6d8dc, sky: 0x8fd0f5, far: 120, butterflies: false },
    future: { build: buildFuture, ground: 0xe3edf5, stage: 0xf4f9fd, sky: 0x7cc6ff, far: 150, butterflies: false }
  };
  const themeGroups = { meadow: themeMeadow };
  let themeId = 'meadow';
  function setTheme(id, persist) {
    if (!THEMES[id]) id = 'meadow';
    const th = THEMES[id];
    if (!themeGroups[id]) { themeGroups[id] = th.build(); if (themeGroups[id].parent !== scene) scene.add(themeGroups[id]); }
    Object.keys(themeGroups).forEach(k => { themeGroups[k].visible = k === id; });
    themeId = id;
    ground.material.color.set(th.ground);
    meadow.material.color.set(th.stage);
    SKY.day.set(th.sky);
    scene.fog.far = th.far;
    butterflyOn = th.butterflies;
    dayK = applyTime(hourNow());
    if (persist) { try { localStorage.setItem('gaishoku-theme', id); } catch (e) { /* 保存できなくても動作は続ける */ } }
  }

  let progressTarget = 0, progress = 0, ticketTarget = 0;
  window.Nature = {
    // デバッグ: ?progress=0.7 で木の成長を固定表示
    update(o) { progressTarget = clamp(qs.has('progress') ? parseFloat(qs.get('progress')) : (o.progress || 0), 0, 1); ticketTarget = Math.min(MAX_T, Math.max(0, o.tickets || 0)); },
    celebrate,
    onTodoClick: null,
    setTheme: id => setTheme(id, true),
    getTheme: () => themeId,
    setTodos(list) { todoItems = list || []; drawTodo(); }
  };

  // ---------- リサイズ・視差 ----------
  const base = new THREE.Vector3(0, 6.6, 17.5);
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const narrow = Math.max(0, 1.25 - camera.aspect);
    base.z = 17.5 + narrow * 15; base.y = 6.6 + narrow * 3;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  // ---------- メインループ ----------
  const clock = new THREE.Clock();
  let tAccum = 0, timeCheck = 0;
  dayK = applyTime(hourNow());
  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) { clock.getDelta(); return; }
    const dt = Math.min(clock.getDelta(), 0.05) * (reduceMotion ? 0.15 : 1);
    tAccum += dt; const t = tAccum;

    timeCheck += dt; if (timeCheck > 5 || timeCheck === dt) { timeCheck = 0.0001; dayK = applyTime(hourNow()); }

    // カメラは固定(画面酔い防止)
    camera.position.copy(base);
    camera.lookAt(CAM_TARGET);

    // 成長の木
    progress += (progressTarget - progress) * Math.min(1, dt * 1.6);
    const sc = lerp(0.5, 1.2, progress);
    growTree.scale.setScalar(sc);
    foliage.rotation.z = Math.sin(t * 0.9) * 0.012; foliage.rotation.x = Math.cos(t * 0.7) * 0.01;
    const bl = Math.floor(clamp((progress - 0.35) / 0.65, 0, 1) * blossoms.length);
    blossoms.forEach((m, i) => { m.visible = progressTarget < 1 && i < bl; });
    fruits.forEach((m, i) => {
      const on = progressTarget >= 1;
      m.visible = on; if (on) m.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.08);
    });

    // チケット
    for (let i = 0; i < MAX_T; i++) {
      const tk = tickets[i], on = i < ticketTarget;
      tk.s += ((on ? 1 : 0) - tk.s) * Math.min(1, dt * 6);
      tk.g.visible = tk.s > 0.02; tk.g.scale.setScalar(Math.max(0.001, tk.s * 1.5));
      const row = Math.floor(i / 4), idx = i % 4, inRow = Math.min(4, Math.max(1, ticketTarget - row * 4));
      tk.g.position.set(signX + (idx - (inRow - 1) / 2) * 1.8, 4.7 + row * 1.2 + Math.sin(t * 1.6 + tk.ph) * 0.12, signZ);
      tk.g.rotation.y = Math.sin(t * 0.9 + tk.ph) * 0.45; tk.g.rotation.z = Math.sin(t * 1.1 + tk.ph) * 0.08;
    }

    easel.scale.setScalar(lerp(easel.scale.x, hoverTodo ? 1.04 : 1, Math.min(1, dt * 10)));
    const tint = lerp(0.5, 1, dayK);
    signFace.material.color.setRGB(tint, tint, tint * (dayK < 1 ? 1.05 : 1));
    todoFace.material.color.setRGB(tint, tint, tint * (dayK < 1 ? 1.05 : 1));

    // どうぶつ
    walkers.forEach(w => stepWalker(w, dt, t));
    duck.position.y = 0.02 + Math.sin(t * 1.8) * 0.04; duck.rotation.y = Math.sin(t * 0.4) * 0.6;
    duck.position.x = Math.sin(t * 0.3) * 1.6; duck.position.z = Math.cos(t * 0.3) * 0.7;
    birds.forEach((b, i) => {
      const a = t * (0.32 + i * 0.09) + i * 3, r = 9 + i * 3;
      b.position.set(Math.cos(a) * r, 8 + Math.sin(t * 0.8 + i) * 0.8 + i * 1.3, -4 + Math.sin(a) * r * 0.6);
      b.rotation.y = -a + Math.PI; b.visible = dayK > 0.35;
      const f = Math.sin(t * 14 + i) * 0.7; b.userData.wl.rotation.z = f; b.userData.wr.rotation.z = -f;
    });
    butterflies.forEach(b => {
      const u = b.userData, a = t * u.sp + u.ph;
      b.position.set(u.cx + Math.sin(a) * 3, 1.1 + Math.sin(a * 2.3) * 0.5, u.cz + Math.cos(a * 0.8) * 2.4);
      b.rotation.y = a; const f = Math.sin(t * 16 + u.ph) * 0.9; u.l.rotation.z = f; u.r.rotation.z = -f;
      b.visible = dayK > 0.5 && butterflyOn;
    });
    clouds.forEach(c => { c.position.x += c.userData.sp * dt * 0.8; if (c.position.x > 75) c.position.x = -75; });
    ripples.forEach((r, i) => { const k = ((t * 0.4 + i * 0.5) % 1); r.scale.setScalar(0.3 + k * 1.2); r.material.opacity = (1 - k) * 0.45; });
    fireflies.forEach(f => {
      const u = f.userData; f.position.set(u.x + Math.sin(t * 0.5 + u.ph) * 1.2, u.y + Math.sin(t * 1.3 + u.ph) * 0.4, u.z + Math.cos(t * 0.4 + u.ph) * 1.2);
      f.material.opacity = clamp(1 - dayK * 2.2, 0, 1) * (0.55 + Math.sin(t * 3 + u.ph) * 0.45);
    });

    // 花びら
    for (let i = petals.length - 1; i >= 0; i--) {
      const m = petals[i], u = m.userData;
      u.life -= dt; u.v.y -= 6 * dt; u.v.x *= 0.995;
      m.position.addScaledVector(u.v, dt); m.rotation.x += u.r.x * dt; m.rotation.y += u.r.y * dt; m.rotation.z += u.r.z * dt;
      if (m.position.y < 0.1) { m.position.y = 0.1; u.v.set(0, 0, 0); u.r.multiplyScalar(0.9); }
      if (u.life <= 0) { scene.remove(m); m.material.dispose(); petals.splice(i, 1); }
    }

    renderer.render(scene, camera);
  }
  let initialTheme = 'meadow';
  try { initialTheme = qs.get('theme') || localStorage.getItem('gaishoku-theme') || 'meadow'; } catch (e) { /* 既定のテーマ */ }
  setTheme(initialTheme, false);   // デバッグ: ?theme=river|lake|street|future
  frame();
  document.body.classList.add('webgl-ready');
})();
