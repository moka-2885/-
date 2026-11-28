'use strict';
/*
 * デバッグ: URLに ?date=2026-12-01 を付けると、その日付を「今日」として動作します。
 * 例) index.html?date=2026-12-07  → 月・週の切り替わりを確認できます。
 */
const KEY = 'gaishoku-ticket-app-v1';
const MONTHLY_TICKETS = 3;
const WEEKLY_GOAL_MIN = 600;
const KONBINI_WEEKLY_LIMIT = 1;   // 週に行ってよい回数

const pad = n => String(n).padStart(2, '0');
const fmtDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

// ---- 日付(デバッグ用に差し替え可能) ----
const dbg = new URLSearchParams(location.search).get('date');
const dbgBase = dbg && /^\d{4}-\d{2}-\d{2}$/.test(dbg) ? new Date(dbg + 'T00:00:00') : null;
const loadedAt = Date.now();
function now() {
  if (!dbgBase) return new Date();
  return new Date(dbgBase.getTime() + (Date.now() - loadedAt));
}
function mondayOf(d) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return fmtDate(m);
}

// ---- 状態 ----
function defaultState() {
  return { tickets: 0, month: '', weekStart: '', weeklyMinutes: 0, weeklyBonusGranted: false, todos: [], timer: null, history: {}, konbini: [] };
}
function load() {
  try { return Object.assign(defaultState(), JSON.parse(localStorage.getItem(KEY)) || {}); }
  catch { return defaultState(); }
}
let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

// 月初付与・月末失効・週リセット
function rollover() {
  const d = now();
  const mk = monthKey(d);
  if (state.month !== mk) {        // 月が変わった: 残りは失効し3枚にリセット
    state.month = mk;
    state.tickets = MONTHLY_TICKETS;
  }
  const ws = mondayOf(d);
  if (state.weekStart !== ws) {    // 週が変わった: ゲージと付与フラグをリセット
    state.weekStart = ws;
    state.weeklyMinutes = 0;
    state.weeklyBonusGranted = false;
  }
  // 毎日繰り返すタスクは、日付が変わったら未完了に戻す
  const today = fmtDate(d);
  state.todos.forEach(t => {
    if (t.repeat && t.done && t.doneDate !== today) { t.done = false; t.doneDate = ''; }
  });
  save();
}

// ---- DOM ----
const $ = id => document.getElementById(id);
const modal = $('modal');

function render() {
  const hours = state.weeklyMinutes / 60;
  const pct = Math.min(100, state.weeklyMinutes / WEEKLY_GOAL_MIN * 100) + '%';
  $('sumTickets').textContent = state.tickets;
  $('sumHours').textContent = hours.toFixed(1);
  $('sumGauge').style.width = pct;
  $('timerGauge').style.width = pct;
  $('timerHours').textContent = hours.toFixed(1);
  $('ticketCount').textContent = state.tickets;
  $('ticketIcons').innerHTML = '🎫'.repeat(0) + Array.from({ length: state.tickets }, () => '<div class="ticket">外食券</div>').join('');
  $('useBtn').disabled = state.tickets <= 0;
  renderTodos();
  renderChart();
  renderKonbini();
  if (window.Nature) Nature.update({ progress: state.weeklyMinutes / WEEKLY_GOAL_MIN, tickets: state.tickets });
}

function sortedTodos() {
  const list = state.todos.slice();
  const byDue = $('todoSort').value === 'due';
  return list.sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;          // 未完了を上に
    if (byDue) {
      const da = a.due || '9999-99-99', db = b.due || '9999-99-99';
      if (da !== db) return da < db ? -1 : 1;                // 期限が近い順(なしは最後)
    }
    return Number(a.id) - Number(b.id);                      // 作成順
  });
}

