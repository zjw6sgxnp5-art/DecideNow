window.ChoiceCalc = window.ChoiceCalc || {};

(function () {
  const TAB_NAMES = {
    time: '时光天意',
    coin: '心动硬币',
    wheel: '加权转盘',
    arena: '直觉擂台',
    oracle: '灵犀签筒'
  };
  const TAB_ORDER = ['time', 'coin', 'wheel', 'arena', 'oracle'];
  const DESKTOP_MQ = window.matchMedia('(min-width: 900px)');

  let activeTab = 'time';
  let historyFilter = 'all';
  let toastTimer = null;

  function isMobileDevice() {
    if (window.location.protocol === 'choicecalc:') return false;
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return true;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const noHover = window.matchMedia && window.matchMedia('(hover: none)').matches;
    return Boolean(coarse && noHover);
  }

  function resolveTheme(mode) {
    if (mode === 'vfd' || mode === 'te') return mode;
    return isMobileDevice() ? 'te' : 'vfd';
  }

  function applyTheme() {
    const mode = window.ChoiceCalc.Store.getState().themeMode;
    const theme = resolveTheme(mode);
    document.documentElement.setAttribute('data-theme', theme);

    const meta = document.getElementById('meta-theme-color');
    if (meta) meta.setAttribute('content', theme === 'vfd' ? '#151920' : '#ECEBE6');

    const modeLabel = document.getElementById('theme-mode-label');
    if (modeLabel) {
      modeLabel.textContent = mode === 'auto' ? '自动' : (mode === 'vfd' ? '荧光' : '仪器');
    }

    const brandTitle = document.getElementById('brand-title');
    if (brandTitle) {
      brandTitle.textContent = 'DecideNow';
    }

    if (window.ChoiceCalc.Wheel && typeof window.ChoiceCalc.Wheel.redraw === 'function') {
      window.ChoiceCalc.Wheel.redraw();
    }
  }

  function switchTab(tab, updateHash) {
    if (!TAB_ORDER.includes(tab)) tab = 'time';
    activeTab = tab;

    document.querySelectorAll('[data-panel]').forEach((p) => {
      p.classList.toggle('hidden', p.getAttribute('data-panel') !== tab);
    });
    document.querySelectorAll('.tab-btn, .dock-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tab);
    });

    if (updateHash !== false) {
      try { window.history.replaceState(null, '', '#' + tab); } catch (_) {}
    }
    applyTheme();
  }

  function renderTelemetry() {
    const { Store, Sound } = window.ChoiceCalc;
    const stats = Store.getStats();
    const state = Store.getState();

    document.getElementById('stat-total').textContent = stats.total + ' 次';
    document.getElementById('mobile-log-badge').textContent = String(stats.total);
    document.getElementById('stat-follow-pct').textContent = stats.decided > 0 ? stats.followPct + '%' : '待标记';
    document.getElementById('stat-regret-pct').textContent = stats.decided > 0 ? stats.regretPct + '%' : '待标记';

    const fOn = stats.decided > 0 ? Math.round((stats.followPct / 100) * 16) : 0;
    const rOn = stats.decided > 0 ? Math.round((stats.regretPct / 100) * 16) : 0;
    document.getElementById('meter-follow').innerHTML = Array.from({ length: 16 }, (_, i) =>
      '<span class="seg ' + (i < fOn ? 'on-ok' : '') + '"></span>'
    ).join('');
    document.getElementById('meter-regret').innerHTML = Array.from({ length: 16 }, (_, i) =>
      '<span class="seg ' + (i < rOn ? 'on-warn' : '') + '"></span>'
    ).join('');

    const filtered = state.history.filter((h) => {
      if (historyFilter === 'all') return true;
      return h.status === historyFilter;
    });

    const listEl = document.getElementById('history-list');
    if (!filtered.length) {
      listEl.innerHTML = '<div class="history-empty">暂无记录</div>';
      return;
    }

    listEl.innerHTML = filtered.slice(0, 30).map((item) => {
      const dt = new Date(item.timestamp);
      const hh = String(dt.getHours()).padStart(2, '0');
      const mm = String(dt.getMinutes()).padStart(2, '0');
      const dotCls = item.status === 'followed' ? 'is-followed' : (item.status === 'regretted' ? 'is-regretted' : '');
      const fActive = item.status === 'followed' ? 'is-active' : '';
      const rActive = item.status === 'regretted' ? 'is-active' : '';
      const isDefaultQ = item.question === '未命名纠结' || item.question === '心中默念';
      const tracksOutcome = item.trackOutcome !== false && item.tool !== 'oracle';
      const outcomeButtons = tracksOutcome
        ? '<button type="button" class="chip-btn history-act-btn ' + fActive + '" data-act="followed">听从</button>' +
          '<button type="button" class="chip-btn history-act-btn ' + rActive + '" data-act="regretted">反悔</button>'
        : '';
      const dotHtml = tracksOutcome ? '<span class="history-dot ' + dotCls + '"></span>' : '';
      return (
        '<div class="history-item" data-id="' + item.id + '">' +
          '<div class="history-top">' +
            '<div class="history-title' + (isDefaultQ ? ' is-default' : '') + '">' +
              dotHtml +
              '<span class="history-title-text" title="' + escapeHtml(item.question) + '">' + escapeHtml(item.question) + '</span>' +
            '</div>' +
            '<span class="history-result-pill" title="' + escapeHtml(item.result) + '">' + escapeHtml(item.result) + '</span>' +
          '</div>' +
          '<div class="history-bottom mono">' +
            '<span>' + hh + ':' + mm + ' · ' + escapeHtml(item.toolLabel) + (item.detail ? ' · ' + escapeHtml(item.detail) : '') + '</span>' +
            '<div class="history-actions">' +
              outcomeButtons +
              '<button type="button" class="chip-btn history-act-btn" data-act="del" title="删除">×</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('.history-act-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        const id = btn.closest('.history-item').getAttribute('data-id');
        const act = btn.getAttribute('data-act');
        if (act === 'del') Store.removeHistory(id);
        else Store.updateHistoryStatus(id, act);
      });
    });
  }

  function renderOfflineRefs() {
    const { DATA, Sound } = window.ChoiceCalc;
    const quick = document.getElementById('offline-quick-chips');
    const tipBox = document.getElementById('offline-quick-tip');
    quick.innerHTML = DATA.OFFLINE_METHODS.slice(0, 4).map((m, i) =>
      '<button type="button" class="chip-btn xs-btn" data-midx="' + i + '">' + m.title.replace('法', '') + '</button>'
    ).join('');
    quick.querySelectorAll('[data-midx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        const m = DATA.OFFLINE_METHODS[Number(btn.getAttribute('data-midx'))];
        tipBox.textContent = m.title + '：' + m.rule;
      });
    });

    const modalGrid = document.getElementById('offline-modal-grid');
    modalGrid.innerHTML = DATA.OFFLINE_METHODS.map((m) =>
      '<div class="inset-panel offline-card">' +
        '<div class="offline-card-title">' + m.title + '</div>' +
        '<div class="offline-card-rule">' + m.rule + '</div>' +
        '<div class="offline-card-scene mono">适用：' + m.scene + '</div>' +
      '</div>'
    ).join('');
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2200);
  }

  function burstConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;
    const theme = document.documentElement.getAttribute('data-theme');
    const colors = theme === 'vfd'
      ? ['#2df5d6', '#ff9e2c', '#2095f3', '#ffffff']
      : ['#ff4f17', '#257a4f', '#1c1c1e', '#d98a16'];

    const parts = Array.from({ length: 28 }, () => ({
      x: w * (0.3 + Math.random() * 0.4),
      y: h * 0.35,
      vx: (Math.random() - 0.5) * 9,
      vy: -Math.random() * 8 - 3,
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1
    }));

    function frame() {
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      parts.forEach((p) => {
        if (p.life <= 0) return;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28;
        p.life -= 0.022;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.7);
      });
      ctx.globalAlpha = 1;
      if (alive) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    }
    requestAnimationFrame(frame);
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (location.protocol !== 'https:' && !isLocal) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let updateNotified = false;
    const elUpdateBtn = document.getElementById('btn-app-update');

    if (elUpdateBtn) {
      elUpdateBtn.addEventListener('click', () => {
        window.ChoiceCalc.Sound.click();
        window.location.reload();
      });
    }

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || updateNotified) return;
      updateNotified = true;
      if (elUpdateBtn) elUpdateBtn.classList.remove('hidden');
      toast('新版本已就绪，点击右上角「更新」刷新');
    });

    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          reg.update().catch(() => {});
        }
      });
    }).catch(() => {});
  }

  window.ChoiceCalc.App = {
    toast,
    burstConfetti,
    switchTab,
    applyTheme,

    init() {
      const { Store, Sound } = window.ChoiceCalc;

      // Tab buttons (desktop rail & mobile dock)
      document.querySelectorAll('.tab-btn, .dock-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.click();
          switchTab(btn.getAttribute('data-tab'));
        });
      });

      // Theme override cycle: 自动 -> 暗黑荧光 -> 工业仪器 -> 自动
      document.getElementById('btn-theme-mode').addEventListener('click', () => {
        Sound.click();
        const cur = Store.getState().themeMode;
        const next = cur === 'auto' ? 'vfd' : (cur === 'vfd' ? 'te' : 'auto');
        Store.setThemeMode(next);
        applyTheme();
        const label = next === 'auto' ? '自动（电脑荧光 / 手机仪器）' : (next === 'vfd' ? '固定千禧暗黑荧光' : '固定实体工业仪器');
        toast('外观：' + label);
      });

      // Sound toggle
      const elSoundBtn = document.getElementById('btn-sound');
      const elSoundLabel = document.getElementById('sound-label');
      function syncSound() {
        const on = Store.getState().soundEnabled;
        elSoundBtn.setAttribute('aria-pressed', String(on));
        elSoundBtn.classList.toggle('is-active', on);
        elSoundLabel.textContent = on ? '音效' : '静音';
      }
      elSoundBtn.addEventListener('click', () => {
        const next = !Store.getState().soundEnabled;
        Store.setSoundEnabled(next);
        syncSound();
        if (next) Sound.click();
        toast(next ? '音效已开启' : '音效已静音');
      });
      syncSound();

      // Offline modal
      const elModal = document.getElementById('offline-modal');
      function openModal() { Sound.click(); elModal.classList.remove('hidden'); }
      function closeModal() { elModal.classList.add('hidden'); }
      document.getElementById('btn-open-offline').addEventListener('click', openModal);
      document.getElementById('btn-open-offline-2').addEventListener('click', openModal);
      document.getElementById('btn-close-offline').addEventListener('click', () => { Sound.click(); closeModal(); });
      elModal.addEventListener('click', (e) => { if (e.target === elModal) closeModal(); });

      // Mobile History Drawer
      const elDrawer = document.getElementById('history-drawer');
      const elBackdrop = document.getElementById('history-backdrop');
      function openDrawer() {
        Sound.click();
        elDrawer.classList.add('is-open');
        elBackdrop.classList.add('is-open');
      }
      function closeDrawer() {
        elDrawer.classList.remove('is-open');
        elBackdrop.classList.remove('is-open');
      }
      document.getElementById('btn-open-history').addEventListener('click', openDrawer);
      document.getElementById('btn-close-history').addEventListener('click', () => { Sound.click(); closeDrawer(); });
      elBackdrop.addEventListener('click', closeDrawer);

      // History filters & clear
      document.querySelectorAll('#history-filters [data-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.click();
          historyFilter = btn.getAttribute('data-filter');
          document.querySelectorAll('#history-filters [data-filter]').forEach((b) => {
            b.classList.toggle('is-active', b === btn);
          });
          renderTelemetry();
        });
      });

      document.getElementById('btn-clear-history').addEventListener('click', () => {
        Sound.click();
        if (!Store.getState().history.length) return;
        Store.clearHistory();
        toast('决策日志已清空');
      });

      // Keyboard shortcuts (1-6 tabs, Esc close overlay)
      document.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        if (e.key === 'Escape') {
          closeModal();
          closeDrawer();
          return;
        }
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < TAB_ORDER.length) {
          Sound.click();
          switchTab(TAB_ORDER[idx]);
        }
      });

      // Viewport breakpoint listener for AUTO theme switch
      if (DESKTOP_MQ.addEventListener) {
        DESKTOP_MQ.addEventListener('change', applyTheme);
      } else if (DESKTOP_MQ.addListener) {
        DESKTOP_MQ.addListener(applyTheme);
      }

      // Hash routing support for iOS Shortcuts deep-links (#time, #coin, ...)
      window.addEventListener('hashchange', () => {
        const h = (window.location.hash || '').replace('#', '').trim();
        if (TAB_ORDER.includes(h)) switchTab(h, false);
      });

      Store.subscribe((_, reason) => {
        if (reason === 'history') renderTelemetry();
      });

      // Initialize all 5 modules
      window.ChoiceCalc.TimeOracle.init();
      window.ChoiceCalc.CoinFlip.init();
      window.ChoiceCalc.Wheel.init();
      window.ChoiceCalc.Arena.init();
      window.ChoiceCalc.OracleBook.init();

      renderOfflineRefs();
      renderTelemetry();

      const initialHash = (window.location.hash || '').replace('#', '').trim();
      switchTab(TAB_ORDER.includes(initialHash) ? initialHash : 'time', false);
      initServiceWorker();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.ChoiceCalc.App.init());
  } else {
    window.ChoiceCalc.App.init();
  }
})();
