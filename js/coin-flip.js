window.ChoiceCalc = window.ChoiceCalc || {};

window.ChoiceCalc.CoinFlip = {
  init() {
    const { DATA, Store, Sound, App } = window.ChoiceCalc;

    const elStage = document.getElementById('coin-click-area');
    const elMover = document.getElementById('coin-mover');
    const elCoin = document.getElementById('coin-3d');
    const elShadow = document.getElementById('coin-shadow');
    const elRipple = document.getElementById('coin-ripple');
    const elStatusCard = document.getElementById('coin-status-card');
    const elResultMeta = document.getElementById('coin-result-meta');
    const elStatus = document.getElementById('coin-status');
    const elQuestion = document.getElementById('coin-question');
    const elHeads = document.getElementById('coin-heads-input');
    const elTails = document.getElementById('coin-tails-input');
    const elSwapBtn = document.getElementById('btn-coin-swap');
    const elPresets = document.getElementById('coin-presets');
    const elFrontLabel = document.getElementById('coin-front-label');
    const elBackLabel = document.getElementById('coin-back-label');
    const elSlider = document.getElementById('coin-slider');
    const elProbVal = document.getElementById('coin-prob-val');
    const elProbBadge = document.getElementById('coin-prob-badge');
    const elResetProb = document.getElementById('coin-prob-reset');
    const elFlipBtn = document.getElementById('btn-coin-flip');
    const elGutFollow = document.getElementById('coin-gut-follow');
    const elGutRegret = document.getElementById('coin-gut-regret');
    const elGutMsg = document.getElementById('coin-gut-msg');

    const elSeriesScore = document.getElementById('coin-series-score');
    const elDotsH = document.getElementById('coin-dots-h');
    const elDotsT = document.getElementById('coin-dots-t');
    const elSeriesBanner = document.getElementById('coin-series-banner');
    const elSeriesReset = document.getElementById('btn-coin-series-reset');
    const elTrailTally = document.getElementById('coin-trail-tally');
    const elTrailDots = document.getElementById('coin-trail-dots');
    const elTrailClear = document.getElementById('btn-coin-trail-clear');

    let cumulativeX = 0; // degrees (rotateX end-over-end toss)
    let isFlipping = false;
    let lastHistoryId = null;
    let lastOtherOption = '';

    let bestOf = 1; // 1 | 3 | 5
    let scoreH = 0;
    let scoreT = 0;
    let trail = Array.isArray(Store.getState().coinTrail) ? Store.getState().coinTrail.slice() : [];

    function syncLabels() {
      elFrontLabel.textContent = elHeads.value.trim() || '做';
      elBackLabel.textContent = elTails.value.trim() || '不做';
    }

    function syncProb() {
      const p = Number(elSlider.value);
      elProbVal.textContent = p + '%';
      elProbBadge.textContent = p + '% / ' + (100 - p) + '%';
    }

    function renderSeries() {
      if (bestOf === 1) {
        elSeriesScore.classList.add('hidden');
        return;
      }
      elSeriesScore.classList.remove('hidden');
      const need = Math.ceil(bestOf / 2);
      elDotsH.innerHTML = Array.from({ length: need }, (_, i) => '<span class="score-dot' + (i < scoreH ? ' is-lit' : '') + '"></span>').join('');
      elDotsT.innerHTML = Array.from({ length: need }, (_, i) => '<span class="score-dot' + (i < scoreT ? ' is-lit' : '') + '"></span>').join('');
      if (scoreH >= need) elSeriesBanner.textContent = '正面胜出！';
      else if (scoreT >= need) elSeriesBanner.textContent = '反面胜出！';
      else elSeriesBanner.textContent = scoreH + ' : ' + scoreT;
    }

    function renderTrail() {
      const hCount = trail.filter((x) => x === 'H').length;
      const tCount = trail.filter((x) => x === 'T').length;
      elTrailTally.textContent = '正 ' + hCount + ' · 反 ' + tCount;
      if (!trail.length) {
        elTrailDots.innerHTML = '<span class="trail-empty">暂无抛币轨迹</span>';
        return;
      }
      elTrailDots.innerHTML = trail.slice(0, 12).map((x) =>
        '<span class="trail-pill ' + (x === 'H' ? 'is-h' : 'is-t') + '">' + (x === 'H' ? '正' : '反') + '</span>'
      ).join('');
    }

    function triggerRipple() {
      elRipple.classList.remove('is-pulse');
      void elRipple.offsetWidth;
      elRipple.classList.add('is-pulse');
    }

    elSwapBtn.addEventListener('click', () => {
      if (isFlipping) return;
      Sound.click();
      const tmp = elHeads.value;
      elHeads.value = elTails.value;
      elTails.value = tmp;
      syncLabels();
      App.toast('已互换：正面「' + elFrontLabel.textContent + '」⇄ 反面「' + elBackLabel.textContent + '」');
    });

    const coinPresets = DATA.TIME_PRESETS.slice(0, 4);
    elPresets.innerHTML = coinPresets.map(
      (p) => '<button type="button" class="chip-btn preset-btn" data-a="' + p.a + '" data-b="' + p.b + '">' + p.label + '</button>'
    ).join('');

    elPresets.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isFlipping) return;
        Sound.click();
        const a = btn.getAttribute('data-a');
        const b = btn.getAttribute('data-b');
        if (elHeads.value.trim() === a && elTails.value.trim() === b) {
          elHeads.value = b;
          elTails.value = a;
          App.toast('已互换：正面「' + b + '」/ 反面「' + a + '」');
        } else {
          elHeads.value = a;
          elTails.value = b;
          App.toast('已填入：' + a + ' / ' + b);
        }
        syncLabels();
      });
    });

    function clearLandingUI() {
      elStatusCard.classList.add('hidden');
      elStatus.textContent = '—';
      elGutFollow.disabled = true;
      elGutRegret.disabled = true;
      elGutRegret.textContent = '↺ 有点失落';
      elGutMsg.classList.add('hidden');
      elGutMsg.textContent = '';
      elGutMsg.style.color = '';
      lastHistoryId = null;
    }

    document.querySelectorAll('#coin-mode-track [data-best]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isFlipping) return;
        Sound.click();
        bestOf = Number(btn.getAttribute('data-best'));
        scoreH = 0;
        scoreT = 0;
        document.querySelectorAll('#coin-mode-track [data-best]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        renderSeries();
        clearLandingUI();
      });
    });

    elSeriesReset.addEventListener('click', () => {
      Sound.click();
      scoreH = 0;
      scoreT = 0;
      renderSeries();
      clearLandingUI();
    });

    elTrailClear.addEventListener('click', () => {
      Sound.click();
      trail = [];
      Store.saveCoinTrail(trail);
      renderTrail();
    });

    elHeads.addEventListener('input', syncLabels);
    elTails.addEventListener('input', syncLabels);
    elSlider.addEventListener('input', syncProb);

    elResetProb.addEventListener('click', () => {
      Sound.click();
      elSlider.value = 50;
      syncProb();
    });

    function flip() {
      if (isFlipping) return;

      // Auto-reset completed BO3/BO5 series on next toss
      const need = Math.ceil(bestOf / 2);
      if (bestOf > 1 && (scoreH >= need || scoreT >= need)) {
        scoreH = 0;
        scoreT = 0;
        renderSeries();
      }

      isFlipping = true;
      elFlipBtn.disabled = true;
      elStage.classList.add('is-tossing');
      elStatusCard.classList.add('hidden');
      elGutFollow.disabled = true;
      elGutRegret.disabled = true;
      elGutMsg.classList.add('hidden');
      elGutMsg.textContent = '';
      elGutMsg.style.color = '';

      Sound.coin();

      const headsText = elHeads.value.trim() || '做';
      const tailsText = elTails.value.trim() || '不做';
      const prob = Number(elSlider.value) / 100;
      const isHeads = Math.random() < prob;
      const chosen = isHeads ? headsText : tailsText;
      lastOtherOption = isHeads ? tailsText : headsText;

      const targetMod = isHeads ? 0 : 180;
      const currentMod = ((cumulativeX % 360) + 360) % 360;
      const deltaMod = (targetMod - currentMod + 360) % 360;
      const startX = cumulativeX;
      const endX = startX + 2160 + deltaMod; // 6 full end-over-end rotations

      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const duration = reduceMotion ? 160 : 1180;
      const maxHeight = window.innerWidth < 900 ? 92 : 122;
      const t0 = performance.now();
      let bouncePlayed = false;

      function frame(now) {
        const p = Math.min(1, (now - t0) / duration);
        let y = 0;
        let tiltZ = 0;

        if (!reduceMotion) {
          if (p < 0.76) {
            // Main parabolic launch & fall
            const u = p / 0.76;
            y = -maxHeight * 4 * u * (1 - u);
            tiltZ = Math.sin(u * Math.PI * 2) * 10;
          } else if (p < 0.90) {
            // First floor bounce
            if (!bouncePlayed) {
              bouncePlayed = true;
              Sound.coinLand();
              triggerRipple();
            }
            const u = (p - 0.76) / 0.14;
            y = -18 * 4 * u * (1 - u);
          } else {
            // Tiny settling bounce
            const u = (p - 0.90) / 0.10;
            y = -6 * 4 * u * (1 - u);
          }
        }

        const easeRot = p < 0.76 ? (1 - Math.pow(1 - p / 0.76, 2.2)) : 1;
        cumulativeX = startX + (endX - startX) * easeRot;

        const scale = 1 + (Math.abs(y) / maxHeight) * 0.22;
        elMover.style.transform = 'translateY(' + y.toFixed(1) + 'px) scale(' + scale.toFixed(3) + ') rotateZ(' + tiltZ.toFixed(1) + 'deg)';
        elCoin.style.transform = 'rotateX(' + cumulativeX.toFixed(1) + 'deg)';

        const shadowScale = Math.max(0.45, 1 - Math.abs(y) / (maxHeight * 1.45));
        const shadowOpacity = Math.max(0.18, 1 - Math.abs(y) / (maxHeight * 1.3));
        elShadow.style.transform = 'scale(' + shadowScale.toFixed(3) + ')';
        elShadow.style.opacity = shadowOpacity.toFixed(3);

        if (p < 1) {
          requestAnimationFrame(frame);
        } else {
          // Settle cleanly
          isFlipping = false;
          elFlipBtn.disabled = false;
          elStage.classList.remove('is-tossing');
          elMover.style.transform = '';
          elCoin.style.transform = 'rotateX(' + endX + 'deg)';
          cumulativeX = endX;
          elShadow.style.transform = 'scale(1)';
          elShadow.style.opacity = '1';
          if (reduceMotion) {
            Sound.coinLand();
            triggerRipple();
          }

          trail.unshift(isHeads ? 'H' : 'T');
          if (trail.length > 14) trail = trail.slice(0, 14);
          Store.saveCoinTrail(trail);
          renderTrail();

          if (bestOf === 1) {
            Sound.reveal();
            elResultMeta.textContent = (isHeads ? '正面落地' : '反面落地') + ' · ' + Math.round((isHeads ? prob : 1 - prob) * 100) + '%';
            elStatus.textContent = chosen;
            elStatusCard.classList.remove('hidden');
            elGutFollow.disabled = false;
            elGutRegret.disabled = false;
            elGutRegret.textContent = '↺ 想选「' + lastOtherOption + '」';

            const entry = Store.addHistory({
              tool: 'coin',
              toolLabel: '心动硬币',
              question: elQuestion.value.trim() || '未命名纠结',
              result: chosen,
              detail: isHeads ? '正面' : '反面'
            });
            lastHistoryId = entry.id;
            App.burstConfetti();
          } else {
            if (isHeads) scoreH += 1;
            else scoreT += 1;
            renderSeries();
            const seriesDone = scoreH >= need || scoreT >= need;
            if (!seriesDone) {
              Sound.reveal();
              elResultMeta.textContent = '第 ' + (scoreH + scoreT) + ' 局 · ' + (isHeads ? '正面' : '反面') + ' · 比分 ' + scoreH + ':' + scoreT;
              elStatus.textContent = chosen;
              elStatusCard.classList.remove('hidden');
              elGutFollow.disabled = true;
              elGutRegret.disabled = true;
              elGutMsg.classList.remove('hidden');
              elGutMsg.style.color = 'var(--muted)';
              elGutMsg.textContent = '当前 ' + scoreH + ':' + scoreT + '，决出 ' + bestOf + ' 局胜负后记录第一秒感受';
            } else {
              Sound.chime();
              const seriesHeadsWon = scoreH >= need;
              const seriesWinner = seriesHeadsWon ? headsText : tailsText;
              lastOtherOption = seriesHeadsWon ? tailsText : headsText;
              elResultMeta.textContent = bestOf + '局' + need + '胜决出 · 比分 ' + scoreH + ':' + scoreT;
              elStatus.textContent = seriesWinner;
              elStatusCard.classList.remove('hidden');
              elGutFollow.disabled = false;
              elGutRegret.disabled = false;
              elGutRegret.textContent = '↺ 想选「' + lastOtherOption + '」';
              elGutMsg.classList.add('hidden');

              const entry = Store.addHistory({
                tool: 'coin',
                toolLabel: '心动硬币',
                question: elQuestion.value.trim() || '未命名纠结',
                result: seriesWinner,
                detail: bestOf + '局' + need + '胜 · ' + scoreH + ':' + scoreT
              });
              lastHistoryId = entry.id;
              App.burstConfetti();
            }
          }
        }
      }

      requestAnimationFrame(frame);
    }

    elFlipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      flip();
    });
    elMover.addEventListener('click', (e) => {
      e.stopPropagation();
      flip();
    });

    [elQuestion, elHeads, elTails].forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          flip();
        }
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || isFlipping) return;
      const panel = elMover.closest('[data-panel]');
      if (!panel || panel.classList.contains('hidden')) return;
      const modal = document.getElementById('offline-modal');
      if (modal && !modal.classList.contains('hidden')) return;
      const tag = (e.target && e.target.tagName) || '';
      if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return;
      e.preventDefault();
      flip();
    });

    elGutFollow.addEventListener('click', () => {
      if (!lastHistoryId) return;
      Sound.reveal();
      Store.updateHistoryStatus(lastHistoryId, 'followed');
      elGutFollow.disabled = true;
      elGutRegret.disabled = true;
      elGutMsg.classList.remove('hidden');
      elGutMsg.textContent = '直觉已确认。';
      elGutMsg.style.color = 'var(--ok)';
    });

    elGutRegret.addEventListener('click', () => {
      if (!lastHistoryId) return;
      Sound.reveal();
      Store.updateHistoryStatus(lastHistoryId, 'regretted');
      elGutFollow.disabled = true;
      elGutRegret.disabled = true;
      elGutMsg.classList.remove('hidden');
      elGutMsg.textContent = '你心里其实想要「' + lastOtherOption + '」。';
      elGutMsg.style.color = 'var(--warn)';
    });

    syncLabels();
    syncProb();
    renderSeries();
    renderTrail();
  }
};
