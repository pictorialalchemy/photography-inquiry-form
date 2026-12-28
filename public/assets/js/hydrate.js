/* Hydrate carousels and category cards from GET /api/portfolio.
   Static HTML remains the fallback if the API is unavailable. */
(function () {
  function isPublished(photo) {
    return photo && photo.hidden !== true;
  }

  function featuredPhotos(manifest, key) {
    return (manifest.photos || []).filter(function (photo) {
      return isPublished(photo) && photo.featured && photo.featured[key];
    });
  }

  function replaceSlides(gallery, photos) {
    const wrap = gallery.querySelector(".hero-media") || gallery;
    if (!wrap || !photos.length) return;
    wrap.querySelectorAll(".hero-slide").forEach(function (slide) {
      slide.remove();
    });
    const firstControl = wrap.querySelector(".carousel-btn, .hero-arrow, .hero-prev");
    photos.forEach(function (photo, index) {
      const img = document.createElement("img");
      img.className = "hero-slide" + (index === 0 ? " is-active" : "");
      img.src = photo.src;
      img.alt = photo.alt || photo.title || "Photograph";
      if (firstControl) wrap.insertBefore(img, firstControl);
      else wrap.appendChild(img);
    });
  }

  const DEFAULT_PORTFOLIO_COVER = {
    src: "/assets/images/portfolio/portfolio-cover.webp",
    alt: "Portrait of Alex Martinez outdoors in a burgundy coat among autumn trees",
  };

  function applyPortfolioCover(manifest) {
    const img = document.getElementById("portfolioCoverImage");
    if (!img) return;
    const cover = manifest && manifest.portfolioCover;
    img.src = (cover && cover.src) || DEFAULT_PORTFOLIO_COVER.src;
    img.alt = (cover && cover.alt) || DEFAULT_PORTFOLIO_COVER.alt;
  }

  function updateCards(selector, photos) {
    const cards = document.querySelectorAll(selector);
    cards.forEach(function (card, index) {
      const photo = photos[index];
      const img = card.querySelector("img");
      if (!photo || !img) return;
      img.src = photo.src;
      img.alt = photo.alt || photo.title || img.alt;
    });
  }

  window.PA_PORTFOLIO_READY = fetch("/api/portfolio", { cache: "no-store" })
    .then(function (res) {
      if (!res.ok) throw new Error("portfolio unavailable");
      return res.json();
    })
    .then(function (manifest) {
      if (!manifest || !Array.isArray(manifest.photos)) throw new Error("invalid manifest");
      window.PA_MANIFEST = manifest;
      applyPortfolioCover(manifest);

      document.querySelectorAll("[data-hero-slideshow]").forEach(function (gallery) {
        const key = gallery.getAttribute("data-carousel") || "home";
        replaceSlides(gallery, featuredPhotos(manifest, key));
      });

      const homeWeddings = featuredPhotos(manifest, "weddings");
      const homeCreative = featuredPhotos(manifest, "creative");
      const publishedPhotos = (manifest.photos || []).filter(isPublished);
      updateCards(
        '.category-card[data-category-card="weddings"], .category-card[href="/weddings"], .category-card[href="/portfolio?filter=weddings"]',
        homeWeddings
      );
      updateCards(
        '.category-card[data-category-card="creative"], .category-card[href="/creative"], .category-card[href="/portfolio?filter=creative"]:not([data-creative-fade])',
        homeCreative.length ? homeCreative : publishedPhotos
      );
      const portfolioCard = document.querySelector('.category-card[href="/portfolio"] img');
      if (portfolioCard) {
        const cover = manifest.portfolioCover;
        portfolioCard.src = (cover && cover.src) || DEFAULT_PORTFOLIO_COVER.src;
        portfolioCard.alt = (cover && (cover.alt || cover.title)) || DEFAULT_PORTFOLIO_COVER.alt;
      }

      return manifest;
    })
    .catch(function () {
      return null;
    });
})();
