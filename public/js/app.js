// =========================================================================
// GOD MODE ENGINE - Freeform + Animação + Diálogo
// =========================================================================

// --- 1. CONFIG & DOM ---
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const ui = {
  modeToggle: document.getElementById('mode-toggle'),
  buildDock: document.getElementById('build-dock'),
  playerHud: document.getElementById('player-hud'),
  hudWillVal: document.getElementById('hud-will-val'),
  hudWillFill: document.getElementById('hud-will-fill'),
  hudKeys: document.getElementById('hud-keys'),
  notifBanner: document.getElementById('notification-banner'),
  notifText: document.getElementById('notification-text'),
};

const uiExt = {
  dialogBox: document.getElementById('dialog-box'),
  dialogName: document.getElementById('dialog-name'),
  dialogText: document.getElementById('dialog-text'),
  dialogResp: document.getElementById('dialog-responses'),
  combatUI: document.getElementById('combat-ui'),
  combatLog: document.getElementById('combat-log'),
  combatPWill: document.getElementById('combat-player-will'),
  combatPFill: document.getElementById('combat-player-fill'),
  combatEHP: document.getElementById('combat-enemy-hp'),
  combatEFill: document.getElementById('combat-enemy-fill'),
  combatEName: document.getElementById('combat-enemy-name'),
  propsPanel: document.getElementById('properties-panel'),
  propsContent: document.getElementById('props-content'),
  spriteModal: document.getElementById('sprite-editor-modal'),
  spritePicker: document.getElementById('sprite-picker'),
  spritePickerList: document.getElementById('sprite-picker-list'),
  pickerSelectedName: document.getElementById('picker-selected-name'),
  seCanvas: document.getElementById('se-canvas'),
  seAnimList: document.getElementById('se-anim-list'),
  dialogEditorModal: document.getElementById('dialog-editor-modal'),
  dialogEditorContent: document.getElementById('dialog-editor-content'),
};

// --- 2. STATE ---
let gameState = null;
let spriteCache = {};

let isBuildMode = false;
let isDialogActive = false;
let isCombatActive = false;
let currentTool = 'select';
let selectedEntity = null;
let selectedDecoSpriteId = null;
let isDragging = false;
let dragHandle = null;
let dragStartX = 0, dragStartY = 0;
let dragOrig = null;
let _justDragged = false;
let currentDialogNPC = null;
let currentDialogNodeId = null;
let currentEnemy = null;
let combatEnemyMaxHP = 0;
let lastTime = 0;

const camera = { x: 0, y: 0 };
const mouse = { x: 0, y: 0, worldX: 0, worldY: 0 };
const keys = {};

// Editor de Spritesheet - estado temporário
const seState = {
  image: null,
  cols: 4, rows: 4, fw: 32, fh: 48,
  currentAnim: 'idle_down',
  animations: {}
};

const DEFAULT_ANIMS = [
  { id: 'idle_down',   label: 'Idle (baixo)',    def: '0' },
  { id: 'walk_down',   label: 'Andar (baixo)',   def: '0,1,2,3' },
  { id: 'idle_up',     label: 'Idle (cima)',     def: '4' },
  { id: 'walk_up',     label: 'Andar (cima)',    def: '4,5,6,7' },
  { id: 'idle_left',   label: 'Idle (esquerda)', def: '8' },
  { id: 'walk_left',   label: 'Andar (esquerda)',def: '8,9,10,11' },
  { id: 'idle_right',  label: 'Idle (direita)',  def: '12' },
  { id: 'walk_right',  label: 'Andar (direita)', def: '12,13,14,15' },
];

// --- 3. RESIZE & INPUT ---
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

window.addEventListener('mousemove', e => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.worldX = mouse.x + camera.x;
  mouse.worldY = mouse.y + camera.y;

  if (isDragging && selectedEntity && dragOrig) {
    _justDragged = true;
    const dx = mouse.worldX - dragStartX;
    const dy = mouse.worldY - dragStartY;
    const ent = selectedEntity;
    let nx = dragOrig.x, ny = dragOrig.y, nw = dragOrig.w, nh = dragOrig.h;
    switch (dragHandle) {
      case 'move': nx = dragOrig.x + dx; ny = dragOrig.y + dy; break;
      case 'tl': nx = dragOrig.x + dx; ny = dragOrig.y + dy; nw = dragOrig.w - dx; nh = dragOrig.h - dy; break;
      case 'tr': ny = dragOrig.y + dy; nw = dragOrig.w + dx; nh = dragOrig.h - dy; break;
      case 'bl': nx = dragOrig.x + dx; nw = dragOrig.w - dx; nh = dragOrig.h + dy; break;
      case 'br': nw = dragOrig.w + dx; nh = dragOrig.h + dy; break;
      case 'tm': ny = dragOrig.y + dy; nh = dragOrig.h - dy; break;
      case 'bm': nh = dragOrig.h + dy; break;
      case 'lm': nx = dragOrig.x + dx; nw = dragOrig.w - dx; break;
      case 'rm': nw = dragOrig.w + dx; break;
    }
    if (nw >= 16 && nh >= 16) {
      ent.x = nx; ent.y = ny; ent.w = nw; ent.h = nh;
    }
  }
});

// --- 4. BACKEND ---
async function loadProject() {
  try {
    const res = await fetch('/api/state');
    gameState = await res.json();
    initAnimState(gameState.player);
    await loadSpritesIntoCache();
    updatePlayerHUD();
    requestAnimationFrame(gameLoop);
  } catch (err) { console.error("Erro ao carregar:", err); }
}

async function saveProject() {
  try {
    ui.notifText.innerText = "Salvando...";
    ui.notifBanner.classList.remove('hidden');
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(gameState)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ' + res.status);
    ui.notifText.innerText = "Projeto Salvo!";
    setTimeout(() => ui.notifBanner.classList.add('hidden'), 2000);
  } catch (err) {
    console.error("Erro ao salvar:", err);
    ui.notifText.innerText = "ERRO: " + err.message;
    setTimeout(() => ui.notifBanner.classList.add('hidden'), 4000);
  }
}

function loadSpritesIntoCache() {
  return new Promise(resolve => {
    const ids = Object.keys(gameState.sprites || {});
    if (!ids.length) return resolve();
    let loaded = 0;
    ids.forEach(id => {
      const img = new Image();
      img.onload = () => { spriteCache[id] = img; loaded++; if (loaded === ids.length) resolve(); };
      img.onerror = () => { loaded++; if (loaded === ids.length) resolve(); };
      img.src = gameState.sprites[id].data;
    });
  });
}

// --- 5. UTILITIES ---
function getCurrentMap() {
  return gameState ? gameState.maps.find(m => m.id === gameState.currentMapId) : null;
}

function isAABB(r1, r2) {
  return r1.x < r2.x + r2.w && r1.x + r1.w > r2.x && r1.y < r2.y + r2.h && r1.y + r1.h > r2.y;
}

function getEntityRect(ent) {
  return { x: ent.x, y: ent.y, w: ent.w || 48, h: ent.h || 48 };
}

function getPlayerCollisionRect(offsetX, offsetY) {
  const p = gameState.player;
  const inset = { top: 12, left: 8, right: 8, bottom: 4 };
  return {
    x: p.x + offsetX + inset.left,
    y: p.y + offsetY + inset.top,
    w: p.w - inset.left - inset.right,
    h: p.h - inset.top - inset.bottom
  };
}

function getSpriteAnim(spriteId) {
  const sp = gameState.sprites[spriteId];
  return sp ? sp.animations : null;
}

// --- 6. ANIMATION SYSTEM ---
function initAnimState(target) {
  if (!target._anim) {
    target._anim = { currentAnim: 'idle_down', animFrame: 0, animTimer: 0, direction: 'down' };
  }
}

function getAnimState(entity) {
  if (!entity._anim) initAnimState(entity);
  return entity._anim;
}

