/* Hydrate editable site copy from GET /api/content.
   Static HTML remains the fallback if the API is unavailable or still seeded. */
(function () {
  const PREVIEW_KEY = "pa_content_preview";

  function pageKey() {
    const path = (window.location.pathname || "/").replace(/\/+$/, "") || "/";
    if (path === "/" || path === "/index.html") return "home";
    if (path.indexOf("/weddings") === 0) return "weddings";
    if (path.indexOf("/creative") === 0) return "creative";
    if (path.indexOf("/portfolio") === 0) return "portfolio";
    if (path.indexOf("/inquire") === 0) return "inquire";
    return "";
  }

  function phoneTel(display) {
    const digits = String(display || "").replace(/\D/g, "");
    if (digits.length === 10) return "+1" + digits;
    if (digits.length === 11 && digits.charAt(0) === "1") return "+" + digits;
    if (digits.length >= 10) return "+" + digits;
    return "";
  }

  function setPlain(el, value) {
    if (!el) return;
    const text = String(value == null ? "" : value);
    el.textContent = "";
    const parts = text.split("\n");
    parts.forEach(function (part, index) {
      if (index) el.appendChild(document.createElement("br"));
      el.appendChild(document.createTextNode(part));
    });
  }

  function currentPlain(el) {
    if (!el) return "";
    return String(el.innerText || el.textContent || "").replace(/\u00a0/g, " ").trim();
  }

  function applyField(el, value) {
    if (!el || value == null || value === "") return;
    const next = String(value);
    const designed = el.children.length > 0;
    const current = currentPlain(el).replace(/\s+/g, " ");
    const normalized = next.replace(/\s+/g, " ").trim();
    if (designed && current === normalized) return;
    setPlain(el, next);
  }

  function applySeo(page) {
    if (!page) return;
    if (page.seoTitle) {
      document.title = page.seoTitle;
      setMeta('meta[property="og:title"]', page.seoTitle);
      setMeta('meta[name="twitter:title"]', page.seoTitle);
    }
    if (page.seoDescription) {
      setMeta('meta[name="description"]', page.seoDescription);
      setMeta('meta[property="og:description"]', page.seoDescription);
      setMeta('meta[name="twitter:description"]', page.seoDescription);
    }
  }

  function setMeta(selector, value) {
    const el = document.querySelector(selector);
    if (el) el.setAttribute("content", value);
  }

  function applySite(site) {
    if (!site) return;
    document.querySelectorAll("[data-site]").forEach(function (el) {
      const key = el.getAttribute("data-site");
      if (key === "phone") {
        const tel = phoneTel(site.phoneDisplay);
        const link = el.tagName === "A" ? el : el.querySelector("a");
        if (link) {
          link.textContent = site.phoneDisplay;
          if (tel) link.setAttribute("href", "tel:" + tel);
        } else {
          setPlain(el, site.phoneDisplay);
        }
        return;
      }
      if (key === "email") {
        const row = el.closest("[data-email-row]") || el;
        if (!site.email) {
          row.hidden = true;
          return;
        }
        row.hidden = false;
        const link = el.tagName === "A" ? el : el.querySelector("a");
        if (link) {
          link.textContent = site.email;
          link.setAttribute("href", "mailto:" + site.email);
        } else {
          setPlain(el, site.email);
        }
        return;
      }
      if (key === "instagram") {
        setSocial(el, site.instagramUrl, site.instagramHandle);
        return;
      }
      if (key === "tiktok") {
        setSocial(el, site.tiktokUrl, site.tiktokHandle);
        return;
      }
      if (key === "facebook") {
        setSocial(el, site.facebookUrl, site.facebookLabel);
        return;
      }
      if (site[key]) applyField(el, site[key]);
    });

    document.querySelectorAll('a[href*="instagram.com"]').forEach(function (link) {
      if (site.instagramUrl) link.setAttribute("href", site.instagramUrl);
    });
    document.querySelectorAll('a[href*="tiktok.com"]').forEach(function (link) {
      if (site.tiktokUrl) link.setAttribute("href", site.tiktokUrl);
    });
    document.querySelectorAll('a[href*="facebook.com"]').forEach(function (link) {
      if (site.facebookUrl) link.setAttribute("href", site.facebookUrl);
    });

    updateJsonLd(site);
  }

  function setSocial(el, url, label) {
    const link = el.tagName === "A" ? el : el.querySelector("a");
    if (link) {
      if (url) link.setAttribute("href", url);
      if (label) link.textContent = label;
    } else if (label) {
      setPlain(el, label);
    }
  }

  function updateJsonLd(site) {
    const script = document.querySelector('script[type="application/ld+json"]');
    if (!script) return;
    try {
      const data = JSON.parse(script.textContent);
      const tel = phoneTel(site.phoneDisplay);
      if (tel) data.telephone = tel;
      data.sameAs = [site.instagramUrl, site.tiktokUrl, site.facebookUrl].filter(Boolean);
      script.textContent = JSON.stringify(data);
    } catch (err) {}
  }

  function applyPageFields(page) {
    if (!page) return;
    document.querySelectorAll("[data-field]").forEach(function (el) {
      const key = el.getAttribute("data-field");
      if (page[key] != null) applyField(el, page[key]);
    });
  }

  function applyAbout(page) {
    const section = document.getElementById("aboutStudio");
    if (!section || !page) return;
    const heading = section.querySelector("[data-field='aboutHeading']");
    const text = section.querySelector("[data-field='aboutText']");
    if (!page.aboutText) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    applyField(heading, page.aboutHeading);
    applyField(text, page.aboutText);
  }

  function applyRange(page) {
    if (!page || !Array.isArray(page.rangeCards)) return;
    document.querySelectorAll("[data-range-card]").forEach(function (card, index) {
      const item = page.rangeCards[index];
      if (!item) return;
      applyField(card.querySelector("[data-range-title]"), item.title);
      applyField(card.querySelector("[data-range-text]"), item.text);
    });
  }

  function applyPricing(content) {
    const root = document.getElementById("collectionsRoot");
    const pricing = content && content.pricing;
    const page = content && content.pages && content.pages.weddings;
    if (!root || !pricing) return;

    const tag = document.querySelector("[data-field='heroTag']");
    if (tag && pricing.guideYear) {
      const customTag = page && page.heroTag ? page.heroTag : "";
      if (customTag && !/^Collections & Investment Guide \d{4}$/.test(customTag)) {
        applyField(tag, customTag);
      } else {
        applyField(tag, "Collections & Investment Guide " + pricing.guideYear);
      }
    }

    root.innerHTML = "";
    (pricing.collections || []).forEach(function (item, index, list) {
      const article = document.createElement("article");
      article.className = "collection";

      const number = document.createElement("div");
      number.className = "collection-number";
      setPlain(number, item.number);
      const title = document.createElement("div");
      title.className = "collection-title";
      setPlain(title, item.name);
      const subtitle = document.createElement("div");
      subtitle.className = "collection-subtitle";
      setPlain(subtitle, item.subtitle);

      const body = document.createElement("div");
      body.className = "collection-body";
      const includes = document.createElement("div");
      includes.className = "collection-includes";
      const ul = document.createElement("ul");
      (item.inclusions || []).forEach(function (line) {
        const li = document.createElement("li");
        setPlain(li, line);
        ul.appendChild(li);
      });
      includes.appendChild(ul);

      const priceWrap = document.createElement("div");
      priceWrap.className = "collection-pricing";
      const label = document.createElement("div");
      label.className = "investment-label";
      label.textContent = "Investment";
      const amount = document.createElement("div");
      amount.className = "investment-amount";
      setPlain(amount, item.price);
      const alt = document.createElement("div");
      alt.className = "investment-alt";
      setPlain(alt, item.payment);
      if (item.showVideoLink) {
        alt.appendChild(document.createElement("br"));
        const link = document.createElement("a");
        link.href = "#video-addons";
        link.textContent = "Video add-ons below";
        alt.appendChild(link);
      }
      priceWrap.appendChild(label);
      priceWrap.appendChild(amount);
      priceWrap.appendChild(alt);
      body.appendChild(includes);
      body.appendChild(priceWrap);

      article.appendChild(number);
      article.appendChild(title);
      article.appendChild(subtitle);
      article.appendChild(body);
      if (index < list.length - 1) {
        const divider = document.createElement("div");
        divider.className = "collection-divider";
        article.appendChild(divider);
      }
      root.appendChild(article);
    });

    const addonsRoot = document.getElementById("addonsRoot");
    if (addonsRoot) {
      addonsRoot.innerHTML = "";
      (pricing.addons || []).forEach(function (item, index) {
        const article = document.createElement("article");
        article.className = "enhancement-item";
        if (index === 0) article.id = "video-addons";
        const name = document.createElement("div");
        name.className = "enhancement-name";
        setPlain(name, item.name);
        const desc = document.createElement("div");
        desc.className = "enhancement-desc";
        setPlain(desc, item.description);
        const price = document.createElement("div");
        price.className = "enhancement-price";
        setPlain(price, item.price);
        article.appendChild(name);
        article.appendChild(desc);
        article.appendChild(price);
        addonsRoot.appendChild(article);
      });
    }

    const note = document.querySelector("[data-pricing-note]");
    if (note) applyField(note, pricing.note);
    const payment = document.querySelector("[data-pricing-payment]");
    if (payment) {
      const location = content.site && content.site.locationNote ? content.site.locationNote : "";
      setPlain(payment, pricing.paymentNote + (location ? "\n" + location : ""));
    }
  }

  function applyHeroImage(content, key) {
    const slot = content && content.images && content.images[key];
    if (!slot || !slot.src) return;
    const gallery = document.querySelector("[data-hero-slideshow]");
    if (!gallery) return;
    const wrap = gallery.querySelector(".hero-media") || gallery;
    const existing = Array.from(wrap.querySelectorAll(".hero-slide"));
    let match = existing.find(function (img) { return img.getAttribute("src") === slot.src; });
    if (!match) {
      match = document.createElement("img");
      match.className = "hero-slide";
      match.src = slot.src;
      match.alt = slot.alt || "Photograph";
    }
    existing.forEach(function (slide) { slide.classList.remove("is-active"); });
    match.classList.add("is-active");
    const first = wrap.querySelector(".hero-slide");
    if (first && first !== match) wrap.insertBefore(match, first);
    else if (!first) wrap.appendChild(match);
  }

  function applyContent(payload) {
    if (!payload || typeof payload !== "object") return;
    const preview = new URLSearchParams(window.location.search).get("preview") === "content";
    if (payload.seeded && !preview) return;

    const key = pageKey();
    const page = key && payload.pages ? payload.pages[key] : null;
    applySeo(page);
    applySite(payload.site);
    applyPageFields(page);
    if (key === "home") applyAbout(page);
    if (key === "creative") applyRange(page);
    if (key === "weddings") applyPricing(payload);
    if (key === "inquire") {
      const note = document.querySelector("[data-inquire-note]");
      if (note && page) {
        const location = payload.site && payload.site.locationNote ? payload.site.locationNote : "";
        setPlain(note, page.contactNote + (location ? "\n" + location : ""));
      }
    }
    if (key === "home") applyHeroImage(payload, "homeHero");
    if (key === "weddings") applyHeroImage(payload, "weddingsHero");
    if (key === "creative") applyHeroImage(payload, "creativeHero");
    window.PA_CONTENT = payload;
  }

  function readPreview() {
    try {
      const raw = sessionStorage.getItem(PREVIEW_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function load() {
    const preview = new URLSearchParams(window.location.search).get("preview") === "content";
    if (preview) {
      const draft = readPreview();
      if (draft) {
        applyContent(Object.assign({}, draft, { seeded: false }));
        return Promise.resolve(draft);
      }
    }
    return fetch("/api/content", { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("content unavailable");
        return res.json();
      })
      .then(function (payload) {
        applyContent(payload);
        return payload;
      })
      .catch(function () {
        return null;
      });
  }

  const ready = window.PA_PORTFOLIO_READY && typeof window.PA_PORTFOLIO_READY.then === "function"
    ? window.PA_PORTFOLIO_READY.then(load, load)
    : load();

  window.PA_CONTENT_READY = ready;
})();