function renderTodos() {
  const ul = $('todoList');
  ul.innerHTML = '';
  if (!state.todos.length) ul.innerHTML = '<li class="empty">やることを追加しよう</li>';
  const today = fmtDate(now());
  sortedTodos().forEach(t => {
    const li = document.createElement('li');
    if (t.done) li.className = 'done';
    li.innerHTML = '<input type="checkbox"><span class="txt"></span><span class="due"></span><span class="min"></span><button title="削除">🗑</button>';
    li.querySelector('.txt').textContent = (t.repeat ? '🔁 ' : '') + t.text;
    const dueEl = li.querySelector('.due');
    if (t.due) {
      dueEl.textContent = '期限 ' + t.due.slice(5).replace('-', '/');
      if (!t.done && t.due < today) dueEl.classList.add('overdue');
    }
    li.querySelector('.min').textContent = t.minutes ? `⏱ ${t.minutes}分` : '';
    const cb = li.querySelector('input');
    cb.checked = t.done;
    cb.onchange = () => { t.done = cb.checked; t.doneDate = cb.checked ? fmtDate(now()) : ''; save(); renderTodos(); };
    li.querySelector('button').onclick = () => { state.todos = state.todos.filter(x => x !== t); save(); renderTodos(); };
    ul.appendChild(li);
  });
  const sel = $('todoSelect');
  const cur = sel.value;
  sel.innerHTML = '<option value="">(選択なし)</option>';
  state.todos.filter(t => !t.done).forEach(t => {
    const o = document.createElement('option');
    o.value = t.id; o.textContent = t.text;
    sel.appendChild(o);
  });
  sel.value = cur;
  if (sel.value !== cur) sel.value = '';
  sel.disabled = !!state.timer;
  if (window.Nature) Nature.setTodos(sortedTodos().map(t => ({ text: t.text, done: t.done, overdue: !t.done && !!t.due && t.due < today })));
}

// ---- モーダル / タブ ----
let closeTimer = null;
function openPopup() {
  clearTimeout(closeTimer);
  modal.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => modal.classList.add('open')));
}
function closePopup() {
  modal.classList.remove('open');
  closeTimer = setTimeout(() => { modal.hidden = true; }, 300);
}
$('openModal').onclick = openPopup;
$('closeModal').onclick = closePopup;
modal.addEventListener('click', e => { if (e.target === modal) closePopup(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closePopup(); });
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.tab').forEach(s => s.hidden = s.id !== 'tab-' + b.dataset.tab);
});

// ---- TODO ----
$('todoForm').onsubmit = e => {
  e.preventDefault();
  const text = $('todoInput').value.trim();
  if (!text) return;
  state.todos.push({
    id: String(Date.now()), text, done: false, minutes: 0,
    due: $('todoDue').value, repeat: $('todoRepeat').checked, doneDate: ''
  });
  $('todoInput').value = '';
  $('todoDue').value = '';
  $('todoRepeat').checked = false;
  save(); renderTodos();
};
$('todoSort').onchange = renderTodos;

// ---- 記録(グラフ) ----
let chartMode = 'day';
const BAR_MAX_PX = 170;   // 棒の最大の高さ(グラフ全体200px - 数値ラベル分)
document.querySelectorAll('.seg button').forEach(b => b.onclick = () => {
  chartMode = b.dataset.mode;
  document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('active', x === b));
  renderChart();
});

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}

function renderChart() {
  const today = fmtDate(now());
  let items = [];
  if (chartMode === 'day') {
    for (let i = 13; i >= 0; i--) {
      const ds = addDays(today, -i);
      items.push({ label: ds.slice(8) , sub: ds.slice(5, 7) + '/', min: state.history[ds] || 0, hi: ds === today });
    }
  } else {
    const thisMon = mondayOf(now());
    for (let i = 7; i >= 0; i--) {
      const ws = addDays(thisMon, -7 * i);
      let sum = 0;
      for (let k = 0; k < 7; k++) sum += state.history[addDays(ws, k)] || 0;
      items.push({ label: ws.slice(5).replace('-', '/'), sub: '', min: sum, hi: i === 0 });
    }
  }
  const goal = chartMode === 'week' ? WEEKLY_GOAL_MIN : 0;
  const max = Math.max(1, goal, ...items.map(x => x.min));
  $('chart').innerHTML = items.map(x => {
    const h = Math.round(x.min / max * BAR_MAX_PX) + 'px';
    const val = x.min ? (x.min / 60).toFixed(1) : '';
    return `<div class="bar-col${x.hi ? ' hi' : ''}"><span class="bar-val">${val}</span>` +
           `<div class="bar" style="height:${h}"></div><span class="bar-label">${x.label}</span></div>`;
  }).join('');
  const goalLine = $('goalLine');
  goalLine.hidden = !goal;
  if (goal) goalLine.style.bottom = (26 + Math.round(goal / max * BAR_MAX_PX)) + 'px';
  const total = items.reduce((s, x) => s + x.min, 0);
  const unit = chartMode === 'day' ? '直近14日' : '直近8週';
  $('chartTotal').textContent = `${unit}の合計 ${(total / 60).toFixed(1)} 時間` +
    (chartMode === 'week' ? '(赤線=10時間の目標)' : '');
}