function advanceAnimation(entity, dt) {
  const as = getAnimState(entity);
  const anims = getSpriteAnim(entity.spriteId);
  if (!anims) return;
  const anim = anims[as.currentAnim];
  if (!anim || !anim.frames || anim.frames.length < 2) return;
  as.animTimer += dt * 1000;
  if (as.animTimer >= anim.frameTime) {
    as.animTimer -= anim.frameTime;
    as.animFrame = (as.animFrame + 1) % anim.frames.length;
  }
}

function entityDirFromDelta(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  if (dy !== 0) return dy > 0 ? 'down' : 'up';
  return null;
}

function updatePlayerAnimation(dt) {
  const p = gameState.player;
  const as = getAnimState(p);
  let moving = false;
  if (keys['w'] || keys['arrowup']) { as.direction = 'up'; moving = true; }
  else if (keys['s'] || keys['arrowdown']) { as.direction = 'down'; moving = true; }
  if (keys['a'] || keys['arrowleft']) { as.direction = 'left'; moving = true; }
  else if (keys['d'] || keys['arrowright']) { as.direction = 'right'; moving = true; }
  as.currentAnim = (moving ? 'walk_' : 'idle_') + as.direction;
  advanceAnimation(p, dt);
}

function updateNPCAnimations(dt) {
  const map = getCurrentMap();
  if (!map) return;
  for (let ent of map.entities) {
    if (ent.type === 'npc' || ent.type === 'enemy') {
      const as = getAnimState(ent);
      advanceAnimation(ent, dt);
      // if no explicit behavior set, just use idle
      if (!ent._wanderTimer) {
        as.currentAnim = 'idle_' + (as.direction || 'down');
      }
    }
  }
}

function updateNPCWander(dt) {
  const map = getCurrentMap();
  if (!map) return;
  for (let ent of map.entities) {
    if (ent.type !== 'npc' || (ent.behavior !== 'wander' && ent.behavior !== 'patrol')) continue;
    const as = getAnimState(ent);

    if (ent.behavior === 'patrol' && ent.patrolPath && ent.patrolPath.length > 0) {
      if (ent.patrolIndex == null) ent.patrolIndex = 0;
      const target = ent.patrolPath[ent.patrolIndex];
      const dx = target.x - (ent.x + (ent.w || 48) / 2);
      const dy = target.y - (ent.y + (ent.h || 48) / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 8) {
        ent.patrolIndex = (ent.patrolIndex + 1) % ent.patrolPath.length;
        as.currentAnim = 'idle_' + (as.direction || 'down');
      } else {
        const speed = 70 * dt;
        ent.x += (dx / dist) * speed;
        ent.y += (dy / dist) * speed;
        const dir = entityDirFromDelta(dx, dy);
        if (dir) as.direction = dir;
        as.currentAnim = 'walk_' + as.direction;
      }
      advanceAnimation(ent, dt);
      continue;
    }

    if (ent.behavior !== 'wander') continue;
    if (!ent._wanderTimer) ent._wanderTimer = 0;
    if (!ent._wanderDir) ent._wanderDir = { dx: 0, dy: 0 };
    ent._wanderTimer -= dt;
    if (ent._wanderTimer <= 0) {
      const dirs = [
        { dx: 0, dy: 0 }, { dx: 0, dy: -60 }, { dx: 0, dy: 60 },
        { dx: -60, dy: 0 }, { dx: 60, dy: 0 }
      ];
      ent._wanderDir = dirs[Math.floor(Math.random() * dirs.length)];
      ent._wanderTimer = 1 + Math.random() * 3;
    }
    if (ent._wanderDir.dx !== 0 || ent._wanderDir.dy !== 0) {
      const dir = entityDirFromDelta(ent._wanderDir.dx, ent._wanderDir.dy);
      if (dir) as.direction = dir;
      const speed = 60 * dt;
      const nx = ent.x + ent._wanderDir.dx * dt;
      const ny = ent.y + ent._wanderDir.dy * dt;
      if (nx >= 0 && nx + (ent.w || 48) <= map.width) ent.x = nx;
      if (ny >= 0 && ny + (ent.h || 48) <= map.height) ent.y = ny;
      as.currentAnim = 'walk_' + as.direction;
    } else {
      as.currentAnim = 'idle_' + (as.direction || 'down');
    }
    advanceAnimation(ent, dt);
  }
}

function updateEnemyBehavior(dt) {
  const map = getCurrentMap();
  if (!map) return;
  const p = gameState.player;
  for (let ent of map.entities) {
    if (ent.type !== 'enemy') continue;
    const as = getAnimState(ent);

    // Patrulha
    if (ent.behavior === 'patrol' && ent.patrolPath && ent.patrolPath.length > 0) {
      if (ent.patrolIndex == null) ent.patrolIndex = 0;
      const target = ent.patrolPath[ent.patrolIndex];
      const dx = target.x - (ent.x + (ent.w || 48) / 2);
      const dy = target.y - (ent.y + (ent.h || 48) / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 8) {
        ent.patrolIndex = (ent.patrolIndex + 1) % ent.patrolPath.length;
        as.currentAnim = 'idle_' + (as.direction || 'down');
      } else {
        const speed = 70 * dt;
        ent.x += (dx / dist) * speed;
        ent.y += (dy / dist) * speed;
        const dir = entityDirFromDelta(dx, dy);
        if (dir) as.direction = dir;
        as.currentAnim = 'walk_' + as.direction;
      }
      advanceAnimation(ent, dt);
      continue;
    }

    if (ent.behavior !== 'follow') continue;
    const pRect = { x: p.x - 10, y: p.y - 10, w: p.w + 20, h: p.h + 20 };
    const eRect = getEntityRect(ent);
    if (isAABB(pRect, eRect)) continue;
    const dx = p.x - ent.x;
    const dy = p.y - ent.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 30 && dist < 500) {
      const speed = 80 * dt;
      ent.x += (dx / dist) * speed;
      ent.y += (dy / dist) * speed;
      const dir = entityDirFromDelta(dx, dy);
      if (dir) as.direction = dir;
      as.currentAnim = 'walk_' + as.direction;
    } else {
      as.currentAnim = 'idle_' + (as.direction || 'down');
    }
    advanceAnimation(ent, dt);
  }
}

// --- 7. COLLISION ---
function checkBarrierCollision(nextX, nextY) {
  const map = getCurrentMap();
  if (!map) return false;
  const pRect = getPlayerCollisionRect(nextX - gameState.player.x, nextY - gameState.player.y);
  for (let ent of map.entities) {
    if (ent.type === 'barrier') {
      if (isAABB(pRect, getEntityRect(ent))) return true;
    }
  }
  const p = gameState.player;
  if (nextX < 0 || nextY < 0 || nextX + p.w > map.width || nextY + p.h > map.height) return true;
  return false;
}

// --- 8. GAME LOOP ---
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;
  update(dt);
  render();
  requestAnimationFrame(gameLoop);
}

function update(dt) {
  if (!gameState || isBuildMode || isDialogActive || isCombatActive) return;

  const p = gameState.player;
  const speed = p.speed * dt;
  let dx = 0, dy = 0;

  if (keys['w'] || keys['arrowup']) dy -= speed;
  if (keys['s'] || keys['arrowdown']) dy += speed;
  if (keys['a'] || keys['arrowleft']) dx -= speed;
  if (keys['d'] || keys['arrowright']) dx += speed;

  if (dx !== 0) { if (!checkBarrierCollision(p.x + dx, p.y)) p.x += dx; }
  if (dy !== 0) { if (!checkBarrierCollision(p.x, p.y + dy)) p.y += dy; }

  camera.x = p.x - (canvas.width / 2) + (p.w / 2);
  camera.y = p.y - (canvas.height / 2) + (p.h / 2);

  updatePlayerAnimation(dt);
  updateNPCAnimations(dt);
  updateNPCWander(dt);
  updateEnemyBehavior(dt);
  checkTriggers();
}

