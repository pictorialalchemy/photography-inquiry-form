/* Filterable portfolio gallery + lightbox */
(function () {
  const grid = document.getElementById("portfolioGrid");
  const filterBar = document.querySelector(".filters");
  const lightbox = document.getElementById("lightbox");
  if (!grid || !lightbox) return;

  let items = Array.isArray(window.PA_PORTFOLIO) ? window.PA_PORTFOLIO.slice() : [];
  let categories = ["creative", "weddings"];
  let visible = items.slice();
  let current = 0;
  let activeFilter = "all";

  function labelFor(category) {
    if (category === "weddings") return "Weddings";
    if (category === "creative") return "Creative";
    return category.replace(/-/g, " ").replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
  }

  function renderFilters() {
    if (!filterBar) return;
    const requested = new URLSearchParams(window.location.search).get("filter");
    filterBar.innerHTML = "";
    ["all"].concat(categories).forEach(function (category) {
      const btn = document.createElement("button");
      btn.className = "filter-btn";
      btn.type = "button";
      btn.setAttribute("data-filter", category);
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = category === "all" ? "All" : labelFor(category);
      btn.addEventListener("click", function () {
        activeFilter = category;
        syncPressed();
        render(category);
      });
      filterBar.appendChild(btn);
    });
    activeFilter = categories.includes(requested) || requested === "all" ? requested : "all";
    if (!requested) activeFilter = "all";
    if (requested && requested !== "all" && !categories.includes(requested)) activeFilter = "all";
    syncPressed();
  }

  function syncPressed() {
    filterBar.querySelectorAll("[data-filter]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-filter") === activeFilter));
    });
  }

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
      const img = document.createElement("img");
      img.src = item.src;
      img.alt = item.alt || item.title || "Photograph";
      img.loading = "lazy";
      btn.appendChild(img);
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

  function boot(manifest) {
    if (manifest && Array.isArray(manifest.photos) && manifest.photos.length) {
      items = manifest.photos.filter(function (photo) { return photo && photo.hidden !== true; });
      categories = Array.isArray(manifest.categories) && manifest.categories.length
        ? manifest.categories
        : ["creative", "weddings"];
    }
    renderFilters();
    render(activeFilter);
  }

  if (window.PA_PORTFOLIO_READY && typeof window.PA_PORTFOLIO_READY.then === "function") {
    window.PA_PORTFOLIO_READY.then(boot, function () { boot(null); });
  } else {
    boot(null);
  }
})();