// ---- タイマー ----
let tick = null;
const fmtTime = s => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.32);
    });
  } catch { /* 音が出せない環境では無視 */ }
}

function updateTimerUI() {
  const t = state.timer;
  const running = !!t;
  $('startBtn').hidden = running;
  $('stopBtn').hidden = !running;
  $('durationRow').style.display = running ? 'none' : '';
  $('timeDisplay').classList.toggle('running', running);
  if (!running) {
    const m = document.querySelector('input[name=dur]:checked').value;
    $('timeDisplay').textContent = fmtTime(m * 60);
    $('timerMini').textContent = '';
    document.title = '外食チケット学習管理';
    return;
  }
  const left = Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000));
  $('timeDisplay').textContent = fmtTime(left);
  $('timerMini').textContent = `集中中… 残り ${fmtTime(left)}`;
  document.title = `${fmtTime(left)} 集中中`;
}

function loop() {
  if (!state.timer) return;
  if (Date.now() >= state.timer.endAt) { finishTimer(); return; }
  updateTimerUI();
}

function startTimer() {
  const minutes = Number(document.querySelector('input[name=dur]:checked').value);
  state.timer = { endAt: Date.now() + minutes * 60000, minutes, todoId: $('todoSelect').value || null };
  save();
  $('timerMsg').textContent = '集中しよう!最後まで走り切ると加算されます。';
  tick = setInterval(loop, 500);
  updateTimerUI(); renderTodos();
}

function finishTimer() {
  clearInterval(tick);
  const t = state.timer;
  state.timer = null;
  rollover();
  state.weeklyMinutes += t.minutes;
  const day = fmtDate(now());
  state.history[day] = (state.history[day] || 0) + t.minutes;
  const todo = state.todos.find(x => x.id === t.todoId);
  if (todo) todo.minutes += t.minutes;
  let msg = `${t.minutes}分 完走!お疲れさま。`;
  if (state.weeklyMinutes >= WEEKLY_GOAL_MIN && !state.weeklyBonusGranted) {
    state.weeklyBonusGranted = true;
    state.tickets += 1;
    msg += ' 🎉 週10時間達成!チケット+1枚';
  }
  save(); beep();
  if (window.Nature) Nature.celebrate();
  $('timerMsg').textContent = msg;
  updateTimerUI(); render();
}

function stopTimer() {
  if (!confirm('中断すると今回の時間は加算されません。やめますか?')) return;
  clearInterval(tick);
  state.timer = null; save();
  $('timerMsg').textContent = '中断しました(加算なし)。';
  updateTimerUI(); renderTodos();
}

$('startBtn').onclick = startTimer;
$('stopBtn').onclick = stopTimer;
document.querySelectorAll('input[name=dur]').forEach(r => r.onchange = updateTimerUI);

// ---- チケット使用 ----
$('useBtn').onclick = () => {
  if (state.tickets <= 0) return;
  if (!confirm('本当に外食に使いますか?\n(チケットを1枚消費します)')) return;
  state.tickets -= 1;
  save(); render();
};