// --- 9. RENDERER ---
// DENTRO DO app.js
function drawEntitySprite(ent, isPlayer) {
  const spId = ent.spriteId;
  const img = spId ? spriteCache[spId] : null;
  const w = ent.w || 48;
  const h = ent.h || 48;

  if (img) {
    const spData = gameState.sprites[spId];
    const as = getAnimState(ent);
    const anims = spData.animations || {};
    const animData = anims[as.currentAnim];

    if (animData && animData.frames && animData.frames.length > 0) {
      const frameIdx = animData.frames[as.animFrame % animData.frames.length];
      const cols = spData.sheetCols || 1;
      const rows = spData.sheetRows || 1;
      
      // A CORREÇÃO ESTÁ AQUI:
      // Ignoramos o spData.frameW e calculamos o tamanho real dividindo a imagem!
      const realFw = img.width / cols;
      const realFh = img.height / rows;
      
      const sx = (frameIdx % cols) * realFw;
      const sy = Math.floor(frameIdx / cols) * realFh;
      
      // Cortamos a imagem usando o tamanho real e desenhamos na tela
      ctx.drawImage(img, sx, sy, realFw, realFh, ent.x, ent.y, w, h);
    } else {
      // Animação ausente — sprite inteiro
      ctx.drawImage(img, 0, 0, img.width, img.height, ent.x, ent.y, w, h);
    }
  } else if (ent.type === 'portal') {
    // Portal invisível — só mostra outline sutil no build mode
    if (isBuildMode) {
      ctx.strokeStyle = 'rgba(108,92,231,0.3)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(ent.x, ent.y, w, h);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(108,92,231,0.08)';
      ctx.fillRect(ent.x, ent.y, w, h);
    }
  } else {
    if (isPlayer) { ctx.fillStyle = '#6b8af5'; }
    else {
      const colors = { barrier: '#3d3d3d', npc: '#00b894', enemy: '#d63031',
        keyItem: '#fdcb6e', decoration: '#a29bfe' };
      ctx.fillStyle = colors[ent.type] || '#fff';
    }
    ctx.fillRect(ent.x, ent.y, w, h);
    ctx.strokeStyle = ent.type === 'barrier' ? '#555' : (isPlayer ? '#fff' : 'rgba(255,255,255,0.3)');
    ctx.lineWidth = ent.type === 'barrier' ? 2 : (isPlayer ? 2 : 1);
    ctx.strokeRect(ent.x, ent.y, w, h);
  }

  if ((ent.type === 'npc' || ent.type === 'enemy') && ent.name) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    ctx.fillText(ent.name, ent.x + w / 2, ent.y - 6);
    ctx.shadowBlur = 0;
  }

  // Barra de HP para inimigos
  if (ent.type === 'enemy' && ent.hp !== undefined) {
    const bw = w;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(ent.x, ent.y - 8, bw, 4);
    ctx.fillStyle = '#ef476f';
    ctx.fillRect(ent.x, ent.y - 8, bw * Math.max(0, ent.hp) / 50, 4);
  }
}

