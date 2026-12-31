window.ChoiceCalc = window.ChoiceCalc || {};

window.ChoiceCalc.Arena = {
  loadExternalRoster() {},

  init() {
    const { DATA, Store, Sound, App } = window.ChoiceCalc;

    const elSetup = document.getElementById('arena-setup');
    const elMatch = document.getElementById('arena-match');
    const elChampion = document.getElementById('arena-champion');
    const elPill = document.getElementById('arena-status-pill');
    const elImports = document.getElementById('arena-quick-imports');
    const elTitle = document.getElementById('arena-title');
    const elClearBtn = document.getElementById('btn-arena-clear');
    const elTextarea = document.getElementById('arena-textarea');
    const elRosterCount = document.getElementById('arena-roster-count');
    const elRoundLabel = document.getElementById('arena-round-label');
    const elMatchLabel = document.getElementById('arena-match-label');
    const elBars = document.getElementById('arena-progress-bars');
    const elBye = document.getElementById('arena-bye-note');
    const elCardA = document.getElementById('arena-card-a');
    const elCardB = document.getElementById('arena-card-b');
    const elNameA = document.getElementById('arena-name-a');
    const elNameB = document.getElementById('arena-name-b');
    const elRandomBtn = document.getElementById('btn-arena-random');
    const elUndoBtn = document.getElementById('btn-arena-undo');
    const elBracketChips = document.getElementById('arena-bracket-chips');
    const elChampName = document.getElementById('arena-champ-name');
    const elChampMeta = document.getElementById('arena-champ-meta');
    const elMatchLog = document.getElementById('arena-match-log');
    const elFeedback = document.getElementById('arena-feedback-bar');
    const elFeedbackMeta = document.getElementById('arena-feedback-meta');
    const elFeedbackResult = document.getElementById('arena-feedback-result');

    const PRESET_CARDS = [
      { id: 'eat', title: '午饭决战', sub: '拉面 · 烧腊 · 牛肉面…' },
      { id: 'work', title: '先攻哪件', sub: '消息 · 方案 · BUG…' },
      { id: 'afterwork', title: '周末安排', sub: '散步 · 电影 · 躺平…' },
      { id: 'drink', title: '下午茶杯', sub: '美式 · 拿铁 · 果茶…' }
    ];

    let initialRoster = [];
    let tournamentTitle = '';
    let currentRound = [];
    let nextRound = [];
    let roundNum = 1;
    let matchIdx = 0;
    let totalMatchesInRound = 0;
    let matchHistory = [];
    let undoStack = [];
    let lastArenaHistoryId = null;
    let isAnimating = false;

    function getParsedLines() {
      const lines = elTextarea.value.split('\n').map((s) => s.trim()).filter(Boolean);
      return [...new Set(lines)].slice(0, 16);
    }

    function updateRosterCount() {
      const list = getParsedLines();
      if (list.length < 3) {
        elRosterCount.textContent = list.length + ' 项（需 ≥3）';
      } else {
        elRosterCount.textContent = list.length + ' 项 · 共 ' + (list.length - 1) + ' 场';
      }
    }

    elImports.innerHTML = PRESET_CARDS.map((p) =>
      '<button type="button" class="arena-tpl-card" data-tid="' + p.id + '">' +
        '<span class="arena-tpl-title">' + p.title + '</span>' +
        '<span class="arena-tpl-sub">' + p.sub + '</span>' +
      '</button>'
    ).join('');

    elImports.querySelectorAll('[data-tid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        const tid = btn.getAttribute('data-tid');
        const preset = PRESET_CARDS.find((p) => p.id === tid);
        const tpl = DATA.WHEEL_TEMPLATES.find((t) => t.id === tid);
        if (!tpl || !preset) return;
        const names = tpl.items.map((it) => it.name);
        elTextarea.value = names.join('\n');
        elTitle.value = preset.title;
        elImports.querySelectorAll('[data-tid]').forEach((b) => b.classList.toggle('is-active', b === btn));
        updateRosterCount();
        App.toast('已填入「' + preset.title + '」，可增删修改后点「开启淘汰赛」');
      });
    });

    elClearBtn.addEventListener('click', () => {
      Sound.click();
      elTextarea.value = '';
      elTitle.value = '';
      elImports.querySelectorAll('[data-tid]').forEach((b) => b.classList.remove('is-active'));
      updateRosterCount();
      elTextarea.focus();
    });

    function shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    function showView(name) {
      elSetup.classList.toggle('hidden', name !== 'setup');
      elMatch.classList.toggle('hidden', name !== 'match');
      elChampion.classList.toggle('hidden', name !== 'champion');
    }

    function renderBracket() {
      if (!nextRound.length) {
        elBracketChips.innerHTML = '<span class="trail-empty">本轮尚无晋级选手</span>';
        return;
      }
      elBracketChips.innerHTML = nextRound.map((name) =>
        '<span class="bracket-chip">' + escapeHtml(name) + '</span>'
      ).join('');
    }

    function startTournament(list, titleOverride) {
      isAnimating = false;
      initialRoster = list.slice(0, 16);
      tournamentTitle = typeof titleOverride === 'string' ? titleOverride.trim() : elTitle.value.trim();
      currentRound = shuffle(initialRoster);
      nextRound = [];
      roundNum = 1;
      matchIdx = 0;
      matchHistory = [];
      undoStack = [];
      lastArenaHistoryId = null;
      elFeedback.classList.add('hidden');
      elUndoBtn.disabled = true;
      prepareRound();
      showView('match');
    }

    function prepareRound() {
      elBye.classList.add('hidden');
      if (currentRound.length % 2 === 1) {
        const byeItem = currentRound.pop();
        nextRound.push(byeItem);
        elBye.textContent = '轮空直通：' + byeItem;
        elBye.classList.remove('hidden');
      }
      totalMatchesInRound = Math.floor(currentRound.length / 2);
      matchIdx = 0;
      renderBracket();
      renderMatch();
    }

    function clearCardStates() {
      [elCardA, elCardB].forEach((c) => {
        c.disabled = false;
        c.classList.remove('is-win', 'is-ko', 'is-judge-flash', 'is-entering');
      });
      elRandomBtn.disabled = false;
    }

    function renderMatch() {
      clearCardStates();
      const a = currentRound[matchIdx * 2];
      const b = currentRound[matchIdx * 2 + 1];
      elPill.textContent = '第 ' + roundNum + ' 轮 · ' + (matchIdx + 1) + '/' + totalMatchesInRound;
      elRoundLabel.textContent = '第 ' + roundNum + ' 轮';
      elMatchLabel.textContent = '第 ' + (matchIdx + 1) + ' / ' + totalMatchesInRound + ' 场';
      elNameA.textContent = a;
      elNameB.textContent = b;

      void elCardA.offsetWidth;
      elCardA.classList.add('is-entering');
      elCardB.classList.add('is-entering');

      const filled = Math.round(((matchIdx + 1) / Math.max(1, totalMatchesInRound)) * 12);
      elBars.innerHTML = Array.from({ length: 12 }, (_, i) =>
        '<span class="seg ' + (i < filled ? 'on-ok' : '') + '"></span>'
      ).join('');
    }

    function advanceWithAnimation(side, byRandom) {
      if (isAnimating) return;
      isAnimating = true;
      elCardA.disabled = true;
      elCardB.disabled = true;
      elRandomBtn.disabled = true;

      undoStack.push({
        currentRound: currentRound.slice(),
        nextRound: nextRound.slice(),
        roundNum,
        matchIdx,
        totalMatchesInRound,
        matchHistory: matchHistory.slice(),
        byeText: elBye.textContent,
        byeHidden: elBye.classList.contains('hidden')
      });
      elUndoBtn.disabled = false;

      const winCard = side === 'a' ? elCardA : elCardB;
      const loseCard = side === 'a' ? elCardB : elCardA;
      winCard.classList.remove('is-judge-flash');
      loseCard.classList.remove('is-judge-flash');
      winCard.classList.add('is-win');
      loseCard.classList.add('is-ko');
      Sound.reveal();

      const a = currentRound[matchIdx * 2];
      const b = currentRound[matchIdx * 2 + 1];
      const winner = side === 'a' ? a : b;
      const loser = side === 'a' ? b : a;
      matchHistory.push('第 ' + roundNum + ' 轮：' + winner + ' 胜 ' + loser + (byRandom ? '（随机）' : ''));
      nextRound.push(winner);
      renderBracket();

      setTimeout(() => {
        isAnimating = false;
        matchIdx += 1;
        if (matchIdx >= totalMatchesInRound) {
          if (nextRound.length === 1) {
            finishTournament(nextRound[0]);
          } else {
            currentRound = shuffle(nextRound);
            nextRound = [];
            roundNum += 1;
            prepareRound();
          }
        } else {
          renderMatch();
        }
      }, 420);
    }

    function runRandomJudge() {
      if (isAnimating) return;
      isAnimating = true;
      elCardA.disabled = true;
      elCardB.disabled = true;
      elRandomBtn.disabled = true;

      const finalSide = Math.random() < 0.5 ? 'a' : 'b';
      let steps = 0;
      const totalSteps = 7;
      let cursor = 'a';

      const timer = setInterval(() => {
        Sound.tick();
        elCardA.classList.toggle('is-judge-flash', cursor === 'a');
        elCardB.classList.toggle('is-judge-flash', cursor === 'b');
        cursor = cursor === 'a' ? 'b' : 'a';
        steps += 1;
        if (steps >= totalSteps) {
          clearInterval(timer);
          isAnimating = false;
          advanceWithAnimation(finalSide, true);
        }
      }, 85);
    }

    function undoLastMatch() {
      if (isAnimating || !undoStack.length) return;
      Sound.click();
      const snap = undoStack.pop();
      currentRound = snap.currentRound;
      nextRound = snap.nextRound;
      roundNum = snap.roundNum;
      matchIdx = snap.matchIdx;
      totalMatchesInRound = snap.totalMatchesInRound;
      matchHistory = snap.matchHistory;
      elBye.textContent = snap.byeText;
      elBye.classList.toggle('hidden', snap.byeHidden);
      elUndoBtn.disabled = undoStack.length === 0;
      renderBracket();
      renderMatch();
    }

    function finishTournament(champ) {
      Sound.chime();
      elPill.textContent = '已决出冠军';
      elChampName.textContent = champ;
      elChampMeta.textContent = (tournamentTitle ? tournamentTitle + ' · ' : '') + initialRoster.length + ' 选 1 · 历经 ' + matchHistory.length + ' 场';
      elMatchLog.innerHTML = matchHistory.map((line) => '<div class="mono">' + escapeHtml(line) + '</div>').join('');
      showView('champion');

      const entry = Store.addHistory({
        tool: 'arena',
        toolLabel: '直觉擂台',
        question: tournamentTitle || (initialRoster.length + ' 项淘汰赛'),
        result: champ,
        detail: matchHistory.length + ' 场胜出'
      });
      lastArenaHistoryId = entry.id;
      elFeedbackMeta.textContent = (tournamentTitle ? tournamentTitle + ' · ' : '') + matchHistory.length + ' 场胜出';
      elFeedbackResult.textContent = champ;
      elFeedback.classList.remove('hidden', 'is-pop');
      void elFeedback.offsetWidth;
      elFeedback.classList.add('is-pop');
      App.burstConfetti();
    }

    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[c]);
    }

    elTextarea.addEventListener('input', updateRosterCount);

    document.getElementById('btn-arena-start').addEventListener('click', () => {
      const list = getParsedLines();
      if (list.length < 3) {
        App.toast('至少输入 3 个不同的候选选项');
        return;
      }
      Sound.click();
      startTournament(list);
    });

    document.getElementById('btn-arena-quick-abcd').addEventListener('click', () => {
      Sound.click();
      startTournament(['甲', '乙', '丙', '丁'], '四项盲开');
    });

    elCardA.addEventListener('click', () => advanceWithAnimation('a', false));
    elCardB.addEventListener('click', () => advanceWithAnimation('b', false));
    elRandomBtn.addEventListener('click', runRandomJudge);
    elUndoBtn.addEventListener('click', undoLastMatch);

    document.getElementById('btn-arena-abort').addEventListener('click', () => {
      Sound.click();
      isAnimating = false;
      elPill.textContent = '待开赛';
      showView('setup');
    });

    document.getElementById('btn-arena-replay').addEventListener('click', () => {
      Sound.click();
      startTournament(initialRoster, tournamentTitle);
    });

    document.getElementById('btn-arena-new').addEventListener('click', () => {
      Sound.click();
      elFeedback.classList.add('hidden');
      elPill.textContent = '待开赛';
      showView('setup');
    });

    document.getElementById('arena-mark-follow').addEventListener('click', () => {
      if (!lastArenaHistoryId) return;
      Sound.reveal();
      Store.updateHistoryStatus(lastArenaHistoryId, 'followed');
      elFeedback.classList.add('hidden');
      App.toast('已标记为「听从了」');
    });

    document.getElementById('arena-mark-regret').addEventListener('click', () => {
      if (!lastArenaHistoryId) return;
      Sound.reveal();
      Store.updateHistoryStatus(lastArenaHistoryId, 'regretted');
      elFeedback.classList.add('hidden');
      App.toast('已标记为「反悔改选」—— 心诚率记录 +1');
    });

    // Keyboard ArrowLeft / ArrowRight quick pick, Backspace/Z undo
    document.addEventListener('keydown', (e) => {
      if (elMatch.classList.contains('hidden') || isAnimating) return;
      const panel = elMatch.closest('[data-panel]');
      if (!panel || panel.classList.contains('hidden')) return;
      const tag = (e.target && e.target.tagName) || '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); advanceWithAnimation('a', false); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); advanceWithAnimation('b', false); }
      else if (e.key === 'Backspace' || ((e.key === 'z' || e.key === 'Z') && !e.metaKey && !e.ctrlKey && !e.altKey)) {
        e.preventDefault();
        undoLastMatch();
      }
    });

    window.ChoiceCalc.Arena.loadExternalRoster = function (title, names) {
      if (!Array.isArray(names) || !names.length) return;
      isAnimating = false;
      elFeedback.classList.add('hidden');
      elPill.textContent = '待开赛';
      showView('setup');
      elTitle.value = (title || '').trim();
      elTextarea.value = names.slice(0, 16).join('\n');
      elImports.querySelectorAll('[data-tid]').forEach((b) => b.classList.remove('is-active'));
      updateRosterCount();
    };

    elTextarea.value = '日式拉面\n广式烧腊饭\n牛肉面\n轻食沙拉\n咖喱蛋包饭\n饺子/馄饨';
    updateRosterCount();
  }
};
