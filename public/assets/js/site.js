/* Shared site behavior: mobile nav, inquiry forms, phone formatting.
   Form field names must match functions/api/submit.js:
   session, desireddate, name, phone, email, message */

(function () {
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".site-nav");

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

  document.querySelectorAll("form[data-inquiry-form]").forEach(function (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      const btn = form.querySelector('[type="submit"]');
      const successMsg = form.querySelector(".form-msg.success");
      const errorMsg = form.querySelector(".form-msg.error");
      const original = btn ? btn.textContent : "";

      if (btn) {
        btn.disabled = true;
        btn.textContent = "Sending...";
      }
      if (successMsg) successMsg.style.display = "none";
      if (errorMsg) errorMsg.style.display = "none";

      try {
        const res = await fetch("/api/submit", {
          method: "POST",
          body: new FormData(form),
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
          errorMsg.textContent = "Something went wrong. Please try again or call (956) 534-6057.";
          errorMsg.style.display = "block";
        }
      }

      if (btn) {
        btn.disabled = false;
        btn.textContent = original;
      }
    });
  });

  initHeroSlideshows();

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

  function initHeroSlideshows() {
    document.querySelectorAll("[data-hero-slideshow]").forEach(setupHeroSlideshow);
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

    const controls = document.createElement("div");
    controls.className = "hero-controls";

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "hero-arrow hero-prev";
    prevBtn.setAttribute("aria-label", "Previous photograph");
    prevBtn.innerHTML = "&#8592;";

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "hero-arrow hero-next";
    nextBtn.setAttribute("aria-label", "Next photograph");
    nextBtn.innerHTML = "&#8594;";

    const dots = document.createElement("div");
    dots.className = "hero-dots";
    dots.setAttribute("role", "tablist");
    dots.setAttribute("aria-label", "Hero photographs");

    slides.forEach(function (_slide, i) {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "hero-dot" + (i === index ? " is-active" : "");
      dot.setAttribute("aria-label", "Show photograph " + (i + 1));
      dot.addEventListener("click", function () {
        goTo(i, true);
      });
      dots.appendChild(dot);
    });

    controls.appendChild(prevBtn);
    controls.appendChild(dots);
    controls.appendChild(nextBtn);
    hero.appendChild(controls);

    function setActive(nextIndex) {
      slides.forEach(function (slide, i) {
        const active = i === nextIndex;
        slide.classList.toggle("is-active", active);
        slide.classList.toggle("is-leaving", i === index && !active);
        slide.setAttribute("aria-hidden", active ? "false" : "true");
      });
      Array.from(dots.children).forEach(function (dot, i) {
        dot.classList.toggle("is-active", i === nextIndex);
        dot.setAttribute("aria-current", i === nextIndex ? "true" : "false");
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

    function next(userInitiated) {
      goTo(index + 1, userInitiated);
    }

    function prev(userInitiated) {
      goTo(index - 1, userInitiated);
    }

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
})();