function render() {
  if (!gameState) return;
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(-camera.x, -camera.y);

  const map = getCurrentMap();
  if (!map) return ctx.restore();

  ctx.fillStyle = map.backgroundColor || '#2d3436';
  ctx.fillRect(0, 0, map.width, map.height);

  if (isBuildMode) {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= map.width; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, map.height); ctx.stroke(); }
    for (let y = 0; y <= map.height; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(map.width, y); ctx.stroke(); }
  }

  const renderables = [...map.entities];
  const pRender = { ...gameState.player, type: 'player', isPlayer: true };
  if (!pRender._anim) pRender._anim = getAnimState(gameState.player);
  renderables.push(pRender);
  renderables.sort((a, b) => (a.y + (a.h || 48)) - (b.y + (b.h || 48)));

  for (let ent of renderables) {
    drawEntitySprite(ent, ent.isPlayer);

    // Desenhar rota de patrulha em build mode
    if (isBuildMode && ent.patrolPath && ent.patrolPath.length > 0) {
      const path = ent.patrolPath;
      ctx.strokeStyle = 'rgba(46,204,113,0.6)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ent.x + (ent.w || 48) / 2, ent.y + (ent.h || 48) / 2);
      path.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.stroke();
      ctx.setLineDash([]);
      path.forEach((p, i) => {
        ctx.fillStyle = 'rgba(46,204,113,0.8)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(i + 1, p.x, p.y);
      });
    }

    if (isBuildMode && selectedEntity && selectedEntity.id === ent.id && !ent.isPlayer) {
      ctx.strokeStyle = '#ffeaa7';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(ent.x - 2, ent.y - 2, (ent.w || 48) + 4, (ent.h || 48) + 4);
      ctx.setLineDash([]);
      // Alças de redimensionamento
      const hs = 8, hh = 8;
      const hw = ent.w || 48, he = ent.h || 48;
      const handles = [
        { x: ent.x - hs/2, y: ent.y - hs/2, id: 'tl' },
        { x: ent.x + hw - hs/2, y: ent.y - hs/2, id: 'tr' },
        { x: ent.x - hs/2, y: ent.y + he - hs/2, id: 'bl' },
        { x: ent.x + hw - hs/2, y: ent.y + he - hs/2, id: 'br' },
        { x: ent.x + hw/2 - hs/2, y: ent.y - hs/2, id: 'tm' },
        { x: ent.x + hw/2 - hs/2, y: ent.y + he - hs/2, id: 'bm' },
        { x: ent.x - hs/2, y: ent.y + he/2 - hs/2, id: 'lm' },
        { x: ent.x + hw - hs/2, y: ent.y + he/2 - hs/2, id: 'rm' },
      ];
      handles.forEach(h => {
        ctx.fillStyle = '#ffeaa7';
        ctx.fillRect(h.x, h.y, hs, hh);
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        ctx.strokeRect(h.x, h.y, hs, hh);
      });
    }
  }

  if (isBuildMode && currentTool !== 'select' && currentTool !== 'erase') {
    const gw = 48, gh = 48;
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(mouse.worldX - gw / 2, mouse.worldY - gh / 2, gw, gh);
    ctx.strokeRect(mouse.worldX - gw / 2, mouse.worldY - gh / 2, gw, gh);
    if (currentTool === 'decoration' && selectedDecoSpriteId && spriteCache[selectedDecoSpriteId]) {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(spriteCache[selectedDecoSpriteId], 0, 0, 32, 32, mouse.worldX - gw / 2, mouse.worldY - gh / 2, gw, gh);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function updatePlayerHUD() {
  ui.hudWillVal.innerText = gameState.player.will;
  ui.hudWillFill.style.width = Math.max(0, (gameState.player.will / gameState.player.maxWill) * 100) + '%';
  ui.hudKeys.innerText = gameState.inventory.keyItems.length;
}

// --- 10. TRIGGERS ---
function checkTriggers() {
  const map = getCurrentMap();
  if (!map) return;
  const p = gameState.player;
  const pRect = { x: p.x, y: p.y, w: p.w, h: p.h };
  for (let i = map.entities.length - 1; i >= 0; i--) {
    const ent = map.entities[i];
    const eRect = getEntityRect(ent);
    if (!isAABB(pRect, eRect)) continue;
    if (ent.type === 'portal') {
      gameState.currentMapId = ent.targetMap || gameState.currentMapId;
      gameState.player.x = parseFloat(ent.targetX) || 100;
      gameState.player.y = parseFloat(ent.targetY) || 100;
      return;
    }
    if (ent.type === 'keyItem') {
      gameState.inventory.keyItems.push(ent.id);
      map.entities.splice(i, 1);
      showNotification("Item Chave Coletado!");
      updatePlayerHUD();
    }
  }
}

// --- 11. DIALOGUE ENGINE ---
function startDialog(npc) {
  isDialogActive = true;
  currentDialogNPC = npc;

  if (npc.dialogTree && npc.dialogTree.nodes) {
    currentDialogNodeId = npc.dialogTree.startId || Object.keys(npc.dialogTree.nodes)[0];
    showDialogNode();
  } else {
    uiExt.dialogName.innerText = npc.name || "Desconhecido";
    uiExt.dialogText.innerText = npc.dialog || "...";
    uiExt.dialogResp.innerHTML =
      '<button class="glass-btn dialog-close-btn" onclick="closeDialog()">Continuar</button>';
    uiExt.dialogBox.classList.remove('hidden');
  }
}

function showDialogNode() {
  const npc = currentDialogNPC;
  const tree = npc.dialogTree;
  if (!tree || !tree.nodes) { closeDialog(); return; }
  const node = tree.nodes[currentDialogNodeId];
  if (!node) { closeDialog(); return; }

  uiExt.dialogName.innerText = npc.name || "Desconhecido";
  uiExt.dialogText.innerText = node.text;
  uiExt.dialogResp.innerHTML = '';

  if (node.responses && node.responses.length > 0) {
    node.responses.forEach(r => {
      const btn = document.createElement('button');
      btn.className = 'glass-btn dialog-resp-btn';
      btn.innerText = r.text;
      btn.addEventListener('click', () => {
        if (r.nextId && tree.nodes[r.nextId]) {
          currentDialogNodeId = r.nextId;
          showDialogNode();
        } else {
          closeDialog();
        }
      });
      uiExt.dialogResp.appendChild(btn);
    });
  } else {
    const btn = document.createElement('button');
    btn.className = 'glass-btn dialog-close-btn';
    btn.innerText = 'Continuar';
    btn.addEventListener('click', closeDialog);
    uiExt.dialogResp.appendChild(btn);
  }
  uiExt.dialogBox.classList.remove('hidden');
}

function closeDialog() {
  isDialogActive = false;
  currentDialogNPC = null;
  currentDialogNodeId = null;
  uiExt.dialogBox.classList.add('hidden');
}

// Interaction key (Space)
window.addEventListener('keyup', e => {
  if (e.code === 'Space') {
    if (isDialogActive) { closeDialog(); return; }
    if (!isBuildMode && !isCombatActive) handleInteraction();
  }
});

function handleInteraction() {
  const map = getCurrentMap();
  if (!map) return;
  const p = gameState.player;
  const pRect = { x: p.x - 10, y: p.y - 10, w: p.w + 20, h: p.h + 20 };
  for (let ent of map.entities) {
    if (ent.type === 'npc' || ent.type === 'enemy') {
      if (isAABB(pRect, getEntityRect(ent))) {
        if (ent.type === 'npc') startDialog(ent);
        if (ent.type === 'enemy') startCombat(ent);
        break;
      }
    }
  }
}

// --- 12. COMBAT ---
function startCombat(enemy) {
  isCombatActive = true;
  currentEnemy = enemy;
  combatEnemyMaxHP = enemy.hp || 50;
  uiExt.combatEName.innerText = enemy.name || "Inimigo";
  uiExt.combatLog.innerHTML = `<p>O <b>${enemy.name || 'Inimigo'}</b> impõe sua Tese sobre você!</p>`;
  updateCombatUI();
  uiExt.combatUI.classList.remove('hidden');
}

function updateCombatUI() {
  const p = gameState.player;
  uiExt.combatPWill.innerText = p.will;
  uiExt.combatPFill.style.width = Math.max(0, (p.will / p.maxWill) * 100) + '%';
  const eHp = currentEnemy.hp || 0;
  uiExt.combatEHP.innerText = Math.max(0, eHp);
  uiExt.combatEFill.style.width = Math.max(0, (eHp / combatEnemyMaxHP) * 100) + '%';
}

function logCombat(msg, color) {
  uiExt.combatLog.innerHTML += `<p style="margin-bottom:4px;color:${color||'#fff'}">${msg}</p>`;
  uiExt.combatLog.scrollTop = uiExt.combatLog.scrollHeight;
}

document.querySelectorAll('.action-btn').forEach(btn => {
  btn.addEventListener('click', e => {
    if (!isCombatActive || !currentEnemy) return;
    handleCombatTurn(e.target.dataset.action);
  });
});

function handleCombatTurn(action) {
  const p = gameState.player;
  let dmg = 0;
  switch (action) {
    case 'escutar': p.will = Math.min(p.maxWill, p.will + 5); dmg = 1;
      logCombat('> Você escutou (+5 Vontade)', '#06d6a0'); break;
    case 'questionar': dmg = 5;
      logCombat('> Você questionou as falhas (-5 Tese)', '#6b8af5'); break;
    case 'reenquadrar': p.will = Math.min(p.maxWill, p.will + 2); dmg = 2;
      logCombat('> Você reenquadrou (+2 Vontade, -2 Tese)', 'cyan'); break;
    case 'afirmar': p.will -= 5; dmg = 15;
      logCombat('> Você impôs sua verdade (-5 Vontade, -15 Tese)', 'yellow'); break;
  }
  currentEnemy.hp -= dmg;
  updateCombatUI();
  if (currentEnemy.hp <= 0) return winCombat();
  if (p.will <= 0) return loseCombat();
  setTimeout(() => {
    if (!isCombatActive) return;
    const eDmg = currentEnemy.damage || 10;
    p.will -= eDmg;
    logCombat(`> ${currentEnemy.name} contra-argumenta! (-${eDmg} Vontade)`, '#ef476f');
    updateCombatUI();
    if (p.will <= 0) loseCombat();
  }, 1000);
}

function winCombat() {
  logCombat('<b>VITÓRIA! Tese quebrada.</b>', '#06d6a0');
  setTimeout(() => {
    const map = getCurrentMap();
    if (map) map.entities = map.entities.filter(e => e.id !== currentEnemy.id);
    endCombat();
  }, 1500);
}

function loseCombat() {
  logCombat('<b>SUA VONTADE FOI QUEBRADA...</b>', '#ef476f');
  setTimeout(() => { gameState.player.will = gameState.player.maxWill; endCombat(); }, 1500);
}

function endCombat() {
  isCombatActive = false;
  currentEnemy = null;
  uiExt.combatUI.classList.add('hidden');
  updatePlayerHUD();
}

function showNotification(msg) {
  ui.notifText.innerText = msg;
  ui.notifBanner.classList.remove('hidden');
  ui.notifBanner.style.animation = 'none';
  ui.notifBanner.offsetHeight;
  ui.notifBanner.style.animation = null;
  setTimeout(() => ui.notifBanner.classList.add('hidden'), 3000);
}

// --- 13. BUILD MODE ---
ui.modeToggle.addEventListener('click', () => {
  isBuildMode = !isBuildMode;
  ui.modeToggle.innerText = isBuildMode ? "MODO: CONSTRUIR" : "MODO: JOGAR";
  ui.modeToggle.style.background = isBuildMode ? '#e15f41' : 'var(--accent)';
  ui.buildDock.classList.toggle('hidden', !isBuildMode);
  ui.playerHud.classList.toggle('hidden', isBuildMode);
  uiExt.spritePicker.classList.add('hidden');
  if (!isBuildMode) {
    uiExt.propsPanel.classList.add('hidden');
    selectedEntity = null;
    selectedDecoSpriteId = null;
  }
});

document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', e => {
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    currentTool = e.target.dataset.tool;
    uiExt.spritePicker.classList.toggle('hidden', currentTool !== 'decoration');
    if (currentTool === 'decoration') populateSpritePicker();
    if (currentTool === 'select') selectedEntity = null;
  });
});