// ---- コンビニ管理 ----
// 記録は {id, at:'YYYY-MM-DD HH:MM', penalty:bool}。今週(月〜日)の分だけを集計する。
// 週の上限を超えた記録1件ごとに、外食チケットが1枚失われる。
function renderKonbini() {
  const ws = mondayOf(now());
  const we = addDays(ws, 6);
  const week = state.konbini.filter(v => v.at.slice(0, 10) >= ws && v.at.slice(0, 10) <= we)
                            .sort((a, b) => b.at.localeCompare(a.at));
  const count = week.length;
  const penalties = week.filter(v => v.penalty).length;
  $('kbCount').textContent = `${count} / ${KONBINI_WEEKLY_LIMIT}`;
  $('kbPenalty').textContent = penalties + '枚';
  $('kbPenalty').dataset.state = penalties > 0 ? 'over' : 'ok';
  let st = 'ok', text = `今週はあと ${KONBINI_WEEKLY_LIMIT - count} 回、行けます。`;
  if (count === KONBINI_WEEKLY_LIMIT) { st = 'limit'; text = '今週の上限に達しました。次に行くと外食チケットが1枚なくなります。'; }
  else if (count > KONBINI_WEEKLY_LIMIT) { st = 'over'; text = `ペナルティ発生! 外食チケットが ${penalties} 枚なくなりました。`; }
  $('kbStatus').dataset.state = st;
  $('kbStatus').textContent = text;
  const ul = $('kbList');
  ul.innerHTML = '';
  week.forEach((v, i) => {
    const order = week.length - i;
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = `${order}回目: ${v.at}` + (v.penalty ? '(チケット-1)' : '');
    const del = document.createElement('button');
    del.textContent = '取り消す';
    del.onclick = () => {
      state.konbini = state.konbini.filter(x => x.id !== v.id);
      if (v.penalty && v.month === state.month) state.tickets += 1;   // 押し間違いならチケットを戻す
      save(); render();
    };
    li.append(span, del);
    ul.appendChild(li);
  });
}
$('kbBtn').onclick = () => {
  const d = now();
  const ws = mondayOf(d), we = addDays(ws, 6);
  const thisWeek = state.konbini.filter(v => v.at.slice(0, 10) >= ws && v.at.slice(0, 10) <= we).length;
  const penalty = thisWeek >= KONBINI_WEEKLY_LIMIT;
  if (penalty) state.tickets = Math.max(0, state.tickets - 1);
  state.konbini.push({ id: String(Date.now()), at: `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`, penalty, month: state.month });
  save(); render();
};

// ---- 起動 ----
// 背景テーマの切り替え(5種)
const THEME_LIST = [
  ['meadow', '🌿 のどかな草原'], ['river', '🏞 川と山の渓谷'], ['lake', '💎 翡翠の湖'],
  ['street', '🏙 並木のオフィス街'], ['future', '🌴 空中都市']
];
(function setupThemes() {
  const list = $('themeList'), btn = $('themeBtn');
  if (!window.Nature || !Nature.setTheme) { $('themeBtn').parentElement.hidden = true; return; }
  const mark = () => list.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.id === Nature.getTheme()));
  THEME_LIST.forEach(([id, label]) => {
    const b = document.createElement('button');
    b.textContent = label; b.dataset.id = id;
    b.onclick = () => { Nature.setTheme(id); mark(); list.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    list.appendChild(b);
  });
  btn.onclick = e => { e.stopPropagation(); list.hidden = !list.hidden; btn.setAttribute('aria-expanded', String(!list.hidden)); mark(); };
  document.addEventListener('click', e => { if (!list.hidden && !list.contains(e.target)) { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
})();

// 3D の TODO 立て看板をクリックしたら、TODO のポップアップを開く
if (window.Nature) Nature.onTodoClick = () => {
  document.querySelector('.tabs button[data-tab="todo"]').click();
  openPopup();
};
// デバッグ: ?popup=timer|todo|ticket|stats で起動時にポップアップを開く
const popupTab = new URLSearchParams(location.search).get('popup');
if (popupTab) {
  const b = document.querySelector(`.tabs button[data-tab="${popupTab}"]`);
  if (b) { b.click(); openPopup(); }
}
rollover();
render();
if (state.timer) {          // リロード後も継続 / 離脱中に終了していれば完走扱い
  if (Date.now() >= state.timer.endAt) finishTimer();
  else tick = setInterval(loop, 500);
}
updateTimerUI();
// 日付またぎ(開きっぱなし)対策
setInterval(() => { const m = state.month, w = state.weekStart; rollover(); if (m !== state.month || w !== state.weekStart) render(); }, 60000);
