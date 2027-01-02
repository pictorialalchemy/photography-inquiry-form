/* Shared site behavior: original lens effect, nav, inquiry forms, hero slideshows.
   Form field names must match functions/api/submit.js:
   session, desireddate, name, phone, email, message */

(function () {
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".nav-links");

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      nav.classList.toggle("open", !open);
    });

    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        toggle.setAttribute("aria-expanded", "false");
        nav.classList.remove("open");
      });
    });
  }

  document.querySelectorAll('input[name="phone"]').forEach(function (phoneInput) {
    phoneInput.addEventListener("input", function () {
      let val = this.value.replace(/\D/g, "").substring(0, 10);
      if (val.length >= 6) {
        val = "(" + val.substring(0, 3) + ") " + val.substring(3, 6) + "-" + val.substring(6);
      } else if (val.length >= 3) {
        val = "(" + val.substring(0, 3) + ") " + val.substring(3);
      }
      this.value = val;
    });
  });

  function renderTurnstiles() {
    if (!window.turnstile) return;
    document.querySelectorAll(".inquiry-turnstile").forEach(function (container) {
      if (container.dataset.widgetId !== undefined) return;
      container.dataset.widgetId = String(window.turnstile.render(container, {
        sitekey: container.dataset.sitekey,
        action: "inquiry",
        size: "flexible"
      }));
    });
  }
  window.paTurnstileReady = renderTurnstiles;
  renderTurnstiles();
  if (!window.turnstile) {
    let tries = 0;
    const waitForTurnstile = function () {
      if (window.turnstile) {
        renderTurnstiles();
        return;
      }
      if (tries++ < 100) setTimeout(waitForTurnstile, 50);
    };
    waitForTurnstile();
  }

  document.querySelectorAll("form[data-inquiry-form]").forEach(function (form) {
    const turnstileBox = form.querySelector(".inquiry-turnstile");
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      const btn = form.querySelector('[type="submit"]');
      const successMsg = form.querySelector(".form-msg.success, .modal-msg.success");
      const errorMsg = form.querySelector(".form-msg.error, .modal-msg.error");
      const original = btn ? btn.textContent : "";

      if (btn) {
        btn.disabled = true;
        btn.textContent = "Sending...";
      }
      if (successMsg) successMsg.style.display = "none";
      if (errorMsg) errorMsg.style.display = "none";

      try {
        const widgetId = turnstileBox && turnstileBox.dataset.widgetId;
        const token = window.turnstile && widgetId !== undefined
          ? window.turnstile.getResponse(widgetId)
          : "";
        if (!token) {
          throw new Error("Please complete the security check and try again, or call (956) 534-6057.");
        }
        const body = new FormData(form);
        body.set("cf-turnstile-response", token);
        const res = await fetch("/api/submit", {
          method: "POST",
          body: body,
        });
        const data = await res.json().catch(function () { return {}; });
        if (res.ok) {
          if (successMsg) successMsg.style.display = "block";
          form.reset();
        } else if (errorMsg) {
          errorMsg.textContent = data.error || "Something went wrong. Please try again.";
          errorMsg.style.display = "block";
        }
      } catch (err) {
        if (errorMsg) {
          errorMsg.textContent = err instanceof Error && err.message.indexOf("Please complete the security check") === 0
            ? err.message
            : "Something went wrong. Please try again or call (956) 534-6057.";
          errorMsg.style.display = "block";
        }
      } finally {
        const resetId = turnstileBox && turnstileBox.dataset.widgetId;
        if (window.turnstile && resetId !== undefined) window.turnstile.reset(resetId);
      }

      if (btn) {
        btn.disabled = false;
        btn.textContent = original;
      }
    });
  });

  const params = new URLSearchParams(window.location.search);
  const preset = params.get("session");
  if (preset) {
    document.querySelectorAll('select[name="session"]').forEach(function (select) {
      const match = Array.from(select.options).find(function (opt) {
        return opt.value.toLowerCase() === preset.toLowerCase();
      });
      if (match) select.value = match.value;
    });
  }

  initLensEffect();
  initInquiryModal();
  const startSlideshows = function () {
    document.querySelectorAll("[data-hero-slideshow]").forEach(setupHeroSlideshow);
    setupCreativeCardFade();
  };
  const waits = [];
  if (window.PA_PORTFOLIO_READY && typeof window.PA_PORTFOLIO_READY.then === "function") {
    waits.push(window.PA_PORTFOLIO_READY);
  }
  if (window.PA_CONTENT_READY && typeof window.PA_CONTENT_READY.then === "function") {
    waits.push(window.PA_CONTENT_READY);
  }
  if (waits.length) {
    Promise.all(waits.map(function (item) { return Promise.resolve(item).catch(function () { return null; }); }))
      .then(startSlideshows, startSlideshows);
  } else {
    startSlideshows();
  }

  function initLensEffect() {
    const container = document.getElementById("lensContainer");
    if (!container || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const orb = document.getElementById("lensOrb");
    const flare = document.getElementById("lensFlare");
    const flare2 = document.getElementById("lensFlare2");
    const flareH = document.getElementById("lensFlareH");
    const spec1 = document.getElementById("lensSpec1");
    const spec2 = document.getElementById("lensSpec2");
    const spec3 = document.getElementById("lensSpec3");
    const ring1 = document.getElementById("lensRing1");
    const ring2 = document.getElementById("lensRing2");
    const chroma1 = document.getElementById("lensChroma1");
    const chroma2 = document.getElementById("lensChroma2");
    if (!orb || !flare || !flare2 || !flareH || !spec1 || !spec2 || !spec3 || !ring1 || !ring2 || !chroma1 || !chroma2) return;

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let cx = mx;
    let cy = my;
    const lx = window.innerWidth * 0.15;
    const ly = window.innerHeight * 0.12;
    let time = 0;

    function lerp(a, b, t) { return a + (b - a) * t; }

    function update() {
      time += 0.018;
      cx = lerp(cx, mx, 0.08);
      cy = lerp(cy, my, 0.08);

      orb.style.left = cx + "px";
      orb.style.top = cy + "px";

      const dx = cx - lx;
      const dy = cy - ly;
      const angle = Math.atan2(dy, dx) * (180 / Math.PI);
      const dist = Math.sqrt(dx * dx + dy * dy);

      const fx = lerp(lx, cx, 0.55);
      const fy = lerp(ly, cy, 0.55);
      flare.style.left = fx + "px";
      flare.style.top = fy + "px";
      flare.style.setProperty("--flare-angle", (angle + 90) + "deg");
      flare.style.height = Math.min(40 + dist * 0.3, 280) + "px";

      flare2.style.left = lerp(lx, cx, 0.3) + "px";
      flare2.style.top = lerp(ly, cy, 0.3) + "px";
      flare2.style.setProperty("--flare-angle", (angle + 90) + "deg");

      flareH.style.left = lerp(lx, cx, 0.45) + "px";
      flareH.style.top = lerp(ly, cy, 0.45) + "px";
      flareH.style.width = Math.min(100 + dist * 0.5, 500) + "px";

      const s1r = 22 + Math.sin(time * 0.7) * 6;
      const s1a = time * 0.55;
      spec1.style.left = (cx + Math.cos(s1a) * s1r) + "px";
      spec1.style.top = (cy + Math.sin(s1a) * s1r * 0.6) + "px";

      const s2r = 32 + Math.cos(time * 0.5) * 8;
      const s2a = time * 0.38 + Math.PI * 0.7;
      spec2.style.left = (cx + Math.cos(s2a) * s2r) + "px";
      spec2.style.top = (cy + Math.sin(s2a) * s2r * 0.75) + "px";

      const s3r = 14 + Math.sin(time * 1.1) * 4;
      const s3a = time * 0.9 + Math.PI * 1.4;
      spec3.style.left = (cx + Math.cos(s3a) * s3r) + "px";
      spec3.style.top = (cy + Math.sin(s3a) * s3r) + "px";

      const r1r = 48 + Math.sin(time * 0.4) * 14;
      const r1a = time * 0.28 + Math.PI * 0.3;
      ring1.style.left = (cx + Math.cos(r1a) * r1r) + "px";
      ring1.style.top = (cy + Math.sin(r1a) * r1r * 0.55) + "px";

      const r2r = 55 + Math.cos(time * 0.35) * 18;
      const r2a = time * -0.22 + Math.PI;
      ring2.style.left = lerp(cx + Math.cos(r2a) * r2r, lx, 0.15) + "px";
      ring2.style.top = lerp(cy + Math.sin(r2a) * r2r * 0.65, ly, 0.15) + "px";

      const ca = time * 1.4;
      const cr = 8 + Math.sin(time * 2.1) * 3;
      chroma1.style.left = (cx + Math.cos(ca) * cr) + "px";
      chroma1.style.top = (cy + Math.sin(ca) * cr) + "px";
      chroma2.style.left = (cx + Math.cos(ca + Math.PI) * cr) + "px";
      chroma2.style.top = (cy + Math.sin(ca + Math.PI) * cr) + "px";

      requestAnimationFrame(update);
    }

    document.addEventListener("mousemove", function (e) {
      mx = e.clientX;
      my = e.clientY;
    });
    document.addEventListener("scroll", function () {
      my = Math.max(100, Math.min(my + (Math.random() - 0.5) * 20, window.innerHeight - 100));
    });
    document.addEventListener("mouseleave", function () { container.style.opacity = "0"; });
    document.addEventListener("mouseenter", function () { container.style.opacity = "1"; });
    update();
  }

  function initInquiryModal() {
    const fabBtn = document.getElementById("inquiryFabBtn");
    const modal = document.getElementById("inquiryModal");
    const closeBtn = document.getElementById("inquiryCloseBtn");
    if (!fabBtn || !modal || !closeBtn) return;

    fabBtn.addEventListener("click", function () {
      modal.classList.add("open");
    });
    closeBtn.addEventListener("click", function () {
      modal.classList.remove("open");
    });
    document.addEventListener("click", function (e) {
      if (!modal.classList.contains("open")) return;
      const inner = modal.querySelector(".inquiry-modal-inner");
      if (inner && !inner.contains(e.target) && !fabBtn.contains(e.target)) {
        modal.classList.remove("open");
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") modal.classList.remove("open");
    });
    document.querySelectorAll("[data-open-inquiry]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        modal.classList.add("open");
      });
    });
  }

  function setupHeroSlideshow(hero) {
    const slides = Array.from(hero.querySelectorAll(".hero-slide"));
    if (slides.length < 2) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const intervalMs = 5000;
    let index = Math.max(0, slides.findIndex(function (slide) {
      return slide.classList.contains("is-active");
    }));
    let timer = null;
    let resumeTimer = null;
    let paused = false;
    let touchStartX = 0;
    let touchStartY = 0;

    const wrap = hero.querySelector(".hero-media") || hero;
    let prevBtn = hero.querySelector(".hero-prev");
    let nextBtn = hero.querySelector(".hero-next");
    let dots = hero.querySelector(".hero-dots");

    if (!prevBtn || !nextBtn) {
      prevBtn = document.createElement("button");
      prevBtn.type = "button";
      prevBtn.className = "hero-arrow hero-prev";
      prevBtn.setAttribute("aria-label", "Previous photograph");
      prevBtn.innerHTML = "&#8592;";
      nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "hero-arrow hero-next";
      nextBtn.setAttribute("aria-label", "Next photograph");
      nextBtn.innerHTML = "&#8594;";
      wrap.appendChild(prevBtn);
      wrap.appendChild(nextBtn);
    }

    if (!dots) {
      dots = document.createElement("div");
      dots.className = "hero-dots";
      hero.appendChild(dots);
    }

    dots.innerHTML = "";
    slides.forEach(function (_slide, i) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "hero-dot" + (i === index ? " is-active" : "");
      dot.setAttribute("aria-label", "Show photograph " + (i + 1));
      dot.addEventListener("click", function () { goTo(i, true); });
      dots.appendChild(dot);
    });

    function setActive(nextIndex) {
      slides.forEach(function (slide, i) {
        const active = i === nextIndex;
        slide.classList.toggle("is-active", active);
        slide.setAttribute("aria-hidden", active ? "false" : "true");
      });
      Array.from(dots.children).forEach(function (dot, i) {
        dot.classList.toggle("is-active", i === nextIndex);
      });
      index = nextIndex;
    }

    function goTo(nextIndex, userInitiated) {
      const total = slides.length;
      const normalized = (nextIndex + total) % total;
      if (normalized === index) return;
      setActive(normalized);
      if (userInitiated) pauseTemporarily();
    }

    function next(userInitiated) { goTo(index + 1, userInitiated); }
    function prev(userInitiated) { goTo(index - 1, userInitiated); }

    function stopTimer() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    function startTimer() {
      if (reduceMotion || paused || document.hidden) return;
      stopTimer();
      timer = setInterval(function () { next(false); }, intervalMs);
    }

    function pauseTemporarily() {
      paused = true;
      stopTimer();
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(function () {
        paused = false;
        startTimer();
      }, 8000);
    }

    prevBtn.addEventListener("click", function () { prev(true); });
    nextBtn.addEventListener("click", function () { next(true); });

    hero.addEventListener("touchstart", function (e) {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      touchStartX = e.changedTouches[0].clientX;
      touchStartY = e.changedTouches[0].clientY;
      pauseTemporarily();
    }, { passive: true });

    hero.addEventListener("touchend", function (e) {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      if (dx < 0) next(true);
      else prev(true);
    }, { passive: true });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stopTimer();
      else startTimer();
    });

    slides.forEach(function (slide, i) {
      slide.setAttribute("aria-hidden", i === index ? "false" : "true");
    });
    startTimer();
  }

  function setupCreativeCardFade() {
    const cards = Array.from(document.querySelectorAll('.category-showcase .category-grid .category-card[data-creative-fade]'));
    if (cards.length < 2) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const intervalMs = 4500;
    const fadeMs = 1000;
    const pool = creativePhotoPool();
    if (pool.length < cards.length) return;

    const state = cards.map(function (card, index) {
      const images = Array.from(card.querySelectorAll("img"));
      if (images.length < 2) {
        const overlay = document.createElement("img");
        overlay.className = "category-card-img";
        overlay.alt = "";
        overlay.setAttribute("aria-hidden", "true");
        card.appendChild(overlay);
        images.push(overlay);
      }
      images.forEach(function (img) { img.classList.add("category-card-img"); });
      const active = images.find(function (img) { return img.classList.contains("is-active"); }) || images[0];
      images.forEach(function (img) {
        const isActive = img === active;
        img.classList.toggle("is-active", isActive);
        img.setAttribute("aria-hidden", isActive ? "false" : "true");
      });
      return {
        card: card,
        images: images,
        activeIndex: images.indexOf(active),
        currentSrc: active.getAttribute("src") || "",
        fading: false,
        pendingSrc: "",
        startDelay: intervalMs + index * 1500,
        startTimer: null,
        intervalTimer: null,
      };
    });

    seedUniquePhotos(state, pool);

    if (reduceMotion) return;

    function startCardTimers() {
      state.forEach(function (cardState) {
        if (cardState.intervalTimer || cardState.startTimer) return;
        cardState.startTimer = setTimeout(function () {
          cardState.startTimer = null;
          fadeCard(cardState);
          cardState.intervalTimer = setInterval(function () { fadeCard(cardState); }, intervalMs);
        }, cardState.startDelay);
      });
    }

    startCardTimers();

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stopCreativeFade(state);
      else startCardTimers();
    });

    function fadeCard(cardState) {
      if (document.hidden || cardState.fading) return;
      const next = pickNextPhoto(state, pool);
      if (!next) return;
      const incoming = cardState.images[1 - cardState.activeIndex];
      const outgoing = cardState.images[cardState.activeIndex];
      cardState.fading = true;
      cardState.pendingSrc = next.src;
      preloadImage(next.src).then(function () {
        incoming.src = next.src;
        incoming.alt = next.alt || next.title || "Creative photograph";
        incoming.classList.add("is-active");
        incoming.setAttribute("aria-hidden", "false");
        outgoing.classList.remove("is-active");
        outgoing.setAttribute("aria-hidden", "true");
        cardState.currentSrc = next.src;
        cardState.pendingSrc = "";
        cardState.activeIndex = 1 - cardState.activeIndex;
        setTimeout(function () { cardState.fading = false; }, fadeMs);
      }).catch(function () {
        cardState.pendingSrc = "";
        cardState.fading = false;
      });
    }
  }

  function creativePhotoPool() {
    const manifestPhotos = window.PA_MANIFEST && Array.isArray(window.PA_MANIFEST.photos)
      ? window.PA_MANIFEST.photos
      : [];
    const fallbackPhotos = Array.isArray(window.PA_PORTFOLIO) ? window.PA_PORTFOLIO : [];
    const source = manifestPhotos.length ? manifestPhotos : fallbackPhotos;
    const published = source.filter(function (photo) {
      return photo && photo.src && photo.hidden !== true;
    });
    const stripPhotos = published.filter(function (photo) {
      return photo.featured && photo.featured.creativeStrip;
    });
    const poolSource = stripPhotos.length >= 3
      ? stripPhotos
      : published.filter(function (photo) { return photo.category === "creative"; });
    const seen = {};
    return poolSource.filter(function (photo) {
      if (seen[photo.src]) return false;
      seen[photo.src] = true;
      return true;
    });
  }

  function seedUniquePhotos(state, pool) {
    const used = {};
    state.forEach(function (cardState, index) {
      const currentInPool = pool.some(function (photo) { return photo.src === cardState.currentSrc; });
      const duplicate = Boolean(cardState.currentSrc && used[cardState.currentSrc]);
      if (currentInPool && cardState.currentSrc && !duplicate) {
        used[cardState.currentSrc] = true;
        return;
      }
      const replacement = pool.find(function (photo) { return !used[photo.src]; }) || pool[index % pool.length];
      if (!replacement) return;
      const active = cardState.images[cardState.activeIndex];
      active.src = replacement.src;
      active.alt = replacement.alt || replacement.title || active.alt;
      cardState.currentSrc = replacement.src;
      used[replacement.src] = true;
    });
  }

  function pickNextPhoto(state, pool) {
    const used = {};
    state.forEach(function (item) {
      if (item.currentSrc) used[item.currentSrc] = true;
      if (item.pendingSrc) used[item.pendingSrc] = true;
    });
    const available = pool.filter(function (photo) { return photo.src && !used[photo.src]; });
    if (!available.length) return null;
    return available[Math.floor(Math.random() * available.length)];
  }

  function preloadImage(src) {
    return new Promise(function (resolve, reject) {
      const image = new Image();
      image.onload = function () { resolve(); };
      image.onerror = function () { reject(new Error("Could not preload image")); };
      image.src = src;
    });
  }

  function stopCreativeFade(state) {
    state.forEach(function (cardState) {
      if (cardState.startTimer) {
        clearTimeout(cardState.startTimer);
        cardState.startTimer = null;
      }
      if (cardState.intervalTimer) {
        clearInterval(cardState.intervalTimer);
        cardState.intervalTimer = null;
      }
    });
  }
})();