function populateSpritePicker() {
  const list = uiExt.spritePickerList;
  list.innerHTML = '';
  const ids = Object.keys(gameState.sprites || {});
  if (!ids.length) {
    list.innerHTML = '<p style="padding:8px;opacity:0.6">Nenhum sprite. Use Editor primeiro.</p>';
    // Botão para abrir editor direto
    const btn = document.createElement('button');
    btn.className = 'glass-btn';
    btn.innerText = 'Abrir Editor';
    btn.style.marginTop = '8px';
    btn.addEventListener('click', () => {
      uiExt.spriteModal.classList.remove('hidden');
      openSpriteEditor();
    });
    list.appendChild(btn);
    return;
  }
  ids.forEach(id => {
    const div = document.createElement('div');
    div.className = 'picker-item';
    if (id === selectedDecoSpriteId) div.classList.add('active');
    const img = spriteCache[id];
    if (img) {
      const t = document.createElement('img');
      t.src = img.src; t.width = 48; t.height = 48;
      div.appendChild(t);
    } else {
      const p = document.createElement('div');
      p.style.cssText = 'width:48px;height:48px;background:rgba(255,255,255,0.1);border-radius:4px';
      div.appendChild(p);
    }
    const label = document.createElement('span');
    label.innerText = id;
    div.appendChild(label);
    div.addEventListener('click', () => {
      document.querySelectorAll('.picker-item').forEach(i => i.classList.remove('active'));
      div.classList.add('active');
      selectedDecoSpriteId = id;
      uiExt.pickerSelectedName.innerText = id;
    });
    list.appendChild(div);
  });
}

canvas.addEventListener('mousedown', (e) => {
  if (!isBuildMode || !gameState || !selectedEntity) return;
  const cx = mouse.worldX, cy = mouse.worldY;
  const ent = selectedEntity;
  const ew = ent.w || 48, eh = ent.h || 48, hs = 8;
  const handles = [
    { x: ent.x - hs/2, y: ent.y - hs/2, id: 'tl' },
    { x: ent.x + ew - hs/2, y: ent.y - hs/2, id: 'tr' },
    { x: ent.x - hs/2, y: ent.y + eh - hs/2, id: 'bl' },
    { x: ent.x + ew - hs/2, y: ent.y + eh - hs/2, id: 'br' },
    { x: ent.x + ew/2 - hs/2, y: ent.y - hs/2, id: 'tm' },
    { x: ent.x + ew/2 - hs/2, y: ent.y + eh - hs/2, id: 'bm' },
    { x: ent.x - hs/2, y: ent.y + eh/2 - hs/2, id: 'lm' },
    { x: ent.x + ew - hs/2, y: ent.y + eh/2 - hs/2, id: 'rm' },
  ];
  const hitHandle = handles.find(h => cx >= h.x && cx <= h.x + hs && cy >= h.y && cy <= h.y + hs);
  if (hitHandle) {
    isDragging = true; dragHandle = hitHandle.id;
    dragStartX = cx; dragStartY = cy;
    dragOrig = { x: ent.x, y: ent.y, w: ew, h: eh };
    return;
  }
  if (cx >= ent.x && cx <= ent.x + ew && cy >= ent.y && cy <= ent.y + eh) {
    isDragging = true; dragHandle = 'move';
    dragStartX = cx; dragStartY = cy;
    dragOrig = { x: ent.x, y: ent.y, w: ew, h: eh };
  }
});

window.addEventListener('mouseup', () => {
  if (isDragging) { isDragging = false; dragHandle = null; dragOrig = null; }
});

canvas.addEventListener('click', (ev) => {
  if (_justDragged) { _justDragged = false; return; }
  if (!isBuildMode || !gameState) return;
  const map = getCurrentMap();
  const cx = mouse.worldX, cy = mouse.worldY;
  const clickedEntity = map.entities.find(ent => {
    const r = getEntityRect(ent);
    return cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h;
  });

  if (currentTool === 'select') {
    // Ctrl+Click adiciona waypoint de patrulha
    if (ev.ctrlKey && selectedEntity && (selectedEntity.type === 'npc' || selectedEntity.type === 'enemy')) {
      if (!selectedEntity.patrolPath) selectedEntity.patrolPath = [];
      selectedEntity.patrolPath.push({ x: Math.round(cx), y: Math.round(cy) });
      openPropertiesPanel();
      return;
    }
    selectedEntity = clickedEntity || null;
    selectedEntity ? openPropertiesPanel() : uiExt.propsPanel.classList.add('hidden');
  } else if (currentTool === 'erase') {
    if (clickedEntity) {
      map.entities = map.entities.filter(e => e.id !== clickedEntity.id);
      uiExt.propsPanel.classList.add('hidden');
      selectedEntity = null;
    }
  } else {
    const newEnt = {
      id: 'ent_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      type: currentTool,
      x: cx - 24, y: cy - 24, w: 48, h: 48
    };
    switch (currentTool) {
      case 'portal':
        newEnt.targetMap = 'main'; newEnt.targetX = 400; newEnt.targetY = 300;
        break;
      case 'npc':
        newEnt.name = 'Aldeão'; newEnt.dialog = 'Olá!'; newEnt.behavior = 'stay'; newEnt.patrolPath = [];
        newEnt.dialogTree = {
          startId: 'node_1',
          nodes: {
            'node_1': { text: 'Olá, viajante!', responses: [
              { text: 'Quem é você?', nextId: 'node_2' },
              { text: 'Tchau!', nextId: 'node_3' }
            ]},
            'node_2': { text: 'Sou um aldeão desta vila.', responses: [
              { text: 'Entendi', nextId: 'node_1' }
            ]},
            'node_3': { text: 'Até mais!', responses: [] }
          }
        };
        break;
      case 'enemy':
        newEnt.name = 'Sombra'; newEnt.hp = 50; newEnt.damage = 10; newEnt.behavior = 'stay'; newEnt.patrolPath = [];
        break;
      case 'decoration':
        if (!selectedDecoSpriteId) { showNotification("Selecione um sprite!"); return; }
        newEnt.spriteId = selectedDecoSpriteId;
        newEnt.name = selectedDecoSpriteId;
        const sd = gameState.sprites[selectedDecoSpriteId];
        if (sd) { newEnt.w = sd.frameW || 48; newEnt.h = sd.frameH || 48; }
        break;
    }
    initAnimState(newEnt);
    map.entities.push(newEnt);
    selectedEntity = newEnt;
    openPropertiesPanel();
  }
});

// --- 14. PROPERTIES PANEL ---
function renderPatrolPathList(ent) {
  if (!ent.patrolPath || !ent.patrolPath.length) return '<p style="opacity:0.5;font-size:11px">Nenhum waypoint definido.</p>';
  return ent.patrolPath.map((p, i) =>
    `<div style="display:flex;align-items:center;gap:4px;margin:2px 0">
      <span style="font-size:11px;width:16px;color:var(--accent)">${i+1}.</span>
      <span style="font-size:11px">(${Math.round(p.x)}, ${Math.round(p.y)})</span>
      <button class="glass-btn small se-del-anim" data-patrol-del="${i}" style="margin-left:4px">X</button>
    </div>`
  ).join('');
}

function bindPatrolBtn(btnId, ent, containerId) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.addEventListener('click', () => {
    if (!ent.patrolPath) ent.patrolPath = [];
    const cx = ent.x + (ent.w || 48) / 2;
    const cy = ent.y + (ent.h || 48) / 2;
    ent.patrolPath.push({ x: Math.round(cx), y: Math.round(cy) });
    const cont = document.getElementById(containerId);
    if (cont) cont.innerHTML = renderPatrolPathList(ent);
    // Rebinder botões de remoção
    cont.querySelectorAll('[data-patrol-del]').forEach(b => {
      b.addEventListener('click', () => {
        const idx = parseInt(b.dataset.patrolDel);
        if (ent.patrolPath) ent.patrolPath.splice(idx, 1);
        cont.innerHTML = renderPatrolPathList(ent);
      });
    });
  });
}

