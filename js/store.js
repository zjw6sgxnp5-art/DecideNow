window.ChoiceCalc = window.ChoiceCalc || {};

(function () {
  const PREFIX = 'choice_calc_v2_';
  const memoryFallback = {};
  const listeners = new Set();

  function safeGet(key, fallback) {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return Object.prototype.hasOwnProperty.call(memoryFallback, key)
        ? memoryFallback[key]
        : fallback;
    }
  }

  function safeSet(key, value) {
    memoryFallback[key] = value;
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (_) {
      // Ignore quota / privacy mode failures
    }
  }

  const DEFAULT_FAVS = [
    { id: 'fav_read', question: '今晚看不看书', a: '看书', b: '休息' },
    { id: 'fav_gym', question: '要不要运动', a: '去动一下', b: '躺平' }
  ];

  const state = {
    themeMode: safeGet('themeMode', 'auto'), // 'auto' | 'vfd' | 'te'
    soundEnabled: safeGet('soundEnabled', true),
    blindMode: safeGet('blindMode', true),
    history: safeGet('history', []),
    favorites: safeGet('favorites', DEFAULT_FAVS),
    customWheel: safeGet('customWheel', null),
    wheelCustom: safeGet('wheelCustom', null),
    wheelTemplateId: safeGet('wheelTemplateId', 'eat'),
    coinTrail: safeGet('coinTrail', []),
    oracleTray: safeGet('oracleTray', [])
  };

  function emit(reason) {
    listeners.forEach((fn) => {
      try { fn(state, reason); } catch (_) {}
    });
  }

  window.ChoiceCalc.Store = {
    getState() { return state; },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    setThemeMode(mode) {
      if (!['auto', 'vfd', 'te'].includes(mode)) return;
      state.themeMode = mode;
      safeSet('themeMode', mode);
      emit('theme');
    },

    setSoundEnabled(enabled) {
      state.soundEnabled = Boolean(enabled);
      safeSet('soundEnabled', state.soundEnabled);
      emit('sound');
    },

    setBlindMode(enabled) {
      state.blindMode = Boolean(enabled);
      safeSet('blindMode', state.blindMode);
      emit('blind');
    },

    addHistory(entry) {
      const item = {
        id: 'h_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        tool: entry.tool || 'time',
        toolLabel: entry.toolLabel || '决策',
        question: (entry.question || '').trim() || '未命名纠结',
        result: String(entry.result || ''),
        detail: String(entry.detail || ''),
        timestamp: Date.now(),
        status: entry.status || 'pending',
        trackOutcome: entry.trackOutcome !== false
      };
      state.history.unshift(item);
      if (state.history.length > 100) state.history = state.history.slice(0, 100);
      safeSet('history', state.history);
      emit('history');
      return item;
    },

    updateHistoryStatus(id, status) {
      const target = state.history.find((h) => h.id === id);
      if (!target) return null;
      target.status = status;
      safeSet('history', state.history);
      emit('history');
      return target;
    },

    removeHistory(id) {
      state.history = state.history.filter((h) => h.id !== id);
      safeSet('history', state.history);
      emit('history');
    },

    clearHistory() {
      state.history = [];
      safeSet('history', state.history);
      emit('history');
    },

    getStats() {
      const total = state.history.length;
      const followed = state.history.filter((h) => h.status === 'followed').length;
      const regretted = state.history.filter((h) => h.status === 'regretted').length;
      const decided = followed + regretted;
      return {
        total,
        followed,
        regretted,
        decided,
        pending: total - decided,
        followPct: decided ? Math.round((followed / decided) * 100) : 0,
        regretPct: decided ? Math.round((regretted / decided) * 100) : 0
      };
    },

    addFavorite(question, a, b, quad) {
      const q = (question || '').trim();
      let item;
      if (Array.isArray(quad) && quad.length === 4) {
        const cleanQuad = quad.map((v, i) => (v || '').trim() || ('方案' + ['一', '二', '三', '四'][i]));
        item = {
          id: 'fav_' + Date.now(),
          mode: 'quadrant',
          question: q || (cleanQuad.slice(0, 2).join(' / ') + '…'),
          quad: cleanQuad
        };
      } else {
        const oa = (a || '做').trim();
        const ob = (b || '不做').trim();
        if (!q && oa === '做' && ob === '不做') return null;
        item = {
          id: 'fav_' + Date.now(),
          mode: 'ab',
          question: q || (oa + ' / ' + ob),
          a: oa,
          b: ob
        };
      }
      state.favorites.unshift(item);
      if (state.favorites.length > 8) state.favorites = state.favorites.slice(0, 8);
      safeSet('favorites', state.favorites);
      emit('favorites');
      return item;
    },

    removeFavorite(id) {
      state.favorites = state.favorites.filter((f) => f.id !== id);
      safeSet('favorites', state.favorites);
      emit('favorites');
    },

    saveCustomWheel(items) {
      state.customWheel = items;
      safeSet('customWheel', items);
    },

    saveWheelCustom(items) {
      state.wheelCustom = items;
      safeSet('wheelCustom', items);
    },

    saveWheelTemplateId(id) {
      state.wheelTemplateId = id;
      safeSet('wheelTemplateId', id);
    },

    saveCoinTrail(trail) {
      state.coinTrail = trail.slice(0, 14);
      safeSet('coinTrail', state.coinTrail);
    },

    saveOracleTray(tray) {
      state.oracleTray = Array.isArray(tray) ? tray.slice(0, 4) : [];
      safeSet('oracleTray', state.oracleTray);
    }
  };
})();
