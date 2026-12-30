window.ChoiceCalc = window.ChoiceCalc || {};

window.ChoiceCalc.OracleBook = {
  init() {
    const { DATA, Store, Sound, App } = window.ChoiceCalc;

    const elTubeBtn = document.getElementById('oracle-tube-btn');
    const elTube = document.getElementById('oracle-tube');
    const elScreen = document.getElementById('oracle-screen');
    const elCode = document.getElementById('oracle-code');
    const elTitle = document.getElementById('oracle-title');
    const elAdvice = document.getElementById('oracle-advice');
    const elCopy = document.getElementById('btn-oracle-copy');
    const elQuestion = document.getElementById('oracle-question');
    const elBtn = document.getElementById('btn-oracle-draw');
    const elFill = document.getElementById('oracle-hold-fill');
    const elBtnText = document.getElementById('oracle-btn-text');
    const elTrayCount = document.getElementById('oracle-tray-count');
    const elTrayGrid = document.getElementById('oracle-tray-grid');

    let deck = 'work';
    let recentIds = [];
    let drawnTray = Array.isArray(Store.getState().oracleTray) ? Store.getState().oracleTray.slice(0, 4) : [];
    let currentCard = null;
    let isDrawing = false;

    let holdTimer = null;
    let holdRaf = null;
    let holdStart = 0;
    let heldTriggered = false;
    const HOLD_MS = 520;

    function getPool() {
      return DATA.ORACLE_CARDS[deck];
    }

    function setDeck(next) {
      deck = next;
      document.querySelectorAll('[data-deck]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-deck') === deck);
      });
      const count = getPool().length;
      const name = deck === 'work' ? '职场签' : '生活签';
      elCode.textContent = name + ' · ' + count;
      elTitle.textContent = '点击签筒或摇签';
      elAdvice.textContent = '';
      elAdvice.classList.add('hidden');
      elScreen.classList.remove('has-card');
      elTube.classList.remove('is-drawn');
      elCopy.classList.add('hidden');
      elBtnText.textContent = '摇签';
      currentCard = null;
    }

    function showCard(card, animate) {
      currentCard = card;
      elScreen.classList.add('has-card');
      if (animate) {
        elScreen.classList.remove('is-flipping');
        void elScreen.offsetWidth;
        elScreen.classList.add('is-flipping');
      }
      elCode.textContent = card.id + ' · ' + card.category;
      elTitle.textContent = card.title;
      elAdvice.textContent = card.advice;
      elAdvice.classList.remove('hidden');
      elCopy.classList.remove('hidden');
      elBtnText.textContent = '再摇一签';
      renderTray();
    }

    function renderTray() {
      elTrayCount.textContent = drawnTray.length + ' / 4';
      if (!drawnTray.length) {
        elTrayGrid.innerHTML = '<span class="trail-empty">摇签后将保留最近 4 支签文供回看</span>';
        return;
      }
      elTrayGrid.innerHTML = drawnTray.map((c, idx) =>
        '<button type="button" class="tray-card' + (currentCard && currentCard.id === c.id ? ' is-current' : '') + '" data-tidx="' + idx + '">' +
          '<span class="tray-card-id mono">' + c.id + ' · ' + c.category + '</span>' +
          '<span class="tray-card-title">' + escapeHtml(c.title) + '</span>' +
        '</button>'
      ).join('');
      elTrayGrid.querySelectorAll('[data-tidx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.click();
          const c = drawnTray[Number(btn.getAttribute('data-tidx'))];
          if (c) showCard(c, true);
        });
      });
    }

    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[c]);
    }

    function drawCard() {
      if (isDrawing) return;
      isDrawing = true;
      elBtn.disabled = true;
      elTube.classList.remove('is-drawn', 'is-shaking');
      void elTube.offsetWidth;
      elTube.classList.add('is-shaking');
      Sound.rattle();

      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const waitMs = reduceMotion ? 120 : 680;

      setTimeout(() => {
        elTube.classList.remove('is-shaking');
        elTube.classList.add('is-drawn');

        const pool = getPool();
        let candidates = pool.filter((c) => !recentIds.includes(c.id));
        if (!candidates.length) {
          recentIds = [];
          candidates = pool;
        }
        const card = candidates[Math.floor(Math.random() * candidates.length)];
        recentIds.push(card.id);
        if (recentIds.length > 6) recentIds.shift();

        drawnTray = [card, ...drawnTray.filter((x) => x.id !== card.id)].slice(0, 4);
        Store.saveOracleTray(drawnTray);

        Sound.reveal();
        showCard(card, true);
        isDrawing = false;
        elBtn.disabled = false;

        Store.addHistory({
          tool: 'oracle',
          toolLabel: '灵犀签筒',
          question: elQuestion.value.trim() || '心中默念',
          result: card.title,
          detail: card.category,
          trackOutcome: false
        });
        App.burstConfetti();
      }, waitMs);
    }

    function stopHold() {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (holdRaf) { cancelAnimationFrame(holdRaf); holdRaf = null; }
      elFill.style.width = '0%';
    }

    elBtn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (isDrawing) return;
      heldTriggered = false;
      holdStart = performance.now();
      const tick = (now) => {
        const pct = Math.min(100, ((now - holdStart) / HOLD_MS) * 100);
        elFill.style.width = pct + '%';
        if (pct < 100) holdRaf = requestAnimationFrame(tick);
      };
      holdRaf = requestAnimationFrame(tick);
      holdTimer = setTimeout(() => {
        heldTriggered = true;
        stopHold();
        drawCard();
      }, HOLD_MS);
    });
    elBtn.addEventListener('pointerup', () => {
      const wasHeld = heldTriggered;
      stopHold();
      if (!wasHeld) drawCard();
    });
    elBtn.addEventListener('pointerleave', stopHold);
    elBtn.addEventListener('pointercancel', stopHold);
    elBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        drawCard();
      }
    });

    elQuestion.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        drawCard();
      }
    });

    elTubeBtn.addEventListener('click', drawCard);
    elTubeBtn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drawCard(); }
    });

    document.querySelectorAll('[data-deck]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        setDeck(btn.getAttribute('data-deck'));
      });
    });

    elCopy.addEventListener('click', () => {
      if (!currentCard) return;
      const text = '【' + currentCard.category + '】' + currentCard.title + ' — ' + currentCard.advice;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => App.toast('已复制签文')).catch(() => App.toast('复制失败'));
      } else {
        App.toast('当前环境不支持复制');
      }
    });

    setDeck('work');
    renderTray();
  }
};