function openPropertiesPanel() {
  if (!selectedEntity) return;
  uiExt.propsPanel.classList.remove('hidden');
  const e = selectedEntity;

  let html = `
    <div class="prop-group"><label>ID</label><input class="glass-input" disabled value="${e.id}"></div>
    <div class="prop-group"><label>X</label><input id="prop-x" class="glass-input" value="${Math.round(e.x)}"></div>
    <div class="prop-group"><label>Y</label><input id="prop-y" class="glass-input" value="${Math.round(e.y)}"></div>
    <div class="prop-group"><label>W</label><input id="prop-w" class="glass-input" value="${e.w || 48}"></div>
    <div class="prop-group"><label>H</label><input id="prop-h" class="glass-input" value="${e.h || 48}"></div>
    <div class="prop-group"><label>Sprite</label>
      <select id="prop-sprite" class="glass-input">
        <option value="">(nenhum)</option>
        ${Object.keys(gameState.sprites || {}).map(sid =>
          `<option value="${sid}" ${e.spriteId === sid ? 'selected' : ''}>${sid}</option>`
        ).join('')}
      </select>
    </div>
  `;

  if (e.type === 'portal') {
    html += `
      <div class="prop-group"><label>Mapa Destino</label><input id="prop-tmap" class="glass-input" value="${e.targetMap || ''}"></div>
      <div class="prop-group"><label>Destino X</label><input id="prop-tx" class="glass-input" value="${e.targetX || 0}"></div>
      <div class="prop-group"><label>Destino Y</label><input id="prop-ty" class="glass-input" value="${e.targetY || 0}"></div>`;
  }
  if (e.type === 'npc') {
    html += `
      <div class="prop-group"><label>Nome</label><input id="prop-nname" class="glass-input" value="${e.name || ''}"></div>
      <div class="prop-group"><label>Comportamento</label>
        <select id="prop-nbeh" class="glass-input">
          <option value="stay" ${e.behavior === 'stay' ? 'selected' : ''}>Parado</option>
          <option value="wander" ${e.behavior === 'wander' ? 'selected' : ''}>Andar</option>
          <option value="patrol" ${e.behavior === 'patrol' ? 'selected' : ''}>Patrulha</option>
        </select>
      </div>
      <button id="btn-edit-dialogue" class="glass-btn" style="width:100%;margin-top:8px">💬 Editar Árvore de Diálogo</button>
      <div class="prop-group" style="margin-top:8px">
        <label>Diálogo Simples (se não usar árvore)</label>
        <textarea id="prop-ndialog" class="glass-input" rows="2">${e.dialog || ''}</textarea>
      </div>
      <div class="prop-group" style="margin-top:12px;border-top:1px solid rgba(255,255,255,0.1);padding-top:8px">
        <label>🚶 Rota de Patrulha</label>
        <div id="patrol-npc-list">${renderPatrolPathList(e)}</div>
        <button id="btn-add-patrol-npc" class="glass-btn small" style="margin-top:4px">+ Add Waypoint (posição atual)</button>
      </div>`;
  }
  if (e.type === 'enemy') {
    html += `
      <div class="prop-group"><label>Nome</label><input id="prop-ename" class="glass-input" value="${e.name || ''}"></div>
      <div class="prop-group"><label>Comportamento</label>
        <select id="prop-ebeh" class="glass-input">
          <option value="stay" ${e.behavior === 'stay' ? 'selected' : ''}>Parado</option>
          <option value="follow" ${e.behavior === 'follow' ? 'selected' : ''}>Perseguir</option>
          <option value="patrol" ${e.behavior === 'patrol' ? 'selected' : ''}>Patrulha</option>
        </select>
      </div>
      <div class="prop-group"><label>HP (Tese)</label><input id="prop-ehp" class="glass-input" value="${e.hp || 50}"></div>
      <div class="prop-group"><label>Dano</label><input id="prop-edmg" class="glass-input" value="${e.damage || 10}"></div>
      <div class="prop-group" style="margin-top:12px;border-top:1px solid rgba(255,255,255,0.1);padding-top:8px">
        <label>🚶 Rota de Patrulha</label>
        <div id="patrol-enemy-list">${renderPatrolPathList(e)}</div>
        <button id="btn-add-patrol-enemy" class="glass-btn small" style="margin-top:4px">+ Add Waypoint (posição atual)</button>
      </div>`;
  }
  if (e.type === 'decoration') {
    html += `
      <div class="prop-group"><label>Nome</label><input id="prop-dname" class="glass-input" value="${e.name || ''}"></div>`;
  }

  uiExt.propsContent.innerHTML = html;

  uiExt.propsContent.querySelectorAll('input, textarea, select').forEach(inp => {
    inp.addEventListener('input', ev => {
      const v = ev.target.value, n = parseFloat(v), id = ev.target.id;
      if (id === 'prop-x') e.x = isNaN(n) ? e.x : n;
      if (id === 'prop-y') e.y = isNaN(n) ? e.y : n;
      if (id === 'prop-w') e.w = isNaN(n) ? e.w : n;
      if (id === 'prop-h') e.h = isNaN(n) ? e.h : n;
      if (id === 'prop-tmap') e.targetMap = v;
      if (id === 'prop-tx') e.targetX = isNaN(n) ? e.targetX : n;
      if (id === 'prop-ty') e.targetY = isNaN(n) ? e.targetY : n;
      if (id === 'prop-nname' || id === 'prop-ename' || id === 'prop-dname') e.name = v;
      if (id === 'prop-nbeh' || id === 'prop-ebeh') e.behavior = v;
      if (id === 'prop-ndialog') e.dialog = v;
      if (id === 'prop-ehp') e.hp = isNaN(n) ? e.hp : n;
      if (id === 'prop-edmg') e.damage = isNaN(n) ? e.damage : n;
      if (id === 'prop-sprite') {
        e.spriteId = v || null;
        const sp = gameState.sprites[v];
        if (sp) { e.w = sp.frameW || 48; e.h = sp.frameH || 48; }
        if (!e._anim) initAnimState(e);
      }
    });
  });

  const btnDialogue = document.getElementById('btn-edit-dialogue');
  if (btnDialogue) btnDialogue.addEventListener('click', () => openDialogueEditor(e));

  // Bind botões da rota de patrulha
  setTimeout(() => {
    document.querySelectorAll('[data-patrol-del]').forEach(b => {
      b.addEventListener('click', () => {
        const idx = parseInt(b.dataset.patrolDel);
        if (e.patrolPath) e.patrolPath.splice(idx, 1);
        const cont = document.getElementById('patrol-npc-list') || document.getElementById('patrol-enemy-list');
        if (cont) cont.innerHTML = renderPatrolPathList(e);
      });
    });
    bindPatrolBtn('btn-add-patrol-npc', e, 'patrol-npc-list');
    bindPatrolBtn('btn-add-patrol-enemy', e, 'patrol-enemy-list');
  }, 0);
}

// --- 15. SPRITE EDITOR (com Spritesheet + Animações) ---
bindSafe('btn-sprite-editor', () => {
  uiExt.spriteModal.classList.remove('hidden');
  renderSpriteList();
});

bindSafe('close-sprite-editor', () => {
  uiExt.spriteModal.classList.add('hidden');
});

function openSpriteEditor() {
  uiExt.spriteModal.classList.remove('hidden');
  renderSpriteList();
}

