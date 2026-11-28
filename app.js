(() => {
  'use strict';

  const QS = window.QS;          // [вопрос, правильный, неверный×4]
  const N = QS.length;
  const MASTER = 3;              // верных ответов подряд, чтобы вопрос считался выученным
  const BLOCK = 50;
  const DAY = 864e5;
  const INTERVALS = [1, 3, 7, 16, 35]; // через сколько дней повторять выученный вопрос
  const WRITE_MAX = 25;          // в режим «Написать ответ» берём вопросы с короткими ответами
  const KEY = 'tarih500.v1';
  const app = document.getElementById('app');

  /* ---------- состояние ---------- */
  const DEF = {
    box: {}, wrong: {}, right: {}, seen: {}, lvl: {}, due: {}, t: {},
    days: {}, exams: [], range: 'all', order: 'rand', goal: 30, sound: true, vibro: true,
    examN: 25, examMin: 0, theme: 'auto', group: 'num', bolt: { best: 0, runs: [] },
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const S = Object.assign(clone(DEF), load());
  for (const k of Object.keys(DEF)) if (S[k] == null) S[k] = clone(DEF[k]);
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
  function save() { localStorage.setItem(KEY, JSON.stringify(S)); updateTop(); }

  const box = i => S.box[i] || 0;
  const isMastered = i => box(i) >= MASTER;
  const isError = i => (S.wrong[i] || 0) > 0 && !isMastered(i);
  const isDue = i => isMastered(i) && S.due[i] && S.due[i] <= Date.now();
  // старый прогресс без дат повторения
  for (let i = 0; i < N; i++) if (isMastered(i) && !S.due[i]) { S.due[i] = Date.now() + DAY; S.lvl[i] = 0; }

  const dkey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => S.days[dkey()] || 0;
  function streak() {
    let n = 0; const d = new Date();
    if ((S.days[dkey(d)] || 0) < S.goal) d.setDate(d.getDate() - 1);
    while ((S.days[dkey(d)] || 0) >= S.goal) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  function record(i, ok, silent = false) {
    const now = Date.now();
    S.seen[i] = 1; S.t[i] = now;
    const before = today();
    S.days[dkey()] = before + 1;
    if (ok) {
      S.right[i] = (S.right[i] || 0) + 1;
      if (!isMastered(i)) {
        S.box[i] = box(i) + 1;
        if (isMastered(i)) { S.lvl[i] = 0; S.due[i] = now + INTERVALS[0] * DAY; }
      } else if (isDue(i)) {
        S.lvl[i] = Math.min((S.lvl[i] || 0) + 1, INTERVALS.length - 1);
        S.due[i] = now + INTERVALS[S.lvl[i]] * DAY;
      }
    } else {
      S.wrong[i] = (S.wrong[i] || 0) + 1;
      S.box[i] = isMastered(i) ? 1 : 0;
      delete S.lvl[i]; delete S.due[i];
    }
    save();
    if (!silent) feedback(ok);
    if (before < S.goal && before + 1 >= S.goal) later(() => toast(`Цель на сегодня выполнена · серия ${streak()} ${plural(streak(), 'день', 'дня', 'дней')}`), 300);
  }

  /* ---------- звук и вибрация ---------- */
  let ac;
  function beep(freqs, type = 'sine', dur = .09, vol = .08) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      let t = ac.currentTime;
      for (const f of freqs) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02);
        t += dur * .8;
      }
    } catch { /* без звука */ }
  }
  function feedback(ok) {
    if (S.sound) ok ? beep([660, 990]) : beep([196, 165], 'triangle', .16, .1);
    if (S.vibro && navigator.vibrate) navigator.vibrate(ok ? 12 : [30, 40, 30]);
  }

  /* ---------- утилиты ---------- */
  const ids = (from, to) => Array.from({ length: to - from }, (_, k) => from + k);
  const ALL = ids(0, N);
  const blocks = Array.from({ length: Math.ceil(N / BLOCK) }, (_, k) => [k * BLOCK, Math.min(N, (k + 1) * BLOCK)]);
  const TOPICS = window.TOPICS || [];   // [[id, название, период], ...]
  const QT = window.QT || [];           // тема каждого вопроса
  const topicName = id => (TOPICS.find(t => t[0] === id) || [, ''])[1];
  if (String(S.range)[0] === 't' && !TOPICS.length) S.range = 'all';
  function rangeIds(r = S.range) {
    r = String(r);
    if (r === 'all') return ALL;
    if (r[0] === 't') return ALL.filter(i => QT[i] === +r.slice(1));
    const [a, b] = blocks[r]; return ids(a, b);
  }
  const rangeLabel = (r = S.range) => {
    r = String(r);
    return r === 'all' ? 'все 500' : r[0] === 't' ? topicName(+r.slice(1)) : `${blocks[r][0] + 1}–${blocks[r][1]}`;
  };
  const ordered = list => S.order === 'rand' ? shuffle(list) : list.slice().sort((a, b) => a - b);

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c; };
  const nq = n => `${n} ${plural(n, 'вопрос', 'вопроса', 'вопросов')}`;
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    learn: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
    cards: '<rect x="3" y="6" width="14" height="15" rx="2.5"/><path d="M7 3h11.5A2.5 2.5 0 0 1 21 5.5V17"/>',
    write: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    test: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
    exam: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
    review: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4M8.5 14.5l2.2 2.2 4.8-4.7"/>',
    errors: '<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/>',
    hard: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.7 2-4.6.3 1.6 1.2 2.6 2.2 2.6C10.6 8.7 11 5.6 12 3z"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    list: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  };

  let onKey = null;
  let timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  let clock = null;

  function view(html, keys = null) {
    clearTimers();
    clearInterval(clock);
    app.innerHTML = html;
    onKey = keys;
    window.scrollTo({ top: 0 });
  }

  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (onKey) onKey(e);
  });
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    if (g) go(g.dataset.go);
  });

  function updateTop() {
    const m = ALL.filter(isMastered).length;
    document.getElementById('topProgress').innerHTML = `выучено <b>${m}</b> / ${N}`;
  }

  function toast(text) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = text; document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  const backBar = title => `<div class="bar"><button class="back" data-go="home" aria-label="Назад">←</button><h2 style="margin:0">${title}</h2></div>`;
  const progBar = (done, total, extra = '') => `
    <div class="bar">
      <button class="back" id="quit" aria-label="Назад">←</button>
      <div class="track"><div style="width:${total ? done / total * 100 : 0}%"></div></div>
      <div class="count">${extra}${done}/${total}</div>
    </div>`;
  function bindQuit(ask) {
    const q = app.querySelector('#quit');
    if (q) q.onclick = () => { if (!ask() || confirm('Выйти? Ответы уже сохранены в прогрессе.')) home(); };
  }

  /* ---------- маршруты ---------- */
  function go(where) {
    ({
      home,
      learn: () => learn(rangeIds()),
      errors: errorsView,
      fixErrors: () => learn(ALL.filter(isError), 'errors'),
      review: () => runTest(shuffle(ALL.filter(isDue)), { title: 'Повторение', review: true }),
      cards, write, bolt, test: testSetup, exam: examSetup, list, hard, stats, settings,
    }[where] || home)();
  }

  /* ---------- главная ---------- */
  function home() {
    const m = ALL.filter(isMastered).length;
    const p = ALL.filter(i => S.seen[i] && !isMastered(i)).length;
    const err = ALL.filter(isError).length;
    const due = ALL.filter(isDue).length;
    const hardN = ALL.filter(i => (S.wrong[i] || 0) >= 2).length;
    const C = 2 * Math.PI * 50;
    const rIds = rangeIds();
    const rLeft = rIds.filter(i => !isMastered(i)).length;
    const wN = rIds.filter(i => QS[i][1].length <= WRITE_MAX).length;
    const td = today(), st = streak();

    const chip = (r, label) => {
      const list = rangeIds(r), done = list.filter(isMastered).length;
      return `<button class="chip ${S.range === r ? 'on' : ''}" data-range="${r}">
        <div class="fill" style="width:${done / list.length * 100}%"></div><span>${label}</span></button>`;
    };
    const mode = (go, ico, cls, title, text, opt = '') =>
      `<button class="mode ${opt}" data-go="${go}" ${opt.includes('off') ? 'disabled' : ''}>
        <div class="ico ${cls}">${svg(ICON[ico])}</div>
        ${opt.includes('wide') ? `<div><b>${title}</b><br><span>${text}</span></div>` : `<b>${title}</b><span>${text}</span>`}
      </button>`;

    view(`
      <section class="card hero">
        <svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs>
          <circle class="bg" cx="60" cy="60" r="50"/>
          <circle class="mid" cx="60" cy="60" r="50" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (m + p) / N)}"/>
          <circle class="fg" cx="60" cy="60" r="50" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - m / N)}"/>
          <text x="60" y="69" text-anchor="middle">${Math.round(m / N * 100)}%</text>
        </svg>
        <div>
          <h1>${m === N ? 'Все 500 выучены!' : m === 0 ? 'Начнём учить' : `Осталось ${nq(N - m)}`}</h1>
          <div class="legend">
            <span><i style="background:var(--ok)"></i>выучено ${m}</span>
            <span><i style="background:var(--warn)"></i>в процессе ${p}</span>
            <span><i style="background:transparent"></i>не начато ${N - m - p}</span>
          </div>
          <div class="goal">
            <div class="goal-top">
              <span>Сегодня <b>${td}</b> / ${S.goal} ${td >= S.goal ? '✓' : ''}</span>
              <span class="streak ${st ? 'on' : ''}">${svg(ICON.hard)} ${st} ${plural(st, 'день', 'дня', 'дней')} подряд</span>
            </div>
            <div class="goal-track"><div style="width:${Math.min(100, td / S.goal * 100)}%"></div></div>
          </div>
        </div>
      </section>

      ${err ? `<button class="due errs" data-go="errors">
        <div class="ico c4">${svg(ICON.errors)}</div>
        <div><b>Работа над ошибками · ${nq(err)}</b><br><span>Вопросы, где ты ошиблась. Уходят отсюда, когда ответишь верно ${MASTER} раза подряд</span></div>
        <span class="go">→</span>
      </button>` : ''}

      ${due ? `<button class="due" data-go="review">
        <div class="ico c1">${svg(ICON.review)}</div>
        <div><b>Пора повторить ${nq(due)}</b><br><span>Выученные вопросы возвращаются через 1, 3, 7, 16 и 35 дней, чтобы не забылись к экзамену</span></div>
        <span class="go">→</span>
      </button>` : ''}

      <button class="scope" id="scope">
        <span class="scope-txt">
          <span class="scope-k">Учим</span>
          <b>${esc(String(S.range) === 'all' ? 'Все 500 вопросов' : String(S.range)[0] === 't' ? rangeLabel() : `Вопросы ${rangeLabel()}`)}</b>
          <span class="scope-sub">${rIds.length - rLeft} из ${rIds.length} выучено · ${S.order === 'rand' ? 'вперемешку' : 'по порядку'}</span>
        </span>
        <span class="scope-btn">Изменить</span>
      </button>

      <div class="section-title">Учить</div>
      <div class="modes">
        ${mode('learn', 'learn', 'c1', 'Заучивание', rLeft ? `Вопрос выучен после ${MASTER} верных ответов подряд. Осталось ${rLeft}` : 'Этот блок выучен', rLeft ? 'hl' : 'off')}
        ${mode('cards', 'cards', 'c2', 'Карточки', 'Вопрос — переверни — ответ. Быстро прогнать блок')}
        ${mode('write', 'write', 'c3', 'Написать ответ', `Без вариантов — вспоминаешь сама. ${wN} ${plural(wN, 'вопрос', 'вопроса', 'вопросов')} с короткими ответами`)}
        ${mode('review', 'review', 'c5', 'Повторение', due ? `${nq(due)} на сегодня` : 'На сегодня всё повторено', due ? '' : 'off')}
      </div>

      <div class="section-title">Проверить себя</div>
      <div class="modes">
        ${mode('bolt', 'bolt', 'c2', 'Молния', `60 секунд — сколько успеешь. ${S.bolt.best ? `Рекорд: ${S.bolt.best}` : 'Поставь первый рекорд'}`, 'hl2')}
        ${mode('test', 'test', 'c3', 'Тест', 'Случайные вопросы, ответ видно сразу')}
        ${mode('exam', 'exam', 'c4', 'Пробный экзамен', `${S.examN} из всех 500${S.examMin ? `, ${S.examMin} мин` : ''}, результат в конце`, 'wide')}
        ${mode('errors', 'errors', 'c5', 'Работа над ошибками', err ? `${nq(err)} с ошибками, ещё не исправлены` : 'Сюда попадают вопросы, где ошиблась. Пока пусто', 'wide')}
        ${mode('hard', 'hard', 'c4', 'Самые трудные', hardN ? `${nq(hardN)}, где ошибалась 2 раза и больше` : 'Появятся, когда будут повторные ошибки', 'wide' + (hardN ? '' : ' off'))}
      </div>

      <div class="section-title">Ещё</div>
      <div class="modes">
        ${mode('stats', 'stats', 'c6', 'Статистика', 'Блоки, точность, дни, экзамены', 'wide')}
        ${mode('list', 'list', 'c6', 'Все вопросы с ответами', 'Поиск, можно спрятать ответы и проверять себя', 'wide')}
      </div>
    `);

    app.querySelector('#scope').onclick = scopeSheet;
  }

  /* ---------- выбор вопросов (нижняя панель) ---------- */
  function scopeSheet() {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    let tab = String(S.range)[0] === 't' ? 'topic' : (S.group === 'topic' ? 'topic' : 'num');
    const close = () => { wrap.classList.remove('open'); document.body.style.overflow = ''; setTimeout(() => wrap.remove(), 250); home(); };
    const prog = list => { const d = list.filter(isMastered).length; return [d, list.length]; };
    function render() {
      const [ad, an] = prog(ALL);
      wrap.innerHTML = `
        <div class="sheet-bg"></div>
        <div class="sheet" role="dialog" aria-label="Какие вопросы учим">
          <div class="sheet-grip"></div>
          <div class="sheet-head"><b>Какие вопросы учим</b><button class="sheet-x" aria-label="Закрыть">✕</button></div>
          <button class="tile all ${String(S.range) === 'all' ? 'on' : ''}" data-r="all">
            <span class="t1">Все 500 вопросов</span><span class="t2">${ad}/${an}</span>
            <span class="tbar"><span style="width:${ad / an * 100}%"></span></span>
          </button>
          ${TOPICS.length ? `<div class="seg full">
            <button class="${tab === 'num' ? 'on' : ''}" data-tab="num">Блоки по 50</button>
            <button class="${tab === 'topic' ? 'on' : ''}" data-tab="topic">Темы</button>
          </div>` : ''}
          ${tab === 'num' ? `<div class="tiles">${blocks.map(([x, y], k) => {
            const [d, n] = prog(ids(x, y));
            return `<button class="tile ${String(S.range) === String(k) ? 'on' : ''}" data-r="${k}">
              <span class="t1">${x + 1}–${y}</span><span class="t2">${d}/${n}</span>
              <span class="tbar"><span style="width:${d / n * 100}%"></span></span>
            </button>`;
          }).join('')}</div>` : `<div class="tlist">${TOPICS.map(t => {
            const [d, n] = prog(rangeIds('t' + t[0]));
            return `<button class="tile row ${String(S.range) === 't' + t[0] ? 'on' : ''}" data-r="t${t[0]}">
              <span class="t1">${esc(t[1])}<small>${t[2]}</small></span><span class="t2">${d}/${n}</span>
              <span class="tbar"><span style="width:${d / n * 100}%"></span></span>
            </button>`;
          }).join('')}</div>`}
          <div class="sheet-sub">Порядок</div>
          <div class="seg full">
            <button class="${S.order === 'rand' ? 'on' : ''}" data-ord="rand">Вперемешку</button>
            <button class="${S.order === 'seq' ? 'on' : ''}" data-ord="seq">По порядку</button>
          </div>
          <button class="btn sheet-done">Готово</button>
        </div>`;
      wrap.querySelector('.sheet-bg').onclick = close;
      wrap.querySelector('.sheet-x').onclick = close;
      wrap.querySelector('.sheet-done').onclick = close;
      wrap.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; S.group = tab; save(); const sc = wrap.querySelector('.sheet').scrollTop; render(); wrap.querySelector('.sheet').scrollTop = sc; });
      wrap.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { S.range = b.dataset.r; save(); const sc = wrap.querySelector('.sheet').scrollTop; render(); wrap.querySelector('.sheet').scrollTop = sc; });
      wrap.querySelectorAll('[data-ord]').forEach(b => b.onclick = () => { S.order = b.dataset.ord; save(); const sc = wrap.querySelector('.sheet').scrollTop; render(); wrap.querySelector('.sheet').scrollTop = sc; });
    }
    render();
    requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
  }

  /* ---------- вопрос с вариантами ---------- */
  function questionHTML(i, order, extra = '') {
    return `
      <div class="qnum">Вопрос №${i + 1}${extra}</div>
      <p class="qtext">${esc(QS[i][0])}</p>
      <div class="opts">
        ${order.map((o, k) => `<button class="opt" data-o="${o}"><kbd>${k + 1}</kbd><span>${esc(QS[i][o])}</span></button>`).join('')}
      </div>`;
  }
  const dots = i => `<span class="dots">${Array.from({ length: MASTER }, (_, k) => `<i class="${k < box(i) ? 'f' : ''}"></i>`).join('')}</span>`;

  function markAnswer(picked) {
    app.querySelectorAll('.opt').forEach(b => {
      b.disabled = true;
      const o = +b.dataset.o;
      if (o === 1) b.classList.add('ok');
      else if (o === picked) b.classList.add('bad');
      else b.classList.add('dim');
    });
  }

  /* ---------- заучивание ---------- */
  function learn(pool, kind = 'learn') {
    const total = pool.length;
    const rnd = {}; pool.forEach(i => rnd[i] = Math.random());
    const tie = S.order === 'rand' ? (a, b) => rnd[a] - rnd[b] : (a, b) => a - b;
    // сначала начатые (у кого больше верных), потом новые
    const rest = pool.filter(i => !isMastered(i))
      .sort((a, b) => (S.seen[b] ? 1 : 0) - (S.seen[a] ? 1 : 0) || box(b) - box(a) || tie(a, b));
    const work = [];
    const refill = () => { while (work.length < 6 && rest.length) work.push(rest.shift()); };
    refill();
    let last = -1, answered = 0, correct = 0;

    function next() {
      if (!work.length) return done();
      const cand = work.length > 1 ? work.filter(i => i !== last) : work;
      const i = cand[Math.random() * cand.length | 0];
      last = i;
      const order = shuffle([1, 2, 3, 4, 5]);
      const left = pool.filter(j => !isMastered(j)).length;
      let locked = false;
      view(`
        ${progBar(total - left, total)}
        <section class="card">
          ${questionHTML(i, order, ' ' + dots(i))}
          <div class="feedback" id="fb"></div>
        </section>
        <p class="hint keys">Клавиши 1–5 — выбрать ответ, Enter — дальше</p>
      `, e => {
        const k = +e.key;
        if (k >= 1 && k <= 5 && !locked) pick(order[k - 1]);
        else if (e.key === 'Enter' && locked) next();
      });
      bindQuit(() => false);
      app.querySelectorAll('.opt').forEach(b => b.onclick = () => !locked && pick(+b.dataset.o));

      function pick(o) {
        locked = true; answered++;
        const ok = o === 1;
        if (ok) correct++;
        record(i, ok);
        markAnswer(o);
        app.querySelector('.qnum .dots').outerHTML = dots(i);
        const fb = app.querySelector('#fb');
        if (ok) {
          if (isMastered(i)) { work.splice(work.indexOf(i), 1); refill(); }
          fb.innerHTML = `${isMastered(i) ? '<div class="msg ok">Выучен ✓</div>' : ''}<button class="btn wide-btn">Дальше</button>`;
        } else {
          fb.innerHTML = `<button class="btn wide-btn">Дальше</button>`;
        }
        fb.querySelector('.btn').onclick = next;
      }
    }

    function done() {
      view(`
        <section class="card" style="text-align:center">
          <div class="big grad">✓</div>
          <h1 style="margin-top:12px">${kind === 'errors' ? 'Ошибки исправлены' : `«${rangeLabel()}» — всё выучено`}</h1>
          <p class="muted">${answered ? `За эту сессию: ${correct} из ${answered} ответов верные.` : ''}</p>
          <div class="row" style="justify-content:center;margin-top:16px">
            <button class="btn" data-go="exam">Пробный экзамен</button>
            <button class="btn ghost" data-go="home">На главную</button>
          </div>
        </section>`);
    }
    next();
  }

  /* ---------- карточки ---------- */
  function cards() {
    let onlyLeft = rangeIds().some(i => !isMastered(i));
    let deck, pos, missed, round, known;
    // круг 1 — вся колода; «не знаю» откладываются и идут следующим кругом
    const build = () => { deck = ordered(rangeIds().filter(i => !onlyLeft || !isMastered(i))); pos = 0; missed = []; round = 1; known = 0; };
    build();

    function show() {
      let flipped = false;
      if (pos >= deck.length) return missed.length ? nextRound() : finish();
      const i = deck[pos];
      view(`
        ${progBar(pos, deck.length, round > 1 ? `круг ${round} · ` : '')}
        <div class="flash" id="flash"></div>
        <div class="flash-actions">
          <button class="btn bad" id="no">Ещё не знаю</button>
          <button class="btn ok" id="yes">Знаю</button>
        </div>
        <label class="toggle"><input type="checkbox" id="only" ${onlyLeft ? 'checked' : ''}> только невыученные · «${rangeLabel()}»</label>
        <p class="hint keys">Пробел — перевернуть, → знаю, ← ещё не знаю</p>
      `, e => {
        if (e.key === ' ') { e.preventDefault(); flip(); }
        else if (e.key === 'ArrowRight') answer(true);
        else if (e.key === 'ArrowLeft') answer(false);
      });
      bindQuit(() => false);
      const fl = app.querySelector('#flash');
      const face = back => back
        ? `<div class="flash-face is-back"><div class="lbl">ответ</div><div class="qsm">${esc(QS[i][0])}</div><div class="txt">${esc(QS[i][1])}</div></div>`
        : `<div class="flash-face"><div class="lbl">№${i + 1} ${dots(i)}</div><div class="txt">${esc(QS[i][0])}</div><div class="tap">нажми, чтобы перевернуть</div></div>`;
      fl.innerHTML = face(false);
      fl.onclick = flip;
      let turning = false;
      function flip() {
        if (turning) return;
        turning = true; flipped = !flipped;
        fl.classList.add('turning');
        setTimeout(() => { fl.innerHTML = face(flipped); fl.offsetWidth; fl.classList.remove('turning'); turning = false; }, 160);
      }
      app.querySelector('#yes').onclick = () => answer(true);
      app.querySelector('#no').onclick = () => answer(false);
      app.querySelector('#only').onchange = e => { onlyLeft = e.target.checked; build(); show(); };

      function answer(knew) {
        record(i, knew);
        if (knew) known++; else missed.push(i);
        pos++; show();
      }
    }
    function nextRound() {
      const n = missed.length;
      view(`
        <section class="card" style="text-align:center">
          <div class="muted small">Круг ${round} пройден</div>
          <h1 style="margin-top:10px">Ещё ${n} ${plural(n, 'карточка', 'карточки', 'карточек')}</h1>
          <p class="muted">Это те, на которых ты нажала «Ещё не знаю». Пройдём их ещё раз — и так, пока не останется ни одной.</p>
          <div class="row" style="justify-content:center;margin-top:16px">
            <button class="btn" id="go">Продолжить</button>
            <button class="btn ghost" data-go="home">На главную</button>
          </div>
        </section>`, e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go_(); } });
      const go_ = () => { deck = shuffle(missed); missed = []; pos = 0; round++; show(); };
      app.querySelector('#go').onclick = go_;
    }
    function finish() {
      view(`
        <section class="card" style="text-align:center">
          <div class="big grad">✓</div>
          <h1 style="margin-top:12px">Все карточки знаешь</h1>
          <p class="muted" style="margin-bottom:0">${round > 1 ? `Понадобилось кругов: ${round}.` : 'С первого круга!'}</p>
          <p class="muted">Теперь закрепи в «Заучивании» или «Написать ответ» — там нужно вспомнить без подсказки.</p>
          <div class="row" style="justify-content:center;margin-top:16px">
            <button class="btn" data-go="learn">Заучивание</button>
            <button class="btn ghost" id="again">Ещё раз</button>
            <button class="btn ghost" data-go="home">На главную</button>
          </div>
        </section>`);
      app.querySelector('#again').onclick = () => { build(); show(); };
    }
    show();
  }

  /* ---------- написать ответ ---------- */
  const normA = s => ' ' + s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-яәіңғүұқөһ0-9]+/gi, ' ').replace(/(\d)([a-zа-я])/gi, '$1 $2') + ' ';
  const clean = s => {
    const words = normA(s).trim().split(/\s+/);
    const hasNum = words.some(w => /\d|^[ivxlc]+$/.test(w));
    return words.filter(w => !(hasNum && /^(г|гг|год\S*|в|вв|век\S*|ве\S?)$/.test(w))).join(' ');
  };
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, k) => k);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  function checkTyped(input, answer) {
    const a = clean(input), b = clean(answer);
    if (!a) return false;
    if (a === b) return true;
    if ((a.match(/\d+/g) || []).join() !== (b.match(/\d+/g) || []).join()) return false; // цифры — только точно
    const tol = b.length <= 4 ? 0 : b.length <= 8 ? 1 : b.length <= 15 ? 2 : 3;
    return lev(a, b) <= tol;
  }

  function write() {
    const pool = rangeIds().filter(i => QS[i][1].length <= WRITE_MAX);
    const list = [...ordered(pool.filter(i => !isMastered(i))), ...ordered(pool.filter(isMastered))];
    let pos = 0, ok = 0;

    function show() {
      if (pos >= list.length) return finish();
      const i = list[pos];
      let locked = false;
      view(`
        ${progBar(pos, list.length)}
        <section class="card">
          <div class="qnum">Вопрос №${i + 1} ${dots(i)}</div>
          <p class="qtext">${esc(QS[i][0])}</p>
          <form id="f" class="write" autocomplete="off">
            <input id="inp" class="search" placeholder="Напиши ответ…" autocapitalize="sentences" spellcheck="false" enterkeyhint="done">
            <div class="row" style="margin-top:12px">
              <button class="btn" type="submit">Проверить</button>
              <button class="btn ghost" type="button" id="idk">Не знаю</button>
            </div>
          </form>
          <div class="feedback" id="fb"></div>
        </section>
        <p class="hint">Опечатки в 1–2 буквы засчитываются. Если ответила по-другому, но верно — нажми «Засчитать».</p>
      `, e => { if (e.key === 'Enter' && locked) next(); });
      bindQuit(() => false);
      const inp = app.querySelector('#inp');
      setTimeout(() => inp.focus(), 50);
      app.querySelector('#f').onsubmit = e => {
        e.preventDefault();
        if (locked) return next();
        if (!inp.value.trim()) return inp.focus();
        judge(checkTyped(inp.value, QS[i][1]));
      };
      app.querySelector('#idk').onclick = () => !locked && judge(false, true);

      function judge(right, skipped = false) {
        locked = true;
        inp.readOnly = true;
        inp.classList.add(right ? 'is-ok' : 'is-bad');
        const snap = JSON.stringify([S.box[i], S.wrong[i], S.lvl[i], S.due[i], S.days[dkey()]]);
        record(i, right);
        if (right) ok++;
        app.querySelector('.qnum .dots').outerHTML = dots(i);
        app.querySelector('#f .row').remove();
        const fb = app.querySelector('#fb');
        fb.innerHTML = right
          ? `<div class="msg ok">Верно! <span class="muted" style="font-weight:600">${esc(QS[i][1])}</span></div><button class="btn">Дальше</button>`
          : `<div class="answer-box"><span class="muted small">Правильный ответ</span><b>${esc(QS[i][1])}</b></div>
             <div class="row" style="width:100%"><button class="btn" id="nx">Дальше</button>${skipped ? '' : '<button class="btn ghost" id="fix">Засчитать мой ответ</button>'}</div>`;
        fb.querySelector('.btn').onclick = next;
        const fix = fb.querySelector('#fix');
        if (fix) fix.onclick = () => {
          // откатываем ошибку и засчитываем как верный
          const [b, w, l, d, dd] = JSON.parse(snap);
          const put = (o, v) => v == null ? delete o[i] : (o[i] = v);
          put(S.box, b); put(S.wrong, w); put(S.lvl, l); put(S.due, d); S.days[dkey()] = dd || 0;
          record(i, true); ok++; next();
        };
      }
    }
    function next() { pos++; show(); }
    function nextRound() {
      const n = missed.length;
      view(`
        <section class="card" style="text-align:center">
          <div class="muted small">Круг ${round} пройден</div>
          <h1 style="margin-top:10px">Ещё ${n} ${plural(n, 'карточка', 'карточки', 'карточек')}</h1>
          <p class="muted">Это те, на которых ты нажала «Ещё не знаю». Пройдём их ещё раз — и так, пока не останется ни одной.</p>
          <div class="row" style="justify-content:center;margin-top:16px">
            <button class="btn" id="go">Продолжить</button>
            <button class="btn ghost" data-go="home">На главную</button>
          </div>
        </section>`, e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go_(); } });
      const go_ = () => { deck = shuffle(missed); missed = []; pos = 0; round++; show(); };
      app.querySelector('#go').onclick = go_;
    }
    function finish() {
      view(`
        <section class="card" style="text-align:center">
          <div class="big grad">✓</div>
          <h1 style="margin-top:12px">Готово</h1>
          <p class="muted">${ok} из ${list.length} верно</p>
          <div class="row" style="justify-content:center;margin-top:16px">
            <button class="btn" data-go="write">Ещё раз</button>
            <button class="btn ghost" data-go="home">На главную</button>
          </div>
        </section>`);
    }
    if (!list.length) return view(`${backBar('Написать ответ')}<p class="muted">В этом блоке нет вопросов с короткими ответами.</p>`);
    show();
  }

  /* ---------- тест и экзамен ---------- */
  function testSetup() {
    const r = rangeIds();
    const counts = [10, 25, 50, 100].filter(c => c < r.length).concat(r.length);
    view(`
      ${backBar('Тест')}
      <section class="card setup">
        <div>Вопросы: <b>«${rangeLabel()}»</b>. Ответ показывается сразу после выбора.</div>
        <div class="section-title" style="margin:6px 0 0">Сколько вопросов</div>
        <div class="chips">${counts.map(c => `<button class="chip" data-c="${c}"><span>${c === r.length ? `все ${c}` : c}</span></button>`).join('')}</div>
      </section>`);
    app.querySelectorAll('[data-c]').forEach(b => b.onclick = () => runTest(shuffle(r).slice(0, +b.dataset.c), { title: 'Тест' }));
  }

  function examSetup() {
    const sel = (key, vals, label) => `<div class="chips">${vals.map(v => `<button class="chip ${S[key] === v ? 'on' : ''}" data-k="${key}" data-v="${v}"><span>${label(v)}</span></button>`).join('')}</div>`;
    view(`
      ${backBar('Пробный экзамен')}
      <section class="card setup">
        <div>Случайные вопросы из всех 500. Правильные ответы — только в конце, как на настоящем экзамене.</div>
        <div class="section-title" style="margin:6px 0 0">Количество вопросов</div>
        ${sel('examN', [20, 25, 30, 40, 50, 100], v => v)}
        <div class="section-title" style="margin:6px 0 0">Ограничение по времени</div>
        ${sel('examMin', [0, 15, 20, 30, 45, 60], v => v ? `${v} мин` : 'без лимита')}
        <div><button class="btn" id="start" style="margin-top:8px">Начать экзамен</button></div>
      </section>`);
    app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { S[b.dataset.k] = +b.dataset.v; save(); examSetup(); });
    app.querySelector('#start').onclick = () => runTest(shuffle(ALL).slice(0, S.examN), { title: 'Пробный экзамен', exam: true, limit: S.examMin });
  }

  function runTest(list, opt) {
    const { exam = false, review = false, limit = 0, title = 'Тест' } = opt;
    if (!list.length) return home();
    let pos = 0;
    const answers = [];
    const t0 = Date.now();

    function show() {
      if (pos >= list.length) return result();
      const i = list[pos];
      const order = shuffle([1, 2, 3, 4, 5]);
      let locked = false;
      view(`
        ${progBar(pos, list.length, exam ? `<span id="clock" class="clock"></span> · ` : '')}
        <section class="card">
          ${questionHTML(i, order, exam ? '' : ' ' + dots(i))}
          <div class="feedback" id="fb"></div>
        </section>
        <p class="hint keys">Клавиши 1–5 — выбрать ответ${exam ? '' : ', Enter — дальше'}</p>
      `, e => {
        const k = +e.key;
        if (k >= 1 && k <= 5 && !locked) pick(order[k - 1]);
        else if (e.key === 'Enter' && locked && !exam) { pos++; show(); }
      });
      bindQuit(() => exam && answers.length > 0);
      app.querySelectorAll('.opt').forEach(b => b.onclick = () => !locked && pick(+b.dataset.o));
      if (exam) tick();

      function pick(o) {
        locked = true;
        const ok = o === 1;
        answers.push({ i, o, ok });
        if (exam) {
          record(i, ok, true); // без звука, чтобы не выдавать, верно ли
          app.querySelector(`.opt[data-o="${o}"]`).classList.add('pick');
          later(() => { pos++; show(); }, 260);
          return;
        }
        record(i, ok);
        markAnswer(o);
        const fb = app.querySelector('#fb');
        fb.innerHTML = `<button class="btn wide-btn">Дальше</button>`;
        fb.querySelector('.btn').onclick = () => { pos++; show(); };
      }
    }

    function tick() {
      clearInterval(clock);
      const upd = () => {
        const el = document.getElementById('clock');
        const spent = Date.now() - t0;
        if (limit) {
          const left = limit * 60e3 - spent;
          if (left <= 0) { clearInterval(clock); toast('Время вышло'); return result(); }
          if (el) { el.textContent = fmt(left); el.classList.toggle('low', left < 60e3); }
        } else if (el) el.textContent = fmt(spent);
      };
      upd(); clock = setInterval(upd, 1000);
    }
    const fmt = ms => { const s = Math.max(0, ms / 1000 | 0); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };

    function result() {
      clearInterval(clock);
      const total = list.length;
      const ok = answers.filter(a => a.ok).length;
      const skipped = list.slice(answers.length).map(i => ({ i, o: null, ok: false }));
      const wrong = answers.filter(a => !a.ok).concat(skipped);
      const pct = Math.round(ok / total * 100);
      const [g, col] = pct >= 90 ? ['отлично', 'var(--ok)'] : pct >= 75 ? ['хорошо', 'var(--acc2)'] : pct >= 50 ? ['удовл.', 'var(--warn)'] : ['надо повторить', 'var(--bad)'];
      if (exam) { S.exams.push({ d: Date.now(), n: total, ok, s: (Date.now() - t0) / 1000 | 0 }); S.exams = S.exams.slice(-30); save(); }
      view(`
        <section class="card">
          <div class="muted small">${title}${exam ? ` · ${fmt(Date.now() - t0)}` : ''}</div>
          <div style="margin:10px 0 6px"><span class="big">${pct}%</span><span class="grade" style="--gc:${col}">${g}</span></div>
          <div class="muted">${ok} из ${total} верно${skipped.length ? ` · без ответа ${skipped.length}` : ''}</div>
          <div class="row" style="margin-top:18px">
            ${review ? '' : `<button class="btn" id="again">${exam ? 'Новый экзамен' : 'Ещё тест'}</button>`}
            ${answers.some(a => !a.ok) ? '<button class="btn ghost" data-go="errors">Работа над ошибками</button>' : ''}
            <button class="btn ${review ? '' : 'ghost'}" data-go="home">На главную</button>
          </div>
        </section>
        ${wrong.length ? `<div class="section-title">Ошибки (${wrong.length})</div>
        <div class="review">${wrong.map(a => `
          <div class="item">
            <div class="q"><span class="muted">№${a.i + 1}.</span> ${esc(QS[a.i][0])}</div>
            <div class="y">${a.o ? esc(QS[a.i][a.o]) : 'нет ответа'}</div>
            <div class="c">✓ ${esc(QS[a.i][1])}</div>
          </div>`).join('')}</div>` : ''}
      `);
      const again = app.querySelector('#again');
      if (again) again.onclick = () => exam ? examSetup() : testSetup();
    }
    show();
  }

  /* ---------- молния ---------- */
  function bolt() {
    const DUR = 60e3;
    const runs = S.bolt.runs.slice(-5).reverse();
    view(`
      ${backBar('Молния')}
      <section class="card bolt-start">
        <div class="bolt-ico">${svg(ICON.bolt)}</div>
        <h1>60 секунд</h1>
        <p class="muted">Отвечай как можно быстрее. Верный ответ — +1, ошибка просто съедает время. Вопросы: «${esc(rangeLabel())}».</p>
        <div class="bolt-best">Рекорд <b>${S.bolt.best}</b></div>
        <button class="btn big-btn" id="go">Старт</button>
        ${runs.length ? `<div class="small muted" style="margin-top:14px">Последние: ${runs.map(r => r.s).join(' · ')}</div>` : ''}
      </section>`);
    app.querySelector('#go').onclick = run;

    function run() {
      const pool = shuffle(rangeIds());
      let p = 0, score = 0, total = 0;
      const miss = [];
      const t0 = Date.now();
      let over = false;

      function show() {
        if (over) return;
        const i = pool[p++ % pool.length];
        const order = shuffle([1, 2, 3, 4, 5]);
        let locked = false;
        view(`
          <div class="bolt-top">
            <button class="back" id="quit" aria-label="Назад">←</button>
            <div class="bolt-time"><div id="tbar"></div></div>
            <div class="bolt-score"><span id="tleft">60</span>с · <b>${score}</b></div>
          </div>
          <section class="card bolt-card">
            <p class="qtext">${esc(QS[i][0])}</p>
            <div class="opts">${order.map((o, k) => `<button class="opt" data-o="${o}"><kbd>${k + 1}</kbd><span>${esc(QS[i][o])}</span></button>`).join('')}</div>
          </section>
        `, e => { const k = +e.key; if (k >= 1 && k <= 5 && !locked) pick(order[k - 1]); });
        app.querySelector('#quit').onclick = () => { over = true; bolt(); };
        app.querySelectorAll('.opt').forEach(b => b.onclick = () => !locked && pick(+b.dataset.o));
        tick();

        function pick(o) {
          locked = true; total++;
          const ok = o === 1;
          record(i, ok);
          if (ok) { score++; app.querySelector(`.opt[data-o="1"]`).classList.add('ok'); later(show, 180); }
          else { miss.push({ i, o }); markAnswer(o); later(show, 900); }
        }
      }
      function tick() {
        clearInterval(clock);
        const upd = () => {
          const left = DUR - (Date.now() - t0);
          if (left <= 0) { clearInterval(clock); return finish(); }
          const b = document.getElementById('tbar'), t = document.getElementById('tleft');
          if (b) { b.style.width = left / DUR * 100 + '%'; b.classList.toggle('low', left < 10e3); }
          if (t) t.textContent = Math.ceil(left / 1000);
        };
        upd(); clock = setInterval(upd, 100);
      }
      function finish() {
        if (over) return; over = true;
        const record_ = score > S.bolt.best;
        if (record_) S.bolt.best = score;
        S.bolt.runs.push({ d: Date.now(), s: score, n: total }); S.bolt.runs = S.bolt.runs.slice(-30);
        save();
        if (record_ && S.sound) beep([523, 659, 784, 1047], 'sine', .12);
        view(`
          <section class="card" style="text-align:center">
            <div class="muted small">Молния · «${esc(rangeLabel())}»</div>
            <div class="big grad" style="margin:14px 0 6px">${score}</div>
            <div class="muted">${record_ ? '<b class="grad" style="font-size:18px">Новый рекорд!</b>' : `рекорд ${S.bolt.best}`} · ${total ? Math.round(score / total * 100) : 0}% верных</div>
            <div class="row" style="justify-content:center;margin-top:18px">
              <button class="btn" id="again">Ещё раз</button>
              <button class="btn ghost" data-go="home">На главную</button>
            </div>
          </section>
          ${miss.length ? `<div class="section-title">Ошибки (${miss.length})</div>
          <div class="review">${miss.map(a => `
            <div class="item">
              <div class="q"><span class="muted">№${a.i + 1}.</span> ${esc(QS[a.i][0])}</div>
              <div class="y">${esc(QS[a.i][a.o])}</div>
              <div class="c">✓ ${esc(QS[a.i][1])}</div>
            </div>`).join('')}</div>` : ''}`);
        app.querySelector('#again').onclick = run;
      }
      show();
    }
  }

  /* ---------- работа над ошибками ---------- */
  function errorsView() {
    const list = ALL.filter(isError).sort((a, b) => (S.t[b] || 0) - (S.t[a] || 0));
    if (!list.length) return view(`
      ${backBar('Работа над ошибками')}
      <section class="card" style="text-align:center">
        <div class="big grad">✓</div>
        <h2 style="margin-top:12px">Ошибок нет</h2>
        <p class="muted">Каждый вопрос, где ты ответишь неверно, попадёт сюда. Он уйдёт из списка, когда ответишь на него верно ${MASTER} раза подряд.</p>
        <button class="btn" data-go="home">На главную</button>
      </section>`);
    view(`
      ${backBar('Работа над ошибками')}
      <section class="card errs-head">
        <div><b class="errs-n">${list.length}</b> <span class="muted">${plural(list.length, 'вопрос', 'вопроса', 'вопросов')} с ошибками</span></div>
        <p class="small muted" style="margin:6px 0 14px">Сверху — последние. Вопрос уйдёт отсюда, когда ответишь на него верно ${MASTER} раза подряд.</p>
        <div class="row">
          <button class="btn" data-go="fixErrors" style="flex:1">Исправлять</button>
          <button class="btn ghost" id="errTest">Тест по ошибкам</button>
        </div>
      </section>
      <div class="list">${list.map(i => `
        <div class="li">
          <div class="n">${i + 1}</div>
          <div class="q">${esc(QS[i][0])} <span class="badge">✕${S.wrong[i]}</span></div>
          <div class="a">${esc(QS[i][1])}</div>
          <div class="edots">${dots(i)}</div>
        </div>`).join('')}</div>`);
    app.querySelector('#errTest').onclick = () => runTest(shuffle(list), { title: 'Тест по ошибкам' });
  }

  /* ---------- самые трудные ---------- */
  function hard() {
    const list = ALL.filter(i => (S.wrong[i] || 0) >= 2)
      .sort((a, b) => S.wrong[b] - S.wrong[a] || (S.right[a] || 0) - (S.right[b] || 0));
    view(`
      ${backBar('Самые трудные')}
      <p class="muted" style="margin-top:0">Вопросы, в которых ты ошибалась 2 раза и больше. Сверху — самые проблемные.</p>
      <div class="row"><button class="btn" id="drill">Прогнать тестом (${list.length})</button></div>
      <div class="list">${list.map(i => `
        <div class="li">
          <div class="n">${i + 1}</div>
          <div class="q">${esc(QS[i][0])} <span class="badge">✕${S.wrong[i]}${S.right[i] ? ` · ✓${S.right[i]}` : ''}</span></div>
          <div class="a">${esc(QS[i][1])}</div>
        </div>`).join('')}</div>`);
    app.querySelector('#drill').onclick = () => runTest(shuffle(list), { title: 'Самые трудные' });
  }

  /* ---------- статистика ---------- */
  function stats() {
    const totalR = ALL.reduce((s, i) => s + (S.right[i] || 0), 0);
    const totalW = ALL.reduce((s, i) => s + (S.wrong[i] || 0), 0);
    const acc = totalR + totalW ? Math.round(totalR / (totalR + totalW) * 100) : 0;
    const days = Array.from({ length: 14 }, (_, k) => { const d = new Date(); d.setDate(d.getDate() - 13 + k); return d; });
    const maxD = Math.max(S.goal, ...days.map(d => S.days[dkey(d)] || 0));
    const wd = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
    const ex = S.exams.slice(-10).reverse();
    view(`
      ${backBar('Статистика')}
      <div class="stats3">
        <div class="stat"><b>${ALL.filter(isMastered).length}</b><span>выучено</span></div>
        <div class="stat"><b>${acc}%</b><span>точность</span></div>
        <div class="stat"><b>${totalR + totalW}</b><span>ответов всего</span></div>
      </div>

      <div class="section-title">Последние 14 дней</div>
      <section class="card">
        <div class="days">${days.map(d => {
          const v = S.days[dkey(d)] || 0;
          return `<div class="day ${v >= S.goal ? 'hit' : ''}" title="${v}"><div class="col"><div style="height:${v / maxD * 100}%"></div></div><span>${wd[d.getDay()]}</span></div>`;
        }).join('')}</div>
        <div class="small muted" style="margin-top:10px">Жёлтые столбики — дни, когда выполнена цель (${S.goal} в день). Серия: ${streak()} ${plural(streak(), 'день', 'дня', 'дней')}.</div>
      </section>

      <div class="section-title">По блокам</div>
      <section class="card blocks">
        ${blocks.map(([a, b], k) => {
          const l = ids(a, b), m = l.filter(isMastered).length;
          const r = l.reduce((s, i) => s + (S.right[i] || 0), 0), w = l.reduce((s, i) => s + (S.wrong[i] || 0), 0);
          const ac = r + w ? Math.round(r / (r + w) * 100) : null;
          return `<button class="brow" data-b="${k}">
            <span class="bn">${a + 1}–${b}</span>
            <span class="bt"><span style="width:${m / l.length * 100}%"></span></span>
            <span class="bm">${m}/${l.length}</span>
            <span class="ba ${ac == null ? '' : ac >= 85 ? 'good' : ac >= 65 ? 'mid' : 'low'}">${ac == null ? '—' : ac + '%'}</span>
          </button>`;
        }).join('')}
        <div class="small muted" style="margin-top:10px">Слева — сколько выучено, справа — процент верных ответов. Нажми на блок, чтобы его учить.</div>
      </section>

      <div class="section-title">Пробные экзамены</div>
      <section class="card">
        ${ex.length ? `<div class="exams">${ex.map(e => {
          const p = Math.round(e.ok / e.n * 100);
          return `<div class="ex"><span>${new Date(e.d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}</span><b class="${p >= 85 ? 'good' : p >= 65 ? 'mid' : 'low'}">${p}%</b><span class="muted">${e.ok}/${e.n} · ${e.s / 60 | 0}:${String(e.s % 60).padStart(2, '0')}</span></div>`;
        }).join('')}</div>` : '<span class="muted">Ещё не было. Попробуй, когда выучишь пару блоков.</span>'}
      </section>
    `);
    app.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { S.range = b.dataset.b; save(); learn(rangeIds()); });
  }

  /* ---------- список ---------- */
  function list() {
    let q = '', hide = false, scope = 'range';
    view(`
      ${backBar('Все вопросы')}
      <input class="search" id="s" type="search" placeholder="Поиск: Абылай, 1916, Золотая Орда…" autocomplete="off">
      <div class="row" style="gap:18px">
        <label class="toggle"><input type="checkbox" id="hide"> спрятать ответы</label>
        <label class="toggle"><input type="checkbox" id="scope" checked> только «${rangeLabel()}»</label>
      </div>
      <div class="list" id="l"></div>`);
    const L = app.querySelector('#l');
    const norm = s => s.toLowerCase().replace(/ё/g, 'е');
    function hl(text) {
      const t = esc(text);
      if (!q) return t;
      const re = new RegExp(esc(norm(q)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/е/g, '[её]'), 'gi');
      return t.replace(re, m => `<mark>${m}</mark>`);
    }
    function render() {
      const base = scope === 'range' ? rangeIds() : ALL;
      const nq = norm(q);
      const hits = base.filter(i => !nq || norm(QS[i][0]).includes(nq) || norm(QS[i][1]).includes(nq) || String(i + 1) === nq);
      L.innerHTML = hits.length ? hits.map(i => `
        <div class="li">
          <div class="n ${isMastered(i) ? 'm' : ''}">${i + 1}</div>
          <div class="q">${hl(QS[i][0])}</div>
          <div class="a ${hide ? 'hide' : ''}">${hl(QS[i][1])}</div>
        </div>`).join('') : '<p class="muted" style="text-align:center">Ничего не нашлось</p>';
    }
    app.querySelector('#s').oninput = e => { q = e.target.value.trim(); render(); };
    app.querySelector('#hide').onchange = e => { hide = e.target.checked; render(); };
    app.querySelector('#scope').onchange = e => { scope = e.target.checked ? 'range' : 'all'; render(); };
    L.onclick = e => { const a = e.target.closest('.a.hide'); if (a) a.classList.toggle('show'); };
    render();
  }

  /* ---------- перенос прогресса ---------- */
  const b64u = bytes => { let s = ''; bytes.forEach(b => s += String.fromCharCode(b)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pipe(bytes, Stream, fmt) {
    const s = new Blob([bytes]).stream().pipeThrough(new Stream(fmt));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function exportCode() {
    const q = [];
    for (const i of ALL) if (S.t[i] || S.seen[i]) q.push([i, box(i), S.lvl[i] ?? -1, S.due[i] ? Math.round(S.due[i] / 6e4) : 0, S.wrong[i] || 0, S.right[i] || 0, S.t[i] ? Math.round(S.t[i] / 1e3) : 0]);
    const data = new TextEncoder().encode(JSON.stringify({ v: 1, q, d: S.days, e: S.exams, g: S.goal }));
    if (window.CompressionStream) return 'z' + b64u(await pipe(data, CompressionStream, 'deflate-raw'));
    return 'j' + b64u(data);
  }
  async function importCode(code) {
    code = code.trim().replace(/^.*#sync=/, '');
    const raw = unb64u(code.slice(1));
    const bytes = code[0] === 'z' ? await pipe(raw, DecompressionStream, 'deflate-raw') : raw;
    const o = JSON.parse(new TextDecoder().decode(bytes));
    let changed = 0;
    for (const [i, b, l, due, w, r, t] of o.q) {
      const theirT = t * 1e3;
      if (theirT <= (S.t[i] || 0) && S.seen[i]) continue; // наше новее
      S.box[i] = b; S.seen[i] = 1; S.t[i] = theirT || S.t[i];
      if (l >= 0) { S.lvl[i] = l; S.due[i] = due * 6e4; } else { delete S.lvl[i]; delete S.due[i]; }
      if (w) S.wrong[i] = Math.max(S.wrong[i] || 0, w);
      if (r) S.right[i] = Math.max(S.right[i] || 0, r);
      changed++;
    }
    for (const [d, n] of Object.entries(o.d || {})) S.days[d] = Math.max(S.days[d] || 0, n);
    const seenEx = new Set(S.exams.map(e => e.d));
    S.exams = S.exams.concat((o.e || []).filter(e => !seenEx.has(e.d))).sort((a, b) => a.d - b.d).slice(-30);
    save();
    return changed;
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; }
  }

  /* ---------- настройки ---------- */
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function settings() {
    const sw = (id, on, label, sub) => `<label class="switch-row"><span><b>${label}</b><br><span class="muted small">${sub}</span></span><input type="checkbox" class="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
    view(`
      ${backBar('Настройки')}
      <div class="section-title">Цель на день</div>
      <section class="card">
        <div class="chips">${[10, 20, 30, 50, 75, 100].map(g => `<button class="chip ${S.goal === g ? 'on' : ''}" data-goal="${g}"><span>${g}</span></button>`).join('')}</div>
        <p class="small muted" style="margin:10px 0 0">Сколько ответов в день. 500 вопросов × 3 верных ответа ≈ 1500 ответов: при цели 50 это около месяца, при 100 — около двух недель.</p>
      </section>

      <div class="section-title">Тема</div>
      <section class="card">
        <div class="seg">${[['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']].map(([v, l]) => `<button class="${S.theme === v ? 'on' : ''}" data-theme-set="${v}">${l}</button>`).join('')}</div>
      </section>

      <div class="section-title">Звук и вибрация</div>
      <section class="card">
        ${sw('snd', S.sound, 'Звук', 'Короткий сигнал на верный и неверный ответ')}
        ${sw('vib', S.vibro, 'Вибрация', 'Работает на Android, на iPhone браузер её не поддерживает')}
      </section>

      <div class="section-title">Перенос прогресса на другое устройство</div>
      <section class="card">
        <p style="margin-top:0">Прогресс хранится отдельно в каждом браузере. Чтобы перенести его с ноутбука на телефон или обратно:</p>
        <ol class="steps">
          <li>На устройстве, где больше прогресса, нажми «Скопировать ссылку».</li>
          <li>Отправь её себе (в Telegram, заметки) и открой на другом устройстве — прогресс подтянется сам.</li>
        </ol>
        <div class="row">
          <button class="btn" id="cpLink">Скопировать ссылку</button>
          <button class="btn ghost" id="cpCode">Скопировать код</button>
        </div>
        <p class="small muted">Прогресс объединяется: по каждому вопросу берётся самый свежий ответ, ничего не затирается.</p>
        <textarea id="code" class="search" rows="3" placeholder="Или вставь код сюда…"></textarea>
        <div class="row" style="margin-top:10px"><button class="btn ghost" id="imp">Загрузить код</button></div>
      </section>

      <div class="section-title">Ярлык на экране телефона (по желанию)</div>
      <section class="card">
        ${standalone() ? '<p style="margin:0">Уже установлено ✓ Работает и без интернета.</p>' : `
        ${installEvt ? '<button class="btn" id="install">Установить приложение</button>' : ''}
        <ul class="steps">
          <li><b>iPhone:</b> открой сайт в Safari → кнопка «Поделиться» → «На экран „Домой“».</li>
          <li><b>Android:</b> Chrome → меню ⋮ → «Установить приложение» или «Добавить на гл. экран».</li>
        </ul>
        <p class="small muted" style="margin-bottom:0">Это не установка из магазина — просто значок сайта на экране, как закладка. Не обязательно: в браузере всё работает так же.</p>`}
      </section>

      <div class="section-title">Сброс</div>
      <section class="card">
        <button class="btn bad" id="reset">Сбросить весь прогресс</button>
      </section>
    `);
    app.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => { S.goal = +b.dataset.goal; save(); settings(); });
    app.querySelectorAll('[data-theme-set]').forEach(b => b.onclick = () => { S.theme = b.dataset.themeSet; save(); applyTheme(); settings(); });
    app.querySelector('#snd').onchange = e => { S.sound = e.target.checked; save(); if (S.sound) beep([660, 990]); };
    app.querySelector('#vib').onchange = e => { S.vibro = e.target.checked; save(); if (S.vibro && navigator.vibrate) navigator.vibrate(20); };
    app.querySelector('#cpLink').onclick = async () => {
      const url = location.href.split('#')[0] + '#sync=' + await exportCode();
      toast(await copy(url) ? 'Ссылка скопирована' : 'Не получилось скопировать');
    };
    app.querySelector('#cpCode').onclick = async () => toast(await copy(await exportCode()) ? 'Код скопирован' : 'Не получилось скопировать');
    app.querySelector('#imp').onclick = async () => {
      const v = app.querySelector('#code').value;
      if (!v.trim()) return;
      try { const n = await importCode(v); toast(`Загружено: обновлено ${nq(n)}`); app.querySelector('#code').value = ''; }
      catch { toast('Код не подошёл — скопируй его целиком'); }
    };
    const inst = app.querySelector('#install');
    if (inst) inst.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; settings(); };
    app.querySelector('#reset').onclick = () => {
      if (confirm('Точно сбросить весь прогресс? Это нельзя отменить.')) {
        const keep = { range: S.range, order: S.order, goal: S.goal, sound: S.sound, vibro: S.vibro, examN: S.examN, examMin: S.examMin };
        Object.assign(S, clone(DEF), keep); save(); home();
      }
    };
  }

  function applyTheme() {
    const r = document.documentElement;
    if (S.theme === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = S.theme;
    const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelectorAll('meta[name=theme-color]').forEach(m => m.content = dark ? '#0b0c10' : '#f5f6fa');
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

  /* ---------- старт ---------- */
  async function syncFromHash() {
    if (!location.hash.startsWith('#sync=')) return false;
    const code = location.hash.slice(6);
    history.replaceState(null, '', location.pathname + location.search);
    try { const n = await importCode(code); toast(`Прогресс перенесён: ${nq(n)}`); }
    catch { toast('Ссылка с прогрессом повреждена'); }
    return true;
  }
  window.addEventListener('hashchange', async () => { if (await syncFromHash()) home(); });

  async function boot() {
    await syncFromHash();
    applyTheme();
    updateTop();
    home();
  }
  boot();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
