window.ChoiceCalc = window.ChoiceCalc || {};

(function () {
  let redrawFn = () => {};

  window.ChoiceCalc.Wheel = {
    redraw() { redrawFn(); },

    init() {
      const { DATA, Store, Sound, App } = window.ChoiceCalc;

      const elTemplates = document.getElementById('wheel-templates');
      const canvas = document.getElementById('wheel-canvas');
      const ctx = canvas.getContext('2d');
      const elResult = document.getElementById('wheel-result');
      const elSpin = document.getElementById('btn-wheel-spin');
      const elRestore = document.getElementById('btn-wheel-restore');
      const elNoRepeat = document.getElementById('wheel-no-repeat');
      const elAddInput = document.getElementById('wheel-add-input');
      const elAddBtn = document.getElementById('btn-wheel-add');
      const elList = document.getElementById('wheel-items-list');
      const elCount = document.getElementById('wheel-count-label');
      const elFeedback = document.getElementById('wheel-feedback-bar');
      const elFeedbackMeta = document.getElementById('wheel-feedback-meta');
      const elFeedbackResult = document.getElementById('wheel-feedback-result');
      const elBatchModal = document.getElementById('wheel-batch-modal');
      const elBatchTextarea = document.getElementById('wheel-batch-textarea');
      let lastWheelHistoryId = null;

      const savedState = Store.getState();
      let customSaved = (Array.isArray(savedState.wheelCustom) && savedState.wheelCustom.length >= 2)
        ? savedState.wheelCustom.map((it) => ({ ...it, removed: false }))
        : null;
      let activeTemplateId = savedState.wheelTemplateId || 'eat';

      // Seed custom slot from legacy customWheel if it differs from default 'eat' template
      if (!customSaved && Array.isArray(savedState.customWheel) && savedState.customWheel.length >= 2) {
        const defaultEatJson = JSON.stringify(DATA.WHEEL_TEMPLATES[0].items.map((it) => ({ name: it.name, weight: it.weight })));
        const legacyJson = JSON.stringify(savedState.customWheel.map((it) => ({ name: it.name, weight: it.weight })));
        if (legacyJson !== defaultEatJson) {
          customSaved = savedState.customWheel.map((it) => ({ ...it, removed: false }));
          Store.saveWheelCustom(customSaved);
          activeTemplateId = 'custom';
          Store.saveWheelTemplateId('custom');
        }
      }

      let items;
      if (activeTemplateId === 'custom' && customSaved) {
        items = customSaved.map((it) => ({ ...it, removed: false }));
      } else {
        const matchedTpl = DATA.WHEEL_TEMPLATES.find((t) => t.id === activeTemplateId) || DATA.WHEEL_TEMPLATES[0];
        activeTemplateId = matchedTpl.id;
        items = matchedTpl.items.map((it) => ({ ...it, removed: false }));
      }

      let currentRotation = 0; // radians, clockwise
      let isSpinning = false;
      let lastSliceIndex = -1;

      function getPalette() {
        const theme = document.documentElement.getAttribute('data-theme') || 'vfd';
        return DATA.WHEEL_PALETTES[theme] || DATA.WHEEL_PALETTES.vfd;
      }

      function getActiveItems() {
        return items.filter((it) => !it.removed);
      }

      function computeSlices(active) {
        const totalWeight = active.reduce((sum, it) => sum + Math.max(1, it.weight), 0);
        let cursor = 0;
        return active.map((it, idx) => {
          const span = (Math.max(1, it.weight) / totalWeight) * Math.PI * 2;
          const slice = { item: it, idx, start: cursor, end: cursor + span, span };
          cursor += span;
          return slice;
        });
      }

      function getSliceIndexAtPointer(slices, rot) {
        if (!slices.length) return -1;
        // Pointer is fixed at 12 o'clock (-Math.PI / 2).
        // Slice start=0 begins at 12 o'clock when drawn with offset (-Math.PI / 2 + rot).
        const norm = (((-rot) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        for (let i = 0; i < slices.length; i++) {
          if (norm >= slices[i].start && norm < slices[i].end) return i;
        }
        return slices.length - 1;
      }

      function drawWheel() {
        const maxSize = window.innerWidth >= 1440 ? 340 : 280;
        const rectSize = Math.min(maxSize, Math.max(220, canvas.parentElement ? canvas.parentElement.clientWidth - 28 : maxSize));
        const dpr = window.devicePixelRatio || 1;
        if (canvas.width !== Math.round(rectSize * dpr) || canvas.height !== Math.round(rectSize * dpr)) {
          canvas.width = Math.round(rectSize * dpr);
          canvas.height = Math.round(rectSize * dpr);
          canvas.style.width = rectSize + 'px';
          canvas.style.height = rectSize + 'px';
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, rectSize, rectSize);

        const cx = rectSize / 2;
        const cy = rectSize / 2;
        const radius = rectSize / 2 - 8;
        const theme = document.documentElement.getAttribute('data-theme') || 'vfd';
        const palette = getPalette();
        const active = getActiveItems();

        // Outer ring
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
        ctx.fillStyle = theme === 'vfd' ? '#2c3542' : '#1c1c1e';
        ctx.fill();

        if (!active.length) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fillStyle = theme === 'vfd' ? '#0a1015' : '#e3e1da';
          ctx.fill();
          ctx.fillStyle = theme === 'vfd' ? '#2df5d6' : '#1c1c1e';
          ctx.font = '700 14px -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('已全部抽完，点击恢复', cx, cy);
          return;
        }

        const slices = computeSlices(active);
        slices.forEach((s) => {
          const a0 = -Math.PI / 2 + s.start + currentRotation;
          const a1 = -Math.PI / 2 + s.end + currentRotation;

          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, radius, a0, a1);
          ctx.closePath();
          ctx.fillStyle = palette[s.idx % palette.length];
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = theme === 'vfd' ? '#0b0e13' : '#f5f4f0';
          ctx.stroke();

          // Label (flip left-half labels upright so users never tilt their head)
          const mid = (a0 + a1) / 2;
          const normMid = ((mid % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const isLeftHalf = normMid > Math.PI / 2 && normMid < (Math.PI * 3) / 2;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(isLeftHalf ? mid + Math.PI : mid);
          ctx.textAlign = isLeftHalf ? 'left' : 'right';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = theme === 'vfd' ? '#061114' : '#ffffff';
          const fontSize = active.length > 8 ? 10.5 : (s.item.name.length > 6 ? 11 : 12.5);
          ctx.font = '700 ' + fontSize + 'px -apple-system, "PingFang SC", sans-serif';
          const label = s.item.name.length > 8 ? s.item.name.slice(0, 7) + '…' : s.item.name;
          ctx.fillText(label, isLeftHalf ? -(radius - 14) : (radius - 14), 0);
          ctx.restore();
        });

        // Center hub cap
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fillStyle = theme === 'vfd' ? '#171b22' : '#f5f4f0';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = theme === 'vfd' ? '#2df5d6' : '#1c1c1e';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fillStyle = theme === 'vfd' ? '#ff9e2c' : '#ff4f17';
        ctx.fill();
      }

      redrawFn = drawWheel;

      function persistAndRender(saveAsCustom) {
        if (saveAsCustom) {
          activeTemplateId = 'custom';
          customSaved = items.map((it) => ({ name: it.name, weight: it.weight, removed: false }));
          Store.saveWheelCustom(customSaved);
          Store.saveWheelTemplateId('custom');
          renderTemplates();
        }
        Store.saveCustomWheel(items);
        renderList();
        drawWheel();
      }

      function renderTemplates() {
        const list = DATA.WHEEL_TEMPLATES.map(
          (t) => '<button type="button" class="chip-btn sm-btn ' + (t.id === activeTemplateId ? 'is-active' : '') + '" data-tid="' + t.id + '">' + t.name + '</button>'
        );
        if (customSaved && customSaved.length >= 2) {
          list.push('<button type="button" class="chip-btn sm-btn ' + (activeTemplateId === 'custom' ? 'is-active' : '') + '" data-tid="custom">我的自定义</button>');
        }
        elTemplates.innerHTML = list.join('');
        elTemplates.querySelectorAll('[data-tid]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (isSpinning) return;
            Sound.click();
            const tid = btn.getAttribute('data-tid');
            if (tid === 'custom') {
              if (!customSaved || customSaved.length < 2) return;
              activeTemplateId = 'custom';
              items = customSaved.map((it) => ({ ...it, removed: false }));
            } else {
              const tpl = DATA.WHEEL_TEMPLATES.find((t) => t.id === tid);
              if (!tpl) return;
              activeTemplateId = tid;
              items = tpl.items.map((it) => ({ ...it, removed: false }));
            }
            Store.saveWheelTemplateId(activeTemplateId);
            currentRotation = 0;
            elResult.classList.add('hidden');
            elResult.textContent = '—';
            elFeedback.classList.add('hidden');
            renderTemplates();
            persistAndRender(false);
          });
        });
      }

      function renderList() {
        const palette = getPalette();
        const active = getActiveItems();
        const totalW = active.reduce((sum, it) => sum + Math.max(1, it.weight), 0);
        const hasRemoved = items.some((it) => it.removed);
        elRestore.classList.toggle('hidden', !hasRemoved);
        elCount.textContent = active.length + ' 项启用';

        if (!isSpinning) {
          if (active.length === 1) elSpin.textContent = '仅剩「' + active[0].name + '」· 恢复全部';
          else if (active.length === 0) elSpin.textContent = '已抽完 · 恢复全部';
          else elSpin.textContent = '启动转盘';
        }

        elList.innerHTML = items.map((it, idx) => {
          const swatch = palette[idx % palette.length];
          const pct = (!it.removed && totalW > 0) ? Math.round((Math.max(1, it.weight) / totalW) * 100) + '%' : '—';
          return (
            '<div class="wheel-item-row ' + (it.removed ? 'is-removed' : '') + '" data-idx="' + idx + '">' +
              '<div class="wheel-item-left">' +
                '<span class="wheel-swatch" style="background:' + swatch + '"></span>' +
                '<span class="wheel-item-name">' + escapeHtml(it.name) + '</span>' +
              '</div>' +
              '<div class="wheel-item-controls">' +
                '<button type="button" class="key xs-btn mono" data-act="dec" title="降低权重">-</button>' +
                '<span class="wheel-weight-val mono" title="权重与概率">×' + it.weight + ' ' + pct + '</span>' +
                '<button type="button" class="key xs-btn mono" data-act="inc" title="提高权重">+</button>' +
                '<button type="button" class="key xs-btn mono" data-act="del" title="删除">×</button>' +
              '</div>' +
            '</div>'
          );
        }).join('');

        elList.querySelectorAll('.wheel-item-row button').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (isSpinning) return;
            const row = btn.closest('.wheel-item-row');
            const idx = Number(row.getAttribute('data-idx'));
            const act = btn.getAttribute('data-act');
            Sound.click();
            if (act === 'inc') items[idx].weight = Math.min(5, items[idx].weight + 1);
            else if (act === 'dec') items[idx].weight = Math.max(1, items[idx].weight - 1);
            else if (act === 'del') {
              if (items.length <= 2) {
                App.toast('转盘至少保留 2 个选项');
                return;
              }
              items.splice(idx, 1);
            }
            persistAndRender(true);
          });
        });
      }

      function addItem() {
        if (isSpinning) return;
        const name = elAddInput.value.trim();
        if (!name) return;
        if (items.length >= 16) {
          App.toast('最多支持 16 个选项');
          return;
        }
        Sound.click();
        items.push({ name, weight: 2, removed: false });
        elAddInput.value = '';
        persistAndRender(true);
      }

      elAddBtn.addEventListener('click', addItem);
      elAddInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) addItem();
      });

      elRestore.addEventListener('click', () => {
        if (isSpinning) return;
        Sound.click();
        items.forEach((it) => { it.removed = false; });
        elResult.classList.add('hidden');
        elFeedback.classList.add('hidden');
        persistAndRender(false);
        App.toast('已恢复全部选项');
      });

      elSpin.addEventListener('click', () => {
        if (isSpinning) return;
        const active = getActiveItems();
        if (active.length < 2) {
          Sound.click();
          items.forEach((it) => { it.removed = false; });
          elResult.classList.add('hidden');
          elFeedback.classList.add('hidden');
          persistAndRender(false);
          App.toast('已恢复全部选项，可以继续转啦');
          return;
        }
        isSpinning = true;
        elSpin.disabled = true;
        elResult.classList.add('hidden');
        elResult.textContent = '—';
        elFeedback.classList.add('hidden');

        const slices = computeSlices(active);
        const startRot = currentRotation;
        const extraTurns = (5 + Math.floor(Math.random() * 3)) * Math.PI * 2;
        const randomOffset = Math.random() * Math.PI * 2;
        const targetRot = startRot + extraTurns + randomOffset;
        const duration = 3400;
        const t0 = performance.now();
        lastSliceIndex = getSliceIndexAtPointer(slices, startRot);

        function step(now) {
          const elapsed = now - t0;
          const progress = Math.min(1, elapsed / duration);
          const eased = 1 - Math.pow(1 - progress, 4);
          currentRotation = startRot + (targetRot - startRot) * eased;

          const curIdx = getSliceIndexAtPointer(slices, currentRotation);
          if (curIdx !== lastSliceIndex) {
            lastSliceIndex = curIdx;
            Sound.tick();
          }

          drawWheel();

          if (progress < 1) {
            requestAnimationFrame(step);
          } else {
            isSpinning = false;
            elSpin.disabled = false;
            const winIdx = getSliceIndexAtPointer(slices, currentRotation);
            const winner = slices[winIdx].item;
            Sound.reveal();
            elResult.textContent = winner.name;
            elResult.classList.remove('hidden');

            const tplName = activeTemplateId === 'custom'
              ? '我的自定义'
              : (DATA.WHEEL_TEMPLATES.find((t) => t.id === activeTemplateId) || { name: '自定义转盘' }).name;
            const entry = Store.addHistory({
              tool: 'wheel',
              toolLabel: '加权转盘',
              question: tplName,
              result: winner.name,
              detail: '权重 ×' + winner.weight
            });
            lastWheelHistoryId = entry.id;
            elFeedbackMeta.textContent = tplName + ' · 权重 ×' + winner.weight;
            elFeedbackResult.textContent = winner.name;
            elFeedback.classList.remove('hidden', 'is-pop');
            void elFeedback.offsetWidth;
            elFeedback.classList.add('is-pop');

            if (elNoRepeat.checked) {
              winner.removed = true;
              persistAndRender(false);
            }
            App.burstConfetti();
          }
        }

        requestAnimationFrame(step);
      });

      function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, (c) => ({
          '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[c]);
      }

      window.addEventListener('resize', () => {
        if (!isSpinning) drawWheel();
      });

      document.getElementById('wheel-mark-follow').addEventListener('click', () => {
        if (!lastWheelHistoryId) return;
        Sound.reveal();
        Store.updateHistoryStatus(lastWheelHistoryId, 'followed');
        elFeedback.classList.add('hidden');
        App.toast('已标记为「听从了」');
      });

      document.getElementById('wheel-mark-regret').addEventListener('click', () => {
        if (!lastWheelHistoryId) return;
        Sound.reveal();
        Store.updateHistoryStatus(lastWheelHistoryId, 'regretted');
        elFeedback.classList.add('hidden');
        App.toast('已标记为「反悔改选」—— 心诚率记录 +1');
      });

      function closeBatchModal() {
        elBatchModal.classList.add('hidden');
      }

      document.getElementById('btn-wheel-batch').addEventListener('click', () => {
        if (isSpinning) return;
        Sound.click();
        elBatchTextarea.value = items.map((it) => (it.weight === 2 ? it.name : it.name + '*' + it.weight)).join('\n');
        elBatchModal.classList.remove('hidden');
        elBatchTextarea.focus();
      });

      document.getElementById('btn-close-wheel-batch').addEventListener('click', () => {
        Sound.click();
        closeBatchModal();
      });

      elBatchModal.addEventListener('click', (e) => {
        if (e.target === elBatchModal) closeBatchModal();
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !elBatchModal.classList.contains('hidden')) {
          closeBatchModal();
        }
      });

      document.getElementById('btn-wheel-batch-clear').addEventListener('click', () => {
        Sound.click();
        elBatchTextarea.value = '';
        elBatchTextarea.focus();
      });

      document.getElementById('btn-wheel-batch-apply').addEventListener('click', () => {
        if (isSpinning) return;
        const lines = elBatchTextarea.value.split('\n').map((s) => s.trim()).filter(Boolean);
        const seen = new Set();
        const parsed = [];
        for (const raw of lines) {
          let name = raw;
          let weight = 2;
          const m = raw.match(/^(.*?)[*×]\s*([1-5])$/);
          if (m && m[1].trim()) {
            name = m[1].trim();
            weight = Number(m[2]);
          }
          if (!name || seen.has(name)) continue;
          seen.add(name);
          parsed.push({ name: name.slice(0, 18), weight, removed: false });
          if (parsed.length >= 16) break;
        }
        if (parsed.length < 2) {
          App.toast('请至少输入 2 个不同的选项');
          return;
        }
        Sound.reveal();
        items = parsed;
        currentRotation = 0;
        elResult.classList.add('hidden');
        elResult.textContent = '—';
        elFeedback.classList.add('hidden');
        persistAndRender(true);
        closeBatchModal();
        App.toast('已更新 ' + items.length + ' 个转盘选项');
      });

      document.getElementById('btn-wheel-to-arena').addEventListener('click', () => {
        if (isSpinning) return;
        const activeNames = getActiveItems().map((it) => it.name);
        if (activeNames.length < 3) {
          App.toast('直觉擂台至少需要 3 个启用选项');
          return;
        }
        Sound.click();
        const tplName = activeTemplateId === 'custom'
          ? '我的转盘名单'
          : (DATA.WHEEL_TEMPLATES.find((t) => t.id === activeTemplateId) || { name: '转盘名单' }).name;
        if (window.ChoiceCalc.Arena && typeof window.ChoiceCalc.Arena.loadExternalRoster === 'function') {
          window.ChoiceCalc.Arena.loadExternalRoster(tplName, activeNames);
          App.switchTab('arena');
          App.toast('已将 ' + activeNames.length + ' 项送入直觉擂台');
        }
      });

      renderTemplates();
      renderList();
      drawWheel();
    }
  };
})();