bindSafe('btn-add-sprite', () => {
  const fileInput = document.getElementById('sprite-upload');
  const sid = document.getElementById('sprite-id').value.trim();
  if (!sid || fileInput.files.length === 0) return alert('Preencha ID e selecione imagem');

  const file = fileInput.files[0];
  const reader = new FileReader();
  reader.onload = async e => {
    const base64 = e.target.result;
    const img = new Image();
    img.onload = () => {
      // Auto-detecta cols/rows se frameW/frameH definidos
      const fw = parseInt(document.getElementById('sprite-fw').value) || 32;
      const fh = parseInt(document.getElementById('sprite-fh').value) || 32;
      const cols = parseInt(document.getElementById('sprite-cols').value) || Math.floor(img.width / fw);
      const rows = parseInt(document.getElementById('sprite-rows').value) || Math.floor(img.height / fh);

      gameState.sprites[sid] = {
        data: base64,
        sheetCols: cols,
        sheetRows: rows,
        frameW: fw,
        frameH: fh,
        animations: {}
      };

      // Animações padrão
      DEFAULT_ANIMS.forEach(a => {
        const frames = a.def.split(',').map(Number).filter(i => i < cols * rows);
        gameState.sprites[sid].animations[a.id] = { frames, frameTime: 150 };
      });
      // idle_* animations com frameTime maior
      ['idle_down','idle_up','idle_left','idle_right'].forEach(key => {
        if (gameState.sprites[sid].animations[key]) {
          gameState.sprites[sid].animations[key].frameTime = 500;
        }
      });

      spriteCache[sid] = img;
      renderSpriteList();
      showNotification("Sprite adicionado!");
    };
    img.src = base64;
  };
  reader.readAsDataURL(file);
});

function renderSpriteList() {
  const list = document.getElementById('sprite-list');
  list.innerHTML = '';
  if (!gameState.sprites) return;
  Object.keys(gameState.sprites).forEach(id => {
    const div = document.createElement('div');
    div.className = 'sprite-item';
    const preview = document.createElement('div');
    preview.className = 'sprite-preview';
    const img = spriteCache[id];
    if (img) {
      const t = document.createElement('img');
      t.src = img.src; t.width = 48; t.height = 48;
      preview.appendChild(t);
    }
    const info = document.createElement('div');
    info.className = 'sprite-info';
    const sp = gameState.sprites[id];
    const animCount = sp.animations ? Object.keys(sp.animations).length : 0;
    info.innerHTML = `<b>${id}</b><br><small>${sp.sheetCols||'?'}x${sp.sheetRows||'?'} · ${animCount} anims</small>`;

    const editBtn = document.createElement('button');
    editBtn.className = 'glass-btn small';
    editBtn.innerText = '✎';
    editBtn.addEventListener('click', () => openAnimEditor(id));

    const delBtn = document.createElement('button');
    delBtn.className = 'glass-btn small';
    delBtn.innerText = 'X';
    delBtn.addEventListener('click', () => {
      delete gameState.sprites[id];
      delete spriteCache[id];
      renderSpriteList();
    });

    div.appendChild(preview);
    div.appendChild(info);
    div.appendChild(editBtn);
    div.appendChild(delBtn);
    list.appendChild(div);
  });
}

