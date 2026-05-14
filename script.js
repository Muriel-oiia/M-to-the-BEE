(function () {
  const gameContainer = document.getElementById("game-container");
  const bee = document.getElementById("bee");
  const berry = document.getElementById("berry");
  const dragonfly = document.getElementById("dragonfly");
  /** 畫面使用 garlic 圖，規則上視為「蔥」 */
  const scallionEl = document.getElementById("garlic");
  const flowerPink = document.getElementById("flower-pink");
  const flowerRed = document.getElementById("flower-red");
  const okPink = document.getElementById("ok-pink");
  const okRed = document.getElementById("ok-red");
  const pollinationSuccess = document.getElementById("pollination-success");
  const scoreEl = document.getElementById("score");

  const AUDIO_BASE = "audio-20260507T055625Z-3-001/audio";
  const SFX = {
    click: `${AUDIO_BASE}/click.mp3`,
    error: `${AUDIO_BASE}/errorse.mp3`,
    right: `${AUDIO_BASE}/rightse.mp3`,
    win: `${AUDIO_BASE}/winse.mp3`,
  };

  function playSfx(url) {
    try {
      const a = new Audio(url);
      a.volume = 0.85;
      void a.play().catch(() => {});
    } catch (_) {}
  }

  const BEE_BASE_SPEED = 10;
  const MIN_BEE_SPEED = 5;

  /** 目前每步移動像素（草莓／蔥第一次會各改一次） */
  let beeMoveSpeed = BEE_BASE_SPEED;
  let strawberrySpeedBoostApplied = false;
  let scallionSpeedDebuffApplied = false;

  const CONTAINER_W = 800;
  const CONTAINER_H = 450;

  const keys = {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
  };

  let score = 0;
  let wasOverBerry = false;
  let wasOverScallion = false;

  let beeLeft = 20;
  let beeTop = 185;
  let initialBeeLeft = 20;
  let initialBeeTop = 185;

  let visitedFlowerPink = false;
  let visitedFlowerRed = false;
  let pollinationBannerShown = false;
  let bothFlowersSfxPlayed = false;
  let wasOverDragonfly = false;

  function initBeePos() {
    const cs = getComputedStyle(bee);
    beeLeft = parseFloat(cs.left) || 20;
    const t = parseFloat(cs.top);
    beeTop = Number.isFinite(t) ? t : 185;
    initialBeeLeft = beeLeft;
    initialBeeTop = beeTop;
  }

  function syncBeeStyle() {
    bee.style.left = `${beeLeft}px`;
    bee.style.top = `${beeTop}px`;
  }

  function clampBee() {
    const w = bee.offsetWidth || 80;
    const h = bee.offsetHeight || 80;
    beeLeft = Math.max(0, Math.min(CONTAINER_W - w, beeLeft));
    beeTop = Math.max(0, Math.min(CONTAINER_H - h, beeTop));
  }

  function rectsOverlap(a, b) {
    return (
      a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
    );
  }

  /** 相對於 #game-container 的版面矩形（含巢狀 wrap） */
  function elLayoutRect(el) {
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = 0;
    let top = 0;
    let node = el;
    while (node && node !== gameContainer) {
      left += node.offsetLeft;
      top += node.offsetTop;
      node = node.offsetParent;
    }
    return {
      left,
      top,
      right: left + w,
      bottom: top + h,
    };
  }

  function beeRectAt(left, top) {
    const w = bee.offsetWidth || 80;
    const h = bee.offsetHeight || 80;
    return {
      left,
      top,
      right: left + w,
      bottom: top + h,
    };
  }

  /** 僅蔥擋路；花可進入授粉；草莓／蜻蜓規則另判斷 */
  const blockingEls = [scallionEl].filter(Boolean);

  function beeOverlapsAnyBlocker(left, top) {
    const r = beeRectAt(left, top);
    for (let i = 0; i < blockingEls.length; i++) {
      if (rectsOverlap(r, elLayoutRect(blockingEls[i]))) return true;
    }
    return false;
  }

  function updateScoreDisplay() {
    scoreEl.textContent = `分數：${score}`;
  }

  function bindKeyboard() {
    window.addEventListener("keydown", (e) => {
      if (Object.prototype.hasOwnProperty.call(keys, e.key)) {
        keys[e.key] = true;
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => {
      if (Object.prototype.hasOwnProperty.call(keys, e.key)) {
        keys[e.key] = false;
        e.preventDefault();
      }
    });
  }

  const dirToKey = {
    up: "ArrowUp",
    down: "ArrowDown",
    left: "ArrowLeft",
    right: "ArrowRight",
  };

  function bindOnScreenArrows() {
    Object.keys(dirToKey).forEach((dir) => {
      const el = document.getElementById(`container-${dir}`);
      if (!el) return;
      const k = dirToKey[dir];
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        keys[k] = true;
      });
      el.addEventListener("pointerup", () => {
        keys[k] = false;
      });
      el.addEventListener("pointercancel", () => {
        keys[k] = false;
      });
      el.addEventListener("pointerleave", () => {
        keys[k] = false;
      });
    });
  }

  function tick() {
    let stepX = 0;
    let stepY = 0;
    const h =
      (keys.ArrowLeft ? -1 : 0) + (keys.ArrowRight ? 1 : 0);
    const v =
      (keys.ArrowUp ? -1 : 0) + (keys.ArrowDown ? 1 : 0);
    if (h !== 0) {
      stepX = h * beeMoveSpeed;
    } else if (v !== 0) {
      stepY = v * beeMoveSpeed;
    }

    const posBeforeMove = { l: beeLeft, t: beeTop };

    if (stepX !== 0) {
      const nextLeft = beeLeft + stepX;
      if (!beeOverlapsAnyBlocker(nextLeft, beeTop)) beeLeft = nextLeft;
    }
    if (stepY !== 0) {
      const nextTop = beeTop + stepY;
      if (!beeOverlapsAnyBlocker(beeLeft, nextTop)) beeTop = nextTop;
    }
    clampBee();
    syncBeeStyle();

    if (beeLeft !== posBeforeMove.l || beeTop !== posBeforeMove.t) {
      playSfx(SFX.click);
    }

    const beeRect = beeRectAt(beeLeft, beeTop);
    const berryRect = elLayoutRect(berry);
    const scallionRect = elLayoutRect(scallionEl);
    const pinkRect = elLayoutRect(flowerPink);
    const redRect = elLayoutRect(flowerRed);

    const overBerry = rectsOverlap(beeRect, berryRect);
    const overScallion = rectsOverlap(beeRect, scallionRect);
    const overPink = rectsOverlap(beeRect, pinkRect);
    const overRed = rectsOverlap(beeRect, redRect);

    const overDragonfly =
      dragonfly && rectsOverlap(beeRect, elLayoutRect(dragonfly));
    if (overDragonfly && !wasOverDragonfly) {
      playSfx(SFX.error);
    }
    if (overDragonfly) {
      beeLeft = initialBeeLeft;
      beeTop = initialBeeTop;
      clampBee();
      syncBeeStyle();
    }
    wasOverDragonfly = dragonfly
      ? rectsOverlap(beeRectAt(beeLeft, beeTop), elLayoutRect(dragonfly))
      : false;

    if (overBerry && !wasOverBerry) {
      if (!strawberrySpeedBoostApplied) {
        beeMoveSpeed += 10;
        strawberrySpeedBoostApplied = true;
      } else {
        score += 10;
      }
    }

    if (overScallion && !wasOverScallion) {
      score -= 5;
      if (!scallionSpeedDebuffApplied) {
        beeMoveSpeed = Math.max(MIN_BEE_SPEED, beeMoveSpeed - 5);
        scallionSpeedDebuffApplied = true;
      }
    }

    wasOverBerry = overBerry;
    wasOverScallion = overScallion;

    if (overPink) {
      visitedFlowerPink = true;
      okPink.hidden = false;
    }
    if (overRed) {
      visitedFlowerRed = true;
      okRed.hidden = false;
    }

    if (visitedFlowerPink && visitedFlowerRed && !bothFlowersSfxPlayed) {
      bothFlowersSfxPlayed = true;
      playSfx(SFX.right);
    }

    if (
      visitedFlowerPink &&
      visitedFlowerRed &&
      !pollinationBannerShown
    ) {
      pollinationBannerShown = true;
      pollinationSuccess.hidden = false;
      playSfx(SFX.win);
    }

    updateScoreDisplay();
    requestAnimationFrame(tick);
  }

  initBeePos();
  syncBeeStyle();
  bindKeyboard();
  bindOnScreenArrows();
  updateScoreDisplay();
  requestAnimationFrame(tick);
})();
