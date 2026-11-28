(() => {
  'use strict';

  const QS = window.QS;          // [вопрос, правильный, неверный×4]
  const N = QS.length;
  const MASTER = 3;              // сколько раз подряд ответить верно, чтобы вопрос считался выученным
  const BLOCK = 50;
  const KEY = 'tarih500.v1';
  const app = document.getElementById('app');

  /* ---------- состояние ---------- */
  const S = Object.assign({ box: {}, wrong: {}, seen: {}, range: 'all', order: 'rand', streak: {} }, load());
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
  function save() { localStorage.setItem(KEY, JSON.stringify(S)); updateTop(); }

  const box = i => S.box[i] || 0;
  const isMastered = i => box(i) >= MASTER;
  const isError = i => (S.wrong[i] || 0) > 0 && !isMastered(i);

  function record(i, ok) {
    S.seen[i] = 1;
    if (ok) S.box[i] = Math.min(box(i) + 1, MASTER + 1);
    else { S.box[i] = 0; S.wrong[i] = (S.wrong[i] || 0) + 1; }
    save();
  }

  const ids = (from, to) => Array.from({ length: to - from }, (_, k) => from + k);
  const blocks = Array.from({ length: Math.ceil(N / BLOCK) }, (_, k) => [k * BLOCK, Math.min(N, (k + 1) * BLOCK)]);
  function rangeIds(r = S.range) {
    if (r === 'all') return ids(0, N);
    const [a, b] = blocks[r]; return ids(a, b);
  }
  const rangeLabel = (r = S.range) => r === 'all' ? 'все 500' : `${blocks[r][0] + 1}–${blocks[r][1]}`;

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 10 || h >= 20) ? b : c; };

  let onKey = null;
  let timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function view(html, keys = null) {
    clearTimers();
    app.innerHTML = html;
    onKey = keys;
    window.scrollTo({ top: 0 });
  }

  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (onKey && onKey(e) !== false) { /* handled */ }
  });
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    if (g) go(g.dataset.go);
  });

  function updateTop() {
    const m = ids(0, N).filter(isMastered).length;
    document.getElementById('topProgress').innerHTML = `выучено<br><b>${m}</b> / ${N}`;
  }

  function toast(text) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = text; document.body.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  }

  /* ---------- маршруты ---------- */
  function go(where) {
    ({ home, learn: () => learn(rangeIds()), errors: () => learn(ids(0, N).filter(isError), true),
       cards, test: testSetup, exam: () => runTest(pickExam(25), true), list }[where] || home)();
  }

  /* ---------- главная ---------- */
  function home() {
    const all = ids(0, N);
    const m = all.filter(isMastered).length;
    const p = all.filter(i => S.seen[i] && !isMastered(i)).length;
    const err = all.filter(isError).length;
    const C = 2 * Math.PI * 50;
    const rIds = rangeIds();
    const rLeft = rIds.filter(i => !isMastered(i)).length;

    const chip = (r, label) => {
      const list = rangeIds(r), done = list.filter(isMastered).length;
      return `<button class="chip ${S.range === r ? 'on' : ''}" data-range="${r}">
        <div class="fill" style="width:${done / list.length * 100}%"></div><span>${label}</span></button>`;
    };

    view(`
      <section class="card hero">
        <svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs>
          <circle class="bg" cx="60" cy="60" r="50"/>
          <circle class="mid" cx="60" cy="60" r="50" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (m + p) / N)}"/>
          <circle class="fg" cx="60" cy="60" r="50" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - m / N)}"/>
          <text x="60" y="69" text-anchor="middle">${Math.round(m / N * 100)}%</text>
        </svg>
        <div>
          <h1>${m === N ? 'Все 500 выучены!' : m === 0 ? 'Начнём учить' : `Осталось ${N - m} ${plural(N - m, 'вопрос', 'вопроса', 'вопросов')}`}</h1>
          <div class="legend">
            <span><i style="background:var(--ok)"></i>выучено ${m}</span>
            <span><i style="background:var(--warn)"></i>в процессе ${p}</span>
            <span><i style="background:transparent"></i>не начато ${N - m - p}</span>
          </div>
        </div>
      </section>

      <div class="section-title">Какие вопросы учим</div>
      <div class="chips">
        ${chip('all', 'Все 500')}
        ${blocks.map((b, k) => chip(String(k), `${b[0] + 1}–${b[1]}`)).join('')}
      </div>
      <p class="small muted" style="margin:8px 2px 0">Можно взять все 500 или учить блоками по 50. Полоска под номером блока показывает, сколько в нём уже выучено.</p>

      <div class="section-title">Порядок вопросов</div>
      <div class="seg">
        <button class="${S.order === 'rand' ? 'on' : ''}" data-order="rand">Вперемешку</button>
        <button class="${S.order === 'seq' ? 'on' : ''}" data-order="seq">По порядку</button>
      </div>

      <div class="section-title">Режим</div>
      <div class="modes">
        <button class="mode" data-go="learn" ${rLeft ? '' : 'disabled'}>
          <div class="ico c1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/></svg></div>
          <b>Заучивание</b><span>${rLeft ? `Как «Заучивание» в Квизлете: вопрос выучен после ${MASTER} верных ответов подряд. Осталось ${rLeft}` : 'Этот блок выучен'}</span>
        </button>
        <button class="mode" data-go="cards">
          <div class="ico c2"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="14" height="15" rx="2.5"/><path d="M7 3h11.5A2.5 2.5 0 0 1 21 5.5V17"/></svg></div>
          <b>Карточки</b><span>Вопрос — переверни — ответ. Быстро прогнать блок</span>
        </button>
        <button class="mode" data-go="test">
          <div class="ico c3"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg></div>
          <b>Тест</b><span>Случайные вопросы, ответ видно сразу</span>
        </button>
        <button class="mode" data-go="exam">
          <div class="ico c4"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></svg></div>
          <b>Пробный экзамен</b><span>25 случайных из всех 500, таймер, результат только в конце</span>
        </button>
        <button class="mode wide" data-go="errors" ${err ? '' : 'disabled'}>
          <div class="ico c5"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/></svg></div>
          <div><b>Работа над ошибками</b><br><span>${err ? `${err} ${plural(err, 'вопрос', 'вопроса', 'вопросов')}, в которых были ошибки` : 'Ошибок пока нет'}</span></div>
        </button>
        <button class="mode wide" data-go="list">
          <div class="ico c6"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></div>
          <div><b>Все вопросы с ответами</b><br><span>Поиск по тексту, можно спрятать ответы и проверять себя</span></div>
        </button>
      </div>

      <p class="small muted" style="margin-top:30px;text-align:center">
        Прогресс хранится в этом браузере. Варианты ответов каждый раз перемешиваются.<br>
        <button id="reset" style="background:none;border:0;color:var(--bad);text-decoration:underline;padding:6px">Сбросить прогресс</button>
      </p>
    `);

    app.querySelectorAll('[data-order]').forEach(b => b.onclick = () => { S.order = b.dataset.order; save(); home(); });
    app.querySelectorAll('[data-range]').forEach(b => b.onclick = () => { S.range = b.dataset.range; save(); home(); });
    app.querySelector('#reset').onclick = () => {
      if (confirm('Точно сбросить весь прогресс?')) { S.box = {}; S.wrong = {}; S.seen = {}; save(); home(); }
    };
  }

  /* ---------- общий рендер вопроса ---------- */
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
  function learn(pool, errorsMode = false) {
    const total = pool.length;
    // сначала начатые (по возрастанию «коробки»), потом новые по порядку
    const rnd = {}; pool.forEach(i => rnd[i] = Math.random());
    const tie = S.order === 'rand' ? (a, b) => rnd[a] - rnd[b] : (a, b) => a - b;
    let rest = pool.filter(i => !isMastered(i))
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
      view(`
        <div class="bar">
          <button class="back" data-go="home">←</button>
          <div class="track"><div style="width:${(total - left) / total * 100}%"></div></div>
          <div class="count">${total - left}/${total}</div>
        </div>
        <section class="card">
          ${questionHTML(i, order, ' ' + dots(i))}
          <div class="feedback" id="fb"></div>
        </section>
        <p class="hint keys">Клавиши 1–5 — выбрать ответ, Enter — дальше</p>
      `, e => {
        const k = +e.key;
        if (k >= 1 && k <= 5 && !answeredNow) pick(order[k - 1]);
        else if (e.key === 'Enter' && answeredNow) next();
      });
      let answeredNow = false;
      app.querySelectorAll('.opt').forEach(b => b.onclick = () => !answeredNow && pick(+b.dataset.o));

      function pick(o) {
        answeredNow = true; answered++;
        const ok = o === 1;
        if (ok) correct++;
        record(i, ok);
        markAnswer(o);
        app.querySelector('.qnum .dots').outerHTML = dots(i);
        const fb = app.querySelector('#fb');
        if (ok) {
          if (isMastered(i)) { work.splice(work.indexOf(i), 1); refill(); }
          fb.innerHTML = `<div class="msg ok">${isMastered(i) ? 'Верно! Вопрос выучен ✓' : 'Верно!'}</div><button class="btn">Дальше</button>`;
          later(next, isMastered(i) ? 1100 : 700);
        } else {
          fb.innerHTML = `<div class="msg bad">Неверно. Правильный ответ подсвечен зелёным</div><button class="btn">Дальше</button>`;
        }
        fb.querySelector('.btn').onclick = next;
      }
    }

    function done() {
      view(`
        <section class="card" style="text-align:center">
          <div class="big grad">✓</div>
          <h1 style="margin-top:12px">${errorsMode ? 'Ошибки исправлены' : `Блок «${rangeLabel()}» выучен`}</h1>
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
    let deck, pos, flipped;
    const build = () => { const d = rangeIds().filter(i => !onlyLeft || !isMastered(i)); deck = S.order === 'rand' ? shuffle(d) : d; pos = 0; };
    build();

    function show() {
      flipped = false;
      if (pos >= deck.length) return finish();
      const i = deck[pos];
      view(`
        <div class="bar">
          <button class="back" data-go="home">←</button>
          <div class="track"><div style="width:${pos / deck.length * 100}%"></div></div>
          <div class="count">${pos + 1}/${deck.length}</div>
        </div>
        <div class="flash" id="flash">
          <div class="flash-inner">
            <div class="flash-face front">
              <div class="lbl">№${i + 1} ${dots(i)}</div>
              <div class="txt">${esc(QS[i][0])}</div>
              <div class="tap">нажми, чтобы перевернуть</div>
            </div>
            <div class="flash-face back">
              <div class="lbl">ответ</div>
              <div class="qsm">${esc(QS[i][0])}</div>
              <div class="txt">${esc(QS[i][1])}</div>
            </div>
          </div>
        </div>
        <div class="flash-actions">
          <button class="btn bad" id="no">Ещё не знаю</button>
          <button class="btn ok" id="yes">Знаю</button>
        </div>
        <label class="toggle"><input type="checkbox" id="only" ${onlyLeft ? 'checked' : ''}> только невыученные из блока «${rangeLabel()}»</label>
        <p class="hint keys">Пробел — перевернуть, → знаю, ← ещё не знаю</p>
      `, e => {
        if (e.key === ' ') { e.preventDefault(); flip(); }
        else if (e.key === 'ArrowRight') answer(true);
        else if (e.key === 'ArrowLeft') answer(false);
      });
      const fl = app.querySelector('#flash');
      fl.onclick = flip;
      function flip() { flipped = !flipped; fl.classList.toggle('flipped', flipped); }
      app.querySelector('#yes').onclick = () => answer(true);
      app.querySelector('#no').onclick = () => answer(false);
      app.querySelector('#only').onchange = e => { onlyLeft = e.target.checked; build(); show(); };

      function answer(knew) {
        record(i, knew);
        if (!knew) deck.splice(Math.min(deck.length, pos + 4 + (Math.random() * 4 | 0)), 0, i); // вернётся через несколько карточек
        pos++; show();
      }
    }
    function finish() {
      view(`
        <section class="card" style="text-align:center">
          <div class="big grad">✓</div>
          <h1 style="margin-top:12px">Колода пройдена</h1>
          <p class="muted">Теперь закрепи в режиме «Заучивание»: там нужно выбрать ответ из вариантов, без подсказки.</p>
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

  /* ---------- тест ---------- */
  function testSetup() {
    const r = rangeIds();
    const counts = [10, 25, 50, 100].filter(c => c < r.length).concat(r.length);
    view(`
      <div class="bar"><button class="back" data-go="home">←</button><h2 style="margin:0">Тест</h2></div>
      <section class="card setup">
        <div>Вопросы из блока <b>«${rangeLabel()}»</b>. Ответ показывается сразу после выбора.</div>
        <div class="section-title" style="margin:6px 0 0">Сколько вопросов</div>
        <div class="chips">${counts.map(c => `<button class="chip" data-c="${c}"><span>${c === r.length ? `все ${c}` : c}</span></button>`).join('')}</div>
      </section>`);
    app.querySelectorAll('[data-c]').forEach(b => b.onclick = () => runTest(shuffle(r).slice(0, +b.dataset.c), false));
  }

  function pickExam(n) { return shuffle(ids(0, N)).slice(0, n); }

  function runTest(list, exam) {
    let pos = 0;
    const answers = [];
    const t0 = Date.now();
    let clock;

    function show() {
      if (pos >= list.length) return result();
      const i = list[pos];
      const order = shuffle([1, 2, 3, 4, 5]);
      let locked = false;
      view(`
        <div class="bar">
          <button class="back" id="quit">←</button>
          <div class="track"><div style="width:${pos / list.length * 100}%"></div></div>
          <div class="count">${exam ? `<span id="clock"></span> · ` : ''}${pos + 1}/${list.length}</div>
        </div>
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
      app.querySelector('#quit').onclick = () => { if (!answers.length || confirm('Выйти? Результат этой попытки не сохранится.')) { clearInterval(clock); home(); } };
      app.querySelectorAll('.opt').forEach(b => b.onclick = () => !locked && pick(+b.dataset.o));
      if (exam) tick();

      function pick(o) {
        locked = true;
        const ok = o === 1;
        answers.push({ i, o, ok });
        record(i, ok);
        if (exam) {
          app.querySelector(`.opt[data-o="${o}"]`).classList.add('pick');
          later(() => { pos++; show(); }, 260);
          return;
        }
        markAnswer(o);
        const fb = app.querySelector('#fb');
        fb.innerHTML = `<div class="msg ${ok ? 'ok' : 'bad'}">${ok ? 'Верно!' : 'Неверно'}</div><button class="btn">Дальше</button>`;
        fb.querySelector('.btn').onclick = () => { pos++; show(); };
        if (ok) later(() => { pos++; show(); }, 800);
      }
    }

    function tick() {
      clearInterval(clock);
      const upd = () => { const el = document.getElementById('clock'); if (el) el.textContent = fmt(Date.now() - t0); };
      upd(); clock = setInterval(upd, 1000);
    }
    const fmt = ms => { const s = ms / 1000 | 0; return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };

    function result() {
      clearInterval(clock);
      const ok = answers.filter(a => a.ok).length;
      const pct = Math.round(ok / answers.length * 100);
      const [g, col] = pct >= 90 ? ['отлично', 'var(--ok)'] : pct >= 75 ? ['хорошо', 'var(--acc2)'] : pct >= 50 ? ['удовл.', 'var(--warn)'] : ['надо повторить', 'var(--bad)'];
      const wrong = answers.filter(a => !a.ok);
      view(`
        <section class="card">
          <div class="muted small">${exam ? `Пробный экзамен · ${fmt(Date.now() - t0)}` : 'Тест'}</div>
          <div style="margin:10px 0 6px"><span class="big">${pct}%</span><span class="grade" style="--gc:${col}">${g}</span></div>
          <div class="muted">${ok} из ${answers.length} верно</div>
          <div class="row" style="margin-top:18px">
            <button class="btn" id="again">${exam ? 'Новый экзамен' : 'Ещё тест'}</button>
            ${wrong.length ? '<button class="btn ghost" data-go="errors">Работа над ошибками</button>' : ''}
            <button class="btn ghost" data-go="home">На главную</button>
          </div>
        </section>
        ${wrong.length ? `<div class="section-title">Ошибки (${wrong.length})</div>
        <div class="review">${wrong.map(a => `
          <div class="item">
            <div class="q"><span class="muted">№${a.i + 1}.</span> ${esc(QS[a.i][0])}</div>
            <div class="y">${esc(QS[a.i][a.o])}</div>
            <div class="c">✓ ${esc(QS[a.i][1])}</div>
          </div>`).join('')}</div>` : ''}
      `);
      app.querySelector('#again').onclick = () => exam ? runTest(pickExam(list.length), true) : testSetup();
    }
    show();
  }

  /* ---------- список ---------- */
  function list() {
    let q = '', hide = false, scope = 'range';
    view(`
      <div class="bar"><button class="back" data-go="home">←</button><h2 style="margin:0">Все вопросы</h2></div>
      <input class="search" id="s" type="search" placeholder="Поиск: Абылай, 1916, Золотая Орда…" autocomplete="off">
      <div class="row" style="gap:18px">
        <label class="toggle"><input type="checkbox" id="hide"> спрятать ответы</label>
        <label class="toggle"><input type="checkbox" id="scope" checked> только блок «${rangeLabel()}»</label>
      </div>
      <div class="list" id="l"></div>`);
    const L = app.querySelector('#l');
    const norm = s => s.toLowerCase().replace(/ё/g, 'е');
    function hl(text) {
      const t = esc(text);
      if (!q) return t;
      const re = new RegExp(norm(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/е/g, '[её]'), 'gi');
      return t.replace(re, m => `<mark>${m}</mark>`);
    }
    function render() {
      const base = scope === 'range' ? rangeIds() : ids(0, N);
      const nq = norm(q);
      const hits = base.filter(i => !nq || norm(QS[i][0]).includes(nq) || norm(QS[i][1]).includes(nq));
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

  updateTop();
  home();
})();