// --- Editor de Animações ---
function openAnimEditor(spriteId) {
  const sp = gameState.sprites[spriteId];
  if (!sp) return;

  document.getElementById('se-editor').classList.remove('hidden');
  const head = document.getElementById('se-editor-head');
  if (head) head.innerText = '✎ Editando: ' + spriteId;

  seState.image = spriteCache[spriteId];
  seState.cols = sp.sheetCols || 4;
  seState.rows = sp.sheetRows || 4;
  seState.fw = sp.frameW || 32;
  seState.fh = sp.frameH || 32;
  const keys = Object.keys(sp.animations || {});
  seState.currentAnim = keys.length ? keys[0] : 'idle_down';
  seState.animations = JSON.parse(JSON.stringify(sp.animations || {}));
  seState._spriteId = spriteId;

  drawSEGrid();
  renderSEAnimList();

  // Rola o editor no modal
  setTimeout(() => {
    const el = document.getElementById('se-editor');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 100);
  ensureSEListeners();
}

function drawSEGrid() {
  const c = uiExt.seCanvas;
  if (!c) return;
  const img = seState.image;
  if (!img) return;
  const cols = Math.max(1, seState.cols);
  const rows = Math.max(1, seState.rows);
  const fw = seState.fw || 32;
  const fh = seState.fh || 32;
  const maxW = 420, maxH = 300;
  const scale = Math.min(1, maxW / (cols * fw), maxH / (rows * fh));

  c.width = Math.round(cols * fw * scale);
  c.height = Math.round(rows * fh * scale);
  const cx = c.getContext('2d');
  cx.fillStyle = '#1a1a1a';
  cx.fillRect(0, 0, c.width, c.height);
  cx.drawImage(img, 0, 0, c.width, c.height);

  cx.strokeStyle = 'rgba(255,255,255,0.25)';
  cx.lineWidth = 1;
  for (let r = 0; r <= rows; r++) {
    cx.beginPath(); cx.moveTo(0, r * fh * scale); cx.lineTo(c.width, r * fh * scale); cx.stroke();
  }
  for (let co = 0; co <= cols; co++) {
    cx.beginPath(); cx.moveTo(co * fw * scale, 0); cx.lineTo(co * fw * scale, c.height); cx.stroke();
  }

  const anim = seState.animations[seState.currentAnim];
  if (anim && anim.frames) {
    anim.frames.forEach(fi => {
      const r = Math.floor(fi / cols);
      const co = fi % cols;
      cx.fillStyle = 'rgba(107,138,245,0.35)';
      cx.fillRect(co * fw * scale, r * fh * scale, fw * scale, fh * scale);
      cx.strokeStyle = '#6b8af5';
      cx.lineWidth = 2;
      cx.strokeRect(co * fw * scale, r * fh * scale, fw * scale, fh * scale);
    });
  }

  const total = cols * rows;
  for (let i = 0; i < total; i++) {
    const r = Math.floor(i / cols);
    const co = i % cols;
    cx.fillStyle = 'rgba(0,0,0,0.65)';
    cx.fillRect(co * fw * scale, r * fh * scale, 16, 13);
    cx.fillStyle = '#fff';
    cx.font = 'bold 9px sans-serif';
    cx.textAlign = 'center';
    cx.fillText(i, co * fw * scale + 8, r * fh * scale + 10);
  }
}

function handleSEClick(e) {
  const c = uiExt.seCanvas;
  if (!c) return;
  const rect = c.getBoundingClientRect();
  const cols = Math.max(1, seState.cols);
  const rows = Math.max(1, seState.rows);
  const fw = seState.fw || 32;
  const fh = seState.fh || 32;
  const maxW = 420, maxH = 300;
  const scale = Math.min(1, maxW / (cols * fw), maxH / (rows * fh));
  const x = (e.clientX - rect.left) * (c.width / rect.width);
  const y = (e.clientY - rect.top) * (c.height / rect.height);
  const col = Math.floor(x / (fw * scale));
  const row = Math.floor(y / (fh * scale));
  const idx = row * cols + col;
  if (idx < 0 || idx >= cols * rows) return;
  if (!seState.animations[seState.currentAnim]) return;
  const anim = seState.animations[seState.currentAnim];
  if (!anim.frames) anim.frames = [];
  const pos = anim.frames.indexOf(idx);
  if (pos >= 0) anim.frames.splice(pos, 1);
  else anim.frames.push(idx);
  anim.frames.sort((a, b) => a - b);
  drawSEGrid();
  renderSEAnimList();
}

let seListenersInited = false;
function ensureSEListeners() {
  if (seListenersInited) return;
  const c = uiExt.seCanvas;
  if (!c) return;
  c.addEventListener('click', handleSEClick);
  seListenersInited = true;
}

function renderSEAnimList() {
  const list = uiExt.seAnimList;
  list.innerHTML = '';
  const animKeys = Object.keys(seState.animations);
  if (!animKeys.length) {
    list.innerHTML = '<p style="opacity:0.5;padding:8px">Nenhuma animação.</p>';
    return;
  }
  animKeys.forEach(key => {
    const anim = seState.animations[key];
    const div = document.createElement('div');
    div.className = 'se-anim-row' + (key === seState.currentAnim ? ' active' : '');
    div.innerHTML = `
      <strong class="se-anim-name" style="cursor:pointer;color:var(--accent)">${key}</strong>
      <span style="font-size:11px;opacity:0.6">[${(anim.frames || []).join(',')}] (${(anim.frames || []).length}fr)</span>
      <label style="font-size:10px;white-space:nowrap">${anim.frameTime || 150}ms</label>
      <input type="range" class="se-time-slider" min="50" max="1000" value="${anim.frameTime || 150}">
      <button class="glass-btn small se-del-anim">X</button>
    `;
    div.querySelector('.se-anim-name').addEventListener('click', () => {
      seState.currentAnim = key;
      drawSEGrid();
      renderSEAnimList();
    });
    div.querySelector('.se-time-slider').addEventListener('input', (ev) => {
      seState.animations[key].frameTime = parseInt(ev.target.value);
      renderSEAnimList();
    });
    div.querySelector('.se-del-anim').addEventListener('click', (ev) => {
      ev.stopPropagation();
      delete seState.animations[key];
      if (seState.currentAnim === key) {
        const keys = Object.keys(seState.animations);
        seState.currentAnim = keys.length ? keys[0] : '';
      }
      if (seState.currentAnim) { drawSEGrid(); renderSEAnimList(); }
      else { drawSEGrid(); list.innerHTML = '<p style="opacity:0.5;padding:8px">Nenhuma animação.</p>'; }
    });
    list.appendChild(div);
  });
}

function bindSafe(id, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', fn);
}

bindSafe('se-add-anim', () => {
  const name = prompt('Nome da animação (ex: attack):');
  if (!name || seState.animations[name]) return;
  seState.animations[name] = { frames: [], frameTime: 150 };
  seState.currentAnim = name;
  drawSEGrid();
  renderSEAnimList();
});

bindSafe('se-save', () => {
  const sid = seState._spriteId;
  if (!sid || !gameState.sprites[sid]) return;
  gameState.sprites[sid].sheetCols = seState.cols;
  gameState.sprites[sid].sheetRows = seState.rows;
  gameState.sprites[sid].frameW = seState.fw;
  gameState.sprites[sid].frameH = seState.fh;
  gameState.sprites[sid].animations = JSON.parse(JSON.stringify(seState.animations));
  showNotification("Animações salvas!");
  const ed = document.getElementById('se-editor');
  if (ed) ed.classList.add('hidden');
  renderSpriteList();
});

bindSafe('se-cancel', () => {
  const ed = document.getElementById('se-editor');
  if (ed) ed.classList.add('hidden');
});

// Garante listeners do canvas ao re-renderizar lista de sprites
{
  const origRenderList = renderSpriteList;
  renderSpriteList = function() {
    origRenderList();
    ensureSEListeners();
  };
}

// --- 16. DIALOGUE EDITOR ---
function openDialogueEditor(npc) {
  if (!uiExt.dialogEditorModal) {
    showNotification("Editor de diálogo não encontrado no HTML");
    return;
  }
  uiExt.dialogEditorModal.classList.remove('hidden');
  renderDialogueEditor(npc);
}

bindSafe('close-dialog-editor', () => {
  if (uiExt.dialogEditorModal) uiExt.dialogEditorModal.classList.add('hidden');
});

function renderDialogueEditor(npc) {
  const container = uiExt.dialogEditorContent;
  if (!npc.dialogTree) {
    npc.dialogTree = { startId: 'node_1', nodes: {} };
  }
  const tree = npc.dialogTree;
  if (!tree.nodes || !Object.keys(tree.nodes).length) {
    tree.nodes = {
      node_1: { text: 'Olá!', responses: [] }
    };
    tree.startId = 'node_1';
  }

  let html = `
    <div style="margin-bottom:12px">
      <label style="font-size:12px;opacity:0.7">Nó inicial:</label>
      <select id="de-start" class="glass-input" style="width:auto;display:inline-block">
        ${Object.keys(tree.nodes).map(id =>
          `<option value="${id}" ${tree.startId === id ? 'selected' : ''}>${id}</option>`
        ).join('')}
      </select>
      <button id="de-add-node" class="glass-btn" style="margin-left:8px">+ Novo Nó</button>
    </div>
    <div class="de-node-list">
  `;

  Object.keys(tree.nodes).forEach(id => {
    const node = tree.nodes[id];
    html += `
      <div class="de-node">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b style="color:var(--accent)">${id}</b>
          <button class="glass-btn small de-del-node" data-id="${id}">X</button>
        </div>
        <textarea class="glass-input de-node-text" data-id="${id}" rows="2">${node.text || ''}</textarea>
        <div class="de-responses">
          ${(node.responses || []).map((r, ri) => `
            <div class="de-response">
              <input class="glass-input de-resp-text" data-id="${id}" data-ri="${ri}" value="${r.text}" placeholder="Resposta...">
              <select class="glass-input de-resp-next" data-id="${id}" data-ri="${ri}">
                <option value="">(fechar)</option>
                ${Object.keys(tree.nodes).map(nid =>
                  `<option value="${nid}" ${r.nextId === nid ? 'selected' : ''}>${nid}</option>`
                ).join('')}
              </select>
              <button class="glass-btn small de-del-resp" data-id="${id}" data-ri="${ri}">X</button>
            </div>
          `).join('')}
        </div>
        <button class="glass-btn small de-add-resp" data-id="${id}">+ Resposta</button>
      </div>
    `;
  });

  html += '</div>';
  container.innerHTML = html;

  // Event listeners
  document.getElementById('de-start').addEventListener('change', e => {
    tree.startId = e.target.value;
  });

  document.getElementById('de-add-node').addEventListener('click', () => {
    const keys = Object.keys(tree.nodes);
    const nid = 'node_' + (keys.length + 1);
    tree.nodes[nid] = { text: 'Novo nó', responses: [] };
    renderDialogueEditor(npc);
  });

  container.querySelectorAll('.de-node-text').forEach(ta => {
    ta.addEventListener('input', e => {
      const id = e.target.dataset.id;
      if (tree.nodes[id]) tree.nodes[id].text = e.target.value;
    });
  });

  container.querySelectorAll('.de-del-node').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      delete tree.nodes[id];
      if (tree.startId === id) {
        const keys = Object.keys(tree.nodes);
        tree.startId = keys.length ? keys[0] : null;
      }
      // Remove referências a este nó
      Object.values(tree.nodes).forEach(n => {
        if (n.responses) n.responses = n.responses.filter(r => r.nextId !== id);
      });
      renderDialogueEditor(npc);
    });
  });

  container.querySelectorAll('.de-add-resp').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      if (!tree.nodes[id]) return;
      if (!tree.nodes[id].responses) tree.nodes[id].responses = [];
      tree.nodes[id].responses.push({ text: 'Nova resposta', nextId: '' });
      renderDialogueEditor(npc);
    });
  });

  container.querySelectorAll('.de-resp-text').forEach(inp => {
    inp.addEventListener('input', e => {
      const { id, ri } = e.target.dataset;
      if (tree.nodes[id] && tree.nodes[id].responses[ri]) {
        tree.nodes[id].responses[ri].text = e.target.value;
      }
    });
  });

  container.querySelectorAll('.de-resp-next').forEach(sel => {
    sel.addEventListener('change', e => {
      const { id, ri } = e.target.dataset;
      if (tree.nodes[id] && tree.nodes[id].responses[ri]) {
        tree.nodes[id].responses[ri].nextId = e.target.value;
      }
    });
  });

  container.querySelectorAll('.de-del-resp').forEach(btn => {
    btn.addEventListener('click', () => {
      const { id, ri } = btn.dataset;
      if (tree.nodes[id] && tree.nodes[id].responses) {
        tree.nodes[id].responses.splice(parseInt(ri), 1);
        renderDialogueEditor(npc);
      }
    });
  });
}

// --- 17. BINDINGS & INIT ---
bindSafe('btn-save-project', saveProject);

loadProject();
