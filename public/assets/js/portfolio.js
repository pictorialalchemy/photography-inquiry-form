/* Filterable portfolio gallery + lightbox */
(function () {
  const grid = document.getElementById("portfolioGrid");
  const filters = document.querySelectorAll("[data-filter]");
  const lightbox = document.getElementById("lightbox");
  if (!grid || !window.PA_PORTFOLIO) return;

  const items = window.PA_PORTFOLIO;
  let visible = items.slice();
  let current = 0;

  function render(category) {
    visible = category === "all"
      ? items.slice()
      : items.filter(function (item) { return item.category === category; });

    grid.innerHTML = "";
    if (!visible.length) {
      const empty = document.createElement("p");
      empty.className = "portfolio-empty";
      empty.textContent = "New work for this collection is coming soon. Inquire if you would like to plan a session.";
      grid.appendChild(empty);
      return;
    }
    visible.forEach(function (item, index) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "portfolio-item";
      btn.setAttribute("aria-label", "View " + item.title);
      btn.innerHTML = '<img src="' + item.src + '" alt="' + item.alt + '" loading="lazy" />';
      btn.addEventListener("click", function () { openLightbox(index); });
      grid.appendChild(btn);
    });
  }

  function openLightbox(index) {
    current = index;
    updateLightbox();
    lightbox.classList.add("open");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    lightbox.classList.remove("open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function updateLightbox() {
    const item = visible[current];
    if (!item) return;
    const img = document.getElementById("lightboxImage");
    const caption = document.getElementById("lightboxCaption");
    img.src = item.src;
    img.alt = item.alt;
    caption.textContent = item.title;
  }

  function step(delta) {
    if (!visible.length) return;
    current = (current + delta + visible.length) % visible.length;
    updateLightbox();
  }

  filters.forEach(function (btn) {
    btn.addEventListener("click", function () {
      filters.forEach(function (other) {
        other.setAttribute("aria-pressed", String(other === btn));
      });
      render(btn.getAttribute("data-filter"));
    });
  });

  document.getElementById("lightboxClose").addEventListener("click", closeLightbox);
  document.getElementById("lightboxPrev").addEventListener("click", function () { step(-1); });
  document.getElementById("lightboxNext").addEventListener("click", function () { step(1); });
  lightbox.addEventListener("click", function (e) {
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener("keydown", function (e) {
    if (!lightbox.classList.contains("open")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });

  const requested = new URLSearchParams(window.location.search).get("filter");
  const initial = ["weddings", "portraits", "creative"].includes(requested) ? requested : "all";
  filters.forEach(function (btn) {
    btn.setAttribute("aria-pressed", String(btn.getAttribute("data-filter") === initial));
  });
  render(initial);
})();
