window.ChoiceCalc = window.ChoiceCalc || {};

window.ChoiceCalc.TimeOracle = {
  init() {
    const { DATA, Store, Sound, App } = window.ChoiceCalc;

    const elHH = document.getElementById('t-hh');
    const elMM = document.getElementById('t-mm');
    const elSS = document.getElementById('t-ss');
    const elMsHead = document.getElementById('t-ms-head');
    const elMsTail = document.getElementById('t-ms-tail');
    const elVerdictBox = document.getElementById('time-verdict-box');
    const elVerdict = document.getElementById('time-verdict');
    const elExplain = document.getElementById('time-explain');
    const elRuleLabel = document.getElementById('time-rule-label');
    const elStatusLabel = document.getElementById('time-status-label');
    const elRuler = document.getElementById('time-ruler');
    const elBlindBtn = document.getElementById('time-blind-toggle');
    const elBlindLabel = document.getElementById('time-blind-label');
    const elQuestion = document.getElementById('time-question');
    const elOptA = document.getElementById('time-opt-a');
    const elOptB = document.getElementById('time-opt-b');
    const elSwapBtn = document.getElementById('btn-time-swap');
    const elABWrap = document.getElementById('time-ab-inputs');
    const elQuadWrap = document.getElementById('time-quad-inputs');
    const elPresets = document.getElementById('time-presets');
    const elFavs = document.getElementById('time-favs');
    const elFeedback = document.getElementById('time-feedback-bar');
    const elFeedbackMeta = document.getElementById('time-feedback-meta');
    const elFeedbackResult = document.getElementById('time-feedback-result');
    const elFreeze = document.getElementById('btn-time-freeze');
    const elReset = document.getElementById('btn-time-reset');

    const quadInputs = [
      document.getElementById('time-q0'),
      document.getElementById('time-q1'),
      document.getElementById('time-q2'),
      document.getElementById('time-q3')
    ];

    const RULE_INFO = {
      minute: {
        label: '分钟单双',
        hint: '分钟单数选左，双数选右'
      },
      second: {
        label: '秒数单双',
        hint: '秒数单数选左，双数选右'
      },
      ms: {
        label: '毫秒尾数',
        hint: '3 位毫秒最后一位，单数选左，双数选右'
      },
      quadrant: {
        label: '秒四象限',
        hint: '00–14 / 15–29 / 30–44 / 45–59 对应四项'
      }
    };

    let rule = 'minute';
    let frozen = false;
    let lastHistoryId = null;
    let lastMinuteFreezeKey = null;

    // Build 24-segment ruler
    elRuler.innerHTML = Array.from({ length: 24 }, () => '<span></span>').join('');
    const rulerSpans = elRuler.children;

    function unfreeze() {
      frozen = false;
      lastMinuteFreezeKey = null;
      elVerdictBox.classList.remove('is-locked');
      elFeedback.classList.add('hidden');
      elStatusLabel.textContent = '待定格';
      elExplain.textContent = RULE_INFO[rule].hint;
      renderLive(new Date());
    }

    function swapAB() {
      Sound.click();
      const tmp = elOptA.value;
      elOptA.value = elOptB.value;
      elOptB.value = tmp;
      if (frozen) unfreeze();
      else if (!Store.getState().blindMode) renderLive(new Date());
      App.toast('已互换：单数「' + (elOptA.value.trim() || '做') + '」⇄ 双数「' + (elOptB.value.trim() || '不做') + '」');
    }

    elSwapBtn.addEventListener('click', swapAB);

    // Build lightweight preset chips (clicking an already-active preset swaps A <-> B!)
    elPresets.innerHTML = DATA.TIME_PRESETS.map(
      (p) => '<button type="button" class="chip-btn preset-btn" data-a="' + p.a + '" data-b="' + p.b + '">' + p.label + '</button>'
    ).join('');

    elPresets.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        const a = btn.getAttribute('data-a');
        const b = btn.getAttribute('data-b');
        const curA = elOptA.value.trim();
        const curB = elOptB.value.trim();
        if (rule === 'quadrant') setRule('minute');

        if (curA === a && curB === b) {
          elOptA.value = b;
          elOptB.value = a;
          App.toast('已互换：单数「' + b + '」/ 双数「' + a + '」');
        } else {
          elOptA.value = a;
          elOptB.value = b;
          App.toast('已填入：' + a + ' / ' + b + '（再点可互换）');
        }
        if (frozen) unfreeze();
        else if (!Store.getState().blindMode) renderLive(new Date());
      });
    });

    function pad2(n) { return String(n).padStart(2, '0'); }
    function pad3(n) { return String(n).padStart(3, '0'); }

    function highlightDecider() {
      [elHH, elMM, elSS, elMsTail].forEach((el) => el.classList.remove('is-decider'));
      if (rule === 'minute') elMM.classList.add('is-decider');
      else if (rule === 'second' || rule === 'quadrant') elSS.classList.add('is-decider');
      else if (rule === 'ms') elMsTail.classList.add('is-decider');
    }

    function setRule(nextRule) {
      rule = nextRule;
      frozen = false;
      lastMinuteFreezeKey = null;
      elVerdictBox.classList.remove('is-locked');
      elFeedback.classList.add('hidden');
      document.querySelectorAll('.rule-btn').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-rule') === rule);
      });
      const isQuad = rule === 'quadrant';
      elABWrap.classList.toggle('hidden', isQuad);
      elQuadWrap.classList.toggle('hidden', !isQuad);

      elRuleLabel.textContent = RULE_INFO[rule].label;
      elStatusLabel.textContent = '待定格';
      elVerdict.textContent = Store.getState().blindMode ? '盲定遮罩' : '直接定格';
      elExplain.textContent = RULE_INFO[rule].hint;
      highlightDecider();
      renderLive(new Date());
    }

    function renderBlindState() {
      const blind = Store.getState().blindMode;
      elBlindBtn.classList.toggle('is-active', blind);
      elBlindLabel.textContent = blind ? '盲定开' : '盲定关';
    }

    function paintRuler(count) {
      for (let i = 0; i < rulerSpans.length; i++) {
        rulerSpans[i].classList.toggle('on', i < count);
      }
    }

    function evaluate(now) {
      const hh = pad2(now.getHours());
      const mm = pad2(now.getMinutes());
      const ss = pad2(now.getSeconds());
      const ms = now.getMilliseconds();
      const msStr = pad3(ms);
      const msHead = msStr.slice(0, 2);
      const msTail = msStr.slice(2, 3);

      const a = elOptA.value.trim() || '做';
      const b = elOptB.value.trim() || '不做';

      if (rule === 'minute') {
        const odd = now.getMinutes() % 2 === 1;
        return {
          hh, mm, ss, msHead, msTail,
          verdict: odd ? a : b,
          detail: hh + ':' + mm + ':' + ss + ' — 分钟 ' + mm + (odd ? '（单数）' : '（双数）'),
          shortDetail: mm + '分' + (odd ? '单' : '双')
        };
      }
      if (rule === 'second') {
        const odd = now.getSeconds() % 2 === 1;
        return {
          hh, mm, ss, msHead, msTail,
          verdict: odd ? a : b,
          detail: hh + ':' + mm + ':' + ss + ' — 秒数 ' + ss + (odd ? '（单数）' : '（双数）'),
          shortDetail: ss + '秒' + (odd ? '单' : '双')
        };
      }
      if (rule === 'ms') {
        const odd = ms % 2 === 1;
        return {
          hh, mm, ss, msHead, msTail,
          verdict: odd ? a : b,
          detail: hh + ':' + mm + ':' + ss + '.' + msStr + ' — 毫秒尾数 ' + msTail + (odd ? '（单数）' : '（双数）'),
          shortDetail: '毫秒' + msTail + (odd ? '单' : '双')
        };
      }
      const qIdx = Math.floor(now.getSeconds() / 15);
      const qLabel = ['00–14秒', '15–29秒', '30–44秒', '45–59秒'][qIdx];
      const qVal = quadInputs[qIdx].value.trim() || ('方案' + ['一', '二', '三', '四'][qIdx]);
      return {
        hh, mm, ss, msHead, msTail,
        verdict: qVal,
        detail: hh + ':' + mm + ':' + ss + ' — 落入第 ' + (qIdx + 1) + ' 象限（' + qLabel + '）',
        shortDetail: '第' + (qIdx + 1) + '象限'
      };
    }

    function renderLive(now) {
      if (frozen) return;
      const blind = Store.getState().blindMode;
      if (blind) {
        elHH.textContent = '??';
        elMM.textContent = '??';
        elSS.textContent = '??';
        elMsHead.textContent = '??';
        elMsTail.textContent = '?';
        const sweep = (Math.floor(now.getTime() / 120) % 24) + 1;
        paintRuler(sweep);
        elVerdict.textContent = '盲定遮罩';
      } else {
        const res = evaluate(now);
        elHH.textContent = res.hh;
        elMM.textContent = res.mm;
        elSS.textContent = res.ss;
        elMsHead.textContent = res.msHead;
        elMsTail.textContent = res.msTail;
        paintRuler(Math.max(1, Math.ceil(((now.getSeconds() + 1) / 60) * 24)));
        elVerdict.textContent = res.verdict;
      }
    }

    function renderFavorites() {
      const favs = Store.getState().favorites;
      if (!favs.length) {
        elFavs.innerHTML = '';
        return;
      }
      elFavs.innerHTML = favs.map((f) =>
        '<span class="chip-btn fav-chip" data-id="' + f.id + '" title="点击带入：' + escapeHtml(f.question) + '">' +
        '<span class="fav-label">' + escapeHtml(f.question) + '</span>' +
        '<span class="fav-del" data-del="' + f.id + '" title="删除">×</span>' +
        '</span>'
      ).join('');

      elFavs.querySelectorAll('.fav-chip').forEach((chip) => {
        chip.addEventListener('click', (e) => {
          const delId = e.target.getAttribute('data-del');
          if (delId) {
            e.stopPropagation();
            Sound.click();
            Store.removeFavorite(delId);
            return;
          }
          const id = chip.getAttribute('data-id');
          const found = Store.getState().favorites.find((f) => f.id === id);
          if (!found) return;
          Sound.click();
          if (found.mode === 'quadrant' && Array.isArray(found.quad) && found.quad.length === 4) {
            setRule('quadrant');
            elQuestion.value = found.question;
            found.quad.forEach((v, i) => { if (quadInputs[i]) quadInputs[i].value = v; });
          } else {
            if (rule === 'quadrant') setRule('minute');
            elQuestion.value = found.question;
            elOptA.value = found.a;
            elOptB.value = found.b;
          }
          if (frozen) unfreeze();
          App.toast('已带入常用纠结：' + found.question);
        });
      });
    }

    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[c]);
    }

    document.querySelectorAll('.rule-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        setRule(btn.getAttribute('data-rule'));
      });
    });

    elBlindBtn.addEventListener('click', () => {
      Sound.click();
      Store.setBlindMode(!Store.getState().blindMode);
      renderBlindState();
      unfreeze();
    });

    document.getElementById('time-save-fav').addEventListener('click', () => {
      Sound.click();
      let added;
      if (rule === 'quadrant') {
        const quadVals = quadInputs.map((el, i) => el.value.trim() || ('方案' + ['一', '二', '三', '四'][i]));
        added = Store.addFavorite(elQuestion.value, '', '', quadVals);
      } else {
        added = Store.addFavorite(elQuestion.value, elOptA.value, elOptB.value);
      }
      if (added) {
        App.toast('已存入常用纠结：' + added.question);
      } else {
        App.toast('先写个纠结名称或修改选项再收藏');
      }
    });

    function freezeNow() {
      const now = new Date();
      const qText = elQuestion.value.trim();
      const minuteKey = now.getFullYear() + '-' + now.getMonth() + '-' + now.getDate() + '-' + now.getHours() + '-' + now.getMinutes() + '|' + qText + '|' + elOptA.value.trim() + '|' + elOptB.value.trim();

      if (rule === 'minute' && frozen && lastMinuteFreezeKey === minuteKey) {
        Sound.click();
        elFeedback.classList.remove('hidden', 'is-pop');
        void elFeedback.offsetWidth;
        elFeedback.classList.add('is-pop');
        App.toast('同一分钟内结果不变，可切「秒数单双」或「毫秒尾数」');
        return;
      }

      const res = evaluate(now);
      frozen = true;
      lastMinuteFreezeKey = rule === 'minute' ? minuteKey : null;
      Sound.shutter();

      elHH.textContent = res.hh;
      elMM.textContent = res.mm;
      elSS.textContent = res.ss;
      elMsHead.textContent = res.msHead;
      elMsTail.textContent = res.msTail;
      paintRuler(Math.max(1, Math.ceil(((now.getSeconds() + 1) / 60) * 24)));
      elVerdictBox.classList.add('is-locked');
      elVerdict.textContent = res.verdict;
      elStatusLabel.textContent = '已定格 · ' + res.shortDetail;
      elExplain.textContent = res.detail;

      const entry = Store.addHistory({
        tool: 'time',
        toolLabel: '时光天意',
        question: qText || '未命名纠结',
        result: res.verdict,
        detail: res.shortDetail
      });
      lastHistoryId = entry.id;

      elFeedbackMeta.textContent = (qText ? qText + ' · ' : '') + res.shortDetail;
      elFeedbackResult.textContent = res.verdict;
      elFeedback.classList.remove('hidden', 'is-pop');
      void elFeedback.offsetWidth;
      elFeedback.classList.add('is-pop');
      App.burstConfetti();
    }

    elFreeze.addEventListener('click', freezeNow);

    [elQuestion, elOptA, elOptB, ...quadInputs].forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          freezeNow();
        }
      });
    });

    elReset.addEventListener('click', () => {
      Sound.click();
      unfreeze();
    });

    document.getElementById('time-mark-follow').addEventListener('click', () => {
      if (!lastHistoryId) return;
      Sound.reveal();
      Store.updateHistoryStatus(lastHistoryId, 'followed');
      elFeedback.classList.add('hidden');
      App.toast('已标记为「听从了」，决策仪表盘已更新');
    });

    document.getElementById('time-mark-regret').addEventListener('click', () => {
      if (!lastHistoryId) return;
      Sound.reveal();
      Store.updateHistoryStatus(lastHistoryId, 'regretted');
      elFeedback.classList.add('hidden');
      App.toast('已标记为「反悔改选」—— 心诚率记录 +1');
    });

    Store.subscribe((_, reason) => {
      if (reason === 'favorites') renderFavorites();
      if (reason === 'blind') renderBlindState();
    });

    highlightDecider();
    renderBlindState();
    renderFavorites();
    renderLive(new Date());
    setInterval(() => renderLive(new Date()), 65);
  }
};
