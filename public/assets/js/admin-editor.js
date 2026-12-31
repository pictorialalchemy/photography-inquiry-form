(function () {
  const studioNav = document.getElementById("studioNav");
  const managerView = document.getElementById("managerView");
  const editorView = document.getElementById("editorView");
  const editorRoot = document.getElementById("editorRoot");
  const addPhotosBtn = document.getElementById("addPhotosBtn");
  const previewBtn = document.getElementById("previewBtn");
  const historyBtn = document.getElementById("historyBtn");
  const pickerBackdrop = document.getElementById("pickerBackdrop");
  const photoPicker = document.getElementById("photoPicker");
  const pickerGrid = document.getElementById("pickerGrid");
  const pickerCloseBtn = document.getElementById("pickerCloseBtn");
  const pickerClearBtn = document.getElementById("pickerClearBtn");
  const PREVIEW_KEY = "pa_content_preview";

  const PAGE_TABS = [
    ["home", "Home"],
    ["weddings", "Wedding"],
    ["creative", "Creative"],
    ["portfolio", "Portfolio"],
    ["inquire", "Contact"],
  ];

  let content = null;
  let savedSnapshot = "";
  let versions = [];
  let section = "photos";
  let pageTab = "home";
  let pickerHandler = null;
  let loaded = false;

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function snapshotOf(value) {
    return JSON.stringify(value || {});
  }

  function isDirty() {
    return Boolean(savedSnapshot) && snapshotOf(content) !== savedSnapshot;
  }

  function markSaved() {
    savedSnapshot = snapshotOf(content);
    notify();
  }

  function notify() {
    if (window.PA_ADMIN && typeof window.PA_ADMIN.refreshSave === "function") {
      window.PA_ADMIN.refreshSave();
    }
  }

  async function api(path, options) {
    const res = await fetch(path, Object.assign({ credentials: "same-origin", cache: "no-store" }, options || {}));
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      const error = new Error(data.error || "Request failed.");
      error.status = res.status;
      throw error;
    }
    return data;
  }

  function fieldValue(path) {
    return path.split(".").reduce(function (acc, key) {
      return acc && acc[key] != null ? acc[key] : "";
    }, content);
  }

  function setPath(path, value) {
    const parts = path.split(".");
    let cursor = content;
    for (let i = 0; i < parts.length - 1; i++) {
      const key = parts[i];
      if (!cursor[key] || typeof cursor[key] !== "object") cursor[key] = {};
      cursor = cursor[key];
    }
    cursor[parts[parts.length - 1]] = value;
    notify();
  }

  function hintFor(max, value) {
    if (!max) return "";
    return String(value || "").length + " / " + max;
  }

  function addField(parent, spec) {
    const wrap = document.createElement("div");
    wrap.className = "editor-field";
    const label = document.createElement("label");
    const name = document.createElement("span");
    name.textContent = spec.label;
    const hint = document.createElement("span");
    hint.className = "editor-hint";
    label.appendChild(name);
    label.appendChild(hint);
    wrap.appendChild(label);

    const input = spec.multiline ? document.createElement("textarea") : document.createElement("input");
    if (!spec.multiline) input.type = spec.type || "text";
    if (spec.max) input.maxLength = spec.max;
    input.value = fieldValue(spec.path);
    hint.textContent = hintFor(spec.max, input.value);
    input.addEventListener("input", function () {
      setPath(spec.path, input.value);
      hint.textContent = hintFor(spec.max, input.value);
    });
    wrap.appendChild(input);
    parent.appendChild(wrap);
    return input;
  }

  function addGroup(title) {
    const group = document.createElement("section");
    group.className = "editor-group";
    const heading = document.createElement("h2");
    heading.textContent = title;
    group.appendChild(heading);
    editorRoot.appendChild(group);
    return group;
  }

  function addHeroPicker(parent, slotKey, label) {
    const slot = (content.images && content.images[slotKey]) || { src: "", alt: "", r2Key: "" };
    const row = document.createElement("div");
    row.className = "hero-pick";
    if (slot.src) {
      const img = document.createElement("img");
      img.src = slot.src;
      img.alt = slot.alt || label;
      row.appendChild(img);
    } else {
      const empty = document.createElement("div");
      empty.className = "hero-pick-empty";
      empty.textContent = "Auto";
      row.appendChild(empty);
    }
    const copy = document.createElement("div");
    copy.className = "hero-pick-copy";
    const title = document.createElement("p");
    title.textContent = slot.src ? (slot.alt || "Selected photograph") : "Using the page slideshow";
    copy.appendChild(title);
    const actions = document.createElement("div");
    const choose = document.createElement("button");
    choose.type = "button";
    choose.className = "text-btn";
    choose.textContent = "Choose photograph";
    choose.addEventListener("click", function () {
      openPicker(function (photo) {
        content.images[slotKey] = photo
          ? { src: photo.src, alt: photo.alt || photo.title || "Photograph", r2Key: photo.r2Key || "" }
          : { src: "", alt: "", r2Key: "" };
        notify();
        render();
      });
    });
    actions.appendChild(choose);
    copy.appendChild(actions);
    row.appendChild(copy);
    parent.appendChild(row);
  }

  function renderPages() {
    const tabs = document.createElement("div");
    tabs.className = "page-tabs";
    PAGE_TABS.forEach(function (tab) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = tab[1];
      btn.setAttribute("aria-pressed", String(pageTab === tab[0]));
      btn.addEventListener("click", function () {
        pageTab = tab[0];
        render();
      });
      tabs.appendChild(btn);
    });
    editorRoot.appendChild(tabs);

    if (pageTab === "home") {
      const hero = addGroup("Home hero");
      addHeroPicker(hero, "homeHero", "Home hero photograph");
      addField(hero, { path: "pages.home.heroLabel", label: "Small heading", max: 80 });
      addField(hero, { path: "pages.home.heroTitle", label: "Headline", max: 160, multiline: true });
      addField(hero, { path: "pages.home.heroSub", label: "Subheadline", max: 320, multiline: true });
      addField(hero, { path: "pages.home.heroTag", label: "Tag line", max: 80 });
      const portals = addGroup("Homepage sections");
      addField(portals, { path: "pages.home.weddingPortalLabel", label: "Wedding card label", max: 60 });
      addField(portals, { path: "pages.home.weddingPortalTitle", label: "Wedding card title", max: 80 });
      addField(portals, { path: "pages.home.weddingPortalText", label: "Wedding card text", max: 280, multiline: true });
      addField(portals, { path: "pages.home.weddingPortalCta", label: "Wedding card link", max: 60 });
      addField(portals, { path: "pages.home.creativePortalLabel", label: "Creative card label", max: 60 });
      addField(portals, { path: "pages.home.creativePortalTitle", label: "Creative card title", max: 80 });
      addField(portals, { path: "pages.home.creativePortalText", label: "Creative card text", max: 280, multiline: true });
      addField(portals, { path: "pages.home.creativePortalCta", label: "Creative card link", max: 60 });
      addField(portals, { path: "pages.home.galleryLabel", label: "Gallery heading", max: 80 });
      addField(portals, { path: "pages.home.categoryLabel", label: "Category heading", max: 80 });
      const about = addGroup("About");
      addField(about, { path: "pages.home.aboutHeading", label: "About heading", max: 80 });
      addField(about, { path: "pages.home.aboutText", label: "About text", max: 800, multiline: true });
    }

    if (pageTab === "weddings") {
      const hero = addGroup("Wedding hero");
      addHeroPicker(hero, "weddingsHero", "Wedding hero photograph");
      addField(hero, { path: "pages.weddings.heroLabel", label: "Small heading", max: 80 });
      addField(hero, { path: "pages.weddings.heroTitle", label: "Headline", max: 160, multiline: true });
      addField(hero, { path: "pages.weddings.heroSub", label: "Subheadline", max: 320, multiline: true });
      addField(hero, { path: "pages.weddings.heroTag", label: "Guide label", max: 80 });
      addField(hero, { path: "pages.weddings.galleryLabel", label: "Gallery heading", max: 80 });
      const contact = addGroup("Wedding contact close");
      addField(contact, { path: "pages.weddings.contactHeading", label: "Small heading", max: 60 });
      addField(contact, { path: "pages.weddings.contactTitle", label: "Headline", max: 80 });
      addField(contact, { path: "pages.weddings.contactTagline", label: "Invitation text", max: 240, multiline: true });
      addField(contact, { path: "pages.weddings.contactCta", label: "Button text", max: 40 });
    }

    if (pageTab === "creative") {
      const hero = addGroup("Creative hero");
      addHeroPicker(hero, "creativeHero", "Creative hero photograph");
      addField(hero, { path: "pages.creative.heroLabel", label: "Small heading", max: 80 });
      addField(hero, { path: "pages.creative.heroTitle", label: "Headline", max: 160, multiline: true });
      addField(hero, { path: "pages.creative.heroSub", label: "Subheadline", max: 360, multiline: true });
      addField(hero, { path: "pages.creative.heroTag", label: "Tag line", max: 80 });
      addField(hero, { path: "pages.creative.galleryLabel", label: "Gallery heading", max: 80 });
      const range = addGroup("Creative range");
      addField(range, { path: "pages.creative.rangeLabel", label: "Section label", max: 60 });
      (content.pages.creative.rangeCards || []).forEach(function (_card, index) {
        addField(range, { path: "pages.creative.rangeCards." + index + ".title", label: "Card " + (index + 1) + " title", max: 60 });
        addField(range, { path: "pages.creative.rangeCards." + index + ".text", label: "Card " + (index + 1) + " text", max: 240, multiline: true });
      });
      addField(range, { path: "pages.creative.stripLabel", label: "Photo strip heading", max: 80 });
      addField(range, { path: "pages.creative.stripCta", label: "Portfolio link", max: 60 });
    }

    if (pageTab === "portfolio") {
      const hero = addGroup("Portfolio cover");
      const note = document.createElement("p");
      note.className = "editor-lede";
      note.textContent = "The framed photograph at the top of Portfolio is set in Photos, under Portfolio Cover.";
      hero.appendChild(note);
      addField(hero, { path: "pages.portfolio.heroLabel", label: "Small heading", max: 80 });
      addField(hero, { path: "pages.portfolio.heroTitle", label: "Headline", max: 80 });
      addField(hero, { path: "pages.portfolio.heroSub", label: "Subheadline", max: 280, multiline: true });
      addField(hero, { path: "pages.portfolio.heroTag", label: "Tag line", max: 80 });
      addField(hero, { path: "pages.portfolio.inquireCta", label: "Inquiry link", max: 60 });
    }

    if (pageTab === "inquire") {
      const contact = addGroup("Contact page");
      addField(contact, { path: "pages.inquire.contactHeading", label: "Small heading", max: 60 });
      addField(contact, { path: "pages.inquire.contactTitle", label: "Headline", max: 80 });
      addField(contact, { path: "pages.inquire.contactTagline", label: "Invitation text", max: 240, multiline: true });
      addField(contact, { path: "pages.inquire.contactNote", label: "Reply note", max: 120 });
    }
  }

  function renderPricing() {
    const guide = addGroup("Investment guide");
    addField(guide, { path: "pricing.guideYear", label: "Guide year", max: 8 });
    addField(guide, { path: "pages.weddings.collectionsLabel", label: "Collections label", max: 60 });
    addField(guide, { path: "pages.weddings.addonsLabel", label: "Add-ons label", max: 60 });
    addField(guide, { path: "pages.weddings.addonsTitle", label: "Add-ons heading", max: 80 });

    (content.pricing.collections || []).forEach(function (item, index) {
      const group = addGroup(item.name || ("Collection " + (index + 1)));
      addField(group, { path: "pricing.collections." + index + ".number", label: "Collection label", max: 40 });
      addField(group, { path: "pricing.collections." + index + ".name", label: "Name", max: 80 });
      addField(group, { path: "pricing.collections." + index + ".subtitle", label: "Subtitle", max: 120 });
      addField(group, { path: "pricing.collections." + index + ".price", label: "Price", max: 24 });
      addField(group, { path: "pricing.collections." + index + ".payment", label: "Payment note", max: 120 });
      const inclusions = addField(group, {
        path: "pricing.collections." + index + ".inclusionsText",
        label: "Inclusions, one per line",
        max: 800,
        multiline: true,
      });
      inclusions.value = (item.inclusions || []).join("\n");
      const hint = inclusions.parentNode.querySelector(".editor-hint");
      if (hint) hint.textContent = hintFor(800, inclusions.value);
      inclusions.addEventListener("input", function () {
        content.pricing.collections[index].inclusions = inclusions.value.split("\n").map(function (line) {
          return line.trim();
        }).filter(Boolean);
        notify();
      });
    });

    (content.pricing.addons || []).forEach(function (item, index) {
      const group = addGroup(item.name || ("Add-on " + (index + 1)));
      addField(group, { path: "pricing.addons." + index + ".name", label: "Name", max: 80 });
      addField(group, { path: "pricing.addons." + index + ".price", label: "Price", max: 24 });
      addField(group, { path: "pricing.addons." + index + ".description", label: "Description", max: 320, multiline: true });
    });

    const notes = addGroup("Pricing notes");
    addField(notes, { path: "pricing.note", label: "Collections note", max: 600, multiline: true });
    addField(notes, { path: "pricing.paymentNote", label: "Payment reminder", max: 200 });
  }

  function renderContact() {
    const details = addGroup("Studio details");
    addField(details, { path: "site.phoneDisplay", label: "Phone", max: 40 });
    addField(details, { path: "site.email", label: "Email", max: 120, type: "email" });
    addField(details, { path: "site.serviceArea", label: "Service area", max: 80 });
    addField(details, { path: "site.locationHome", label: "Homepage location", max: 140 });
    addField(details, { path: "site.locationShort", label: "Short location", max: 140 });
    addField(details, { path: "site.locationNote", label: "Location note", max: 160 });
    addField(details, { path: "site.footerLine", label: "Footer line", max: 120 });
    const social = addGroup("Social");
    addField(social, { path: "site.instagramHandle", label: "Instagram handle", max: 60 });
    addField(social, { path: "site.instagramUrl", label: "Instagram link", max: 240 });
    addField(social, { path: "site.tiktokHandle", label: "TikTok handle", max: 60 });
    addField(social, { path: "site.tiktokUrl", label: "TikTok link", max: 240 });
    addField(social, { path: "site.facebookLabel", label: "Facebook name", max: 80 });
    addField(social, { path: "site.facebookUrl", label: "Facebook link", max: 240 });
  }

  function renderSeo() {
    PAGE_TABS.forEach(function (tab) {
      const group = addGroup(tab[1]);
      addField(group, { path: "pages." + tab[0] + ".seoTitle", label: "Page title", max: 70 });
      addField(group, { path: "pages." + tab[0] + ".seoDescription", label: "Search description", max: 180, multiline: true });
    });
  }

  function render() {
    if (!editorRoot || !content) return;
    editorRoot.innerHTML = "";
    const kicker = document.createElement("p");
    kicker.className = "editor-kicker";
    const title = document.createElement("h1");
    title.className = "editor-title";
    const lede = document.createElement("p");
    lede.className = "editor-lede";
    const state = document.createElement("p");
    state.className = "save-state";
    state.textContent = isDirty() ? "Unsaved changes" : "All changes saved";

    if (section === "pages") {
      kicker.textContent = "Pages";
      title.textContent = "Words on the site";
      lede.textContent = "Edit headlines, introductions, and the photographs that open each page.";
    } else if (section === "pricing") {
      kicker.textContent = "Pricing";
      title.textContent = "Collections and add-ons";
      lede.textContent = "Update names, prices, and what each wedding collection includes.";
    } else if (section === "contact") {
      kicker.textContent = "Contact";
      title.textContent = "Contact and social";
      lede.textContent = "These details appear in the footer, contact blocks, and inquiry pages.";
    } else {
      kicker.textContent = "SEO";
      title.textContent = "Search listings";
      lede.textContent = "Titles and descriptions used by Google and shared links. Around 60 characters for a title, 155 for a description.";
    }

    editorRoot.appendChild(kicker);
    editorRoot.appendChild(title);
    editorRoot.appendChild(lede);
    editorRoot.appendChild(state);

    if (section === "pages") renderPages();
    if (section === "pricing") renderPricing();
    if (section === "contact") renderContact();
    if (section === "seo") renderSeo();
  }

  function setSection(next) {
    section = next;
    const photos = section === "photos";
    if (managerView) managerView.hidden = !photos;
    if (editorView) editorView.hidden = photos;
    if (addPhotosBtn) addPhotosBtn.hidden = !photos;
    if (previewBtn) previewBtn.hidden = photos;
    if (historyBtn) historyBtn.hidden = photos;
    if (studioNav) {
      studioNav.querySelectorAll("button[data-section]").forEach(function (btn) {
        btn.setAttribute("aria-pressed", String(btn.getAttribute("data-section") === section));
      });
    }
    if (!photos) render();
  }

  function openPicker(handler) {
    pickerHandler = handler;
    pickerGrid.innerHTML = "";
    const photos = window.PA_ADMIN && window.PA_ADMIN.photos ? window.PA_ADMIN.photos() : [];
    photos.filter(function (photo) { return photo && photo.hidden !== true; }).forEach(function (photo) {
      const btn = document.createElement("button");
      btn.type = "button";
      const img = document.createElement("img");
      img.src = photo.src;
      img.alt = photo.alt || photo.title || "Photograph";
      btn.appendChild(img);
      btn.addEventListener("click", function () {
        const run = pickerHandler;
        closePicker();
        if (run) run(photo);
      });
      pickerGrid.appendChild(btn);
    });
    pickerBackdrop.hidden = false;
    photoPicker.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closePicker() {
    pickerHandler = null;
    pickerBackdrop.hidden = true;
    photoPicker.hidden = true;
    document.body.style.overflow = "";
  }

  function previewPath() {
    if (section === "pricing" || pageTab === "weddings") return "/weddings";
    if (pageTab === "creative") return "/creative";
    if (pageTab === "portfolio") return "/portfolio";
    if (section === "contact" || pageTab === "inquire") return "/inquire";
    return "/";
  }

  function openPreview() {
    try {
      sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(content));
    } catch (err) {}
    window.open(previewPath() + "?preview=content", "_blank", "noopener");
  }

  function openHistory() {
    if (!versions.length) {
      if (window.PA_ADMIN) window.PA_ADMIN.toast("No earlier versions yet");
      return;
    }
    if (window.PA_ADMIN && window.PA_ADMIN.choose) {
      window.PA_ADMIN.choose("Restore a previous version", versions.map(function (item) {
        return { value: item.id, label: formatVersion(item) };
      }), async function (versionId) {
        if (!window.confirm("Restore this version? Current unsaved edits will be replaced.")) return;
        try {
          const result = await api("/api/admin/content", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "restore", versionId: versionId }),
          });
          content = result.content;
          versions = result.versions || [];
          markSaved();
          render();
          if (window.PA_ADMIN) window.PA_ADMIN.toast("Previous version restored");
        } catch (err) {
          if (window.PA_ADMIN) window.PA_ADMIN.toast(err.message);
        }
      });
    }
  }

  function formatVersion(item) {
    const date = item && item.updatedAt ? new Date(item.updatedAt) : null;
    if (!date || Number.isNaN(date.getTime())) return "Saved version";
    return date.toLocaleString();
  }

  async function load() {
    const result = await api("/api/admin/content");
    content = result.content;
    versions = result.versions || [];
    loaded = true;
    markSaved();
    if (studioNav) studioNav.hidden = false;
    setSection(section);
  }

  async function save() {
    if (!loaded || !isDirty()) return content;
    const payload = clone(content);
    (payload.pricing.collections || []).forEach(function (item) {
      delete item.inclusionsText;
    });
    const result = await api("/api/admin/content", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    content = result.content;
    versions = result.versions || [];
    markSaved();
    if (section !== "photos") render();
    return content;
  }

  if (studioNav) {
    studioNav.addEventListener("click", function (e) {
      const btn = e.target.closest("button[data-section]");
      if (!btn) return;
      setSection(btn.getAttribute("data-section"));
    });
  }
  if (previewBtn) previewBtn.addEventListener("click", openPreview);
  if (historyBtn) historyBtn.addEventListener("click", openHistory);
  if (pickerCloseBtn) pickerCloseBtn.addEventListener("click", closePicker);
  if (pickerBackdrop) pickerBackdrop.addEventListener("click", closePicker);
  if (pickerClearBtn) {
    pickerClearBtn.addEventListener("click", function () {
      const run = pickerHandler;
      closePicker();
      if (run) run(null);
    });
  }

  window.PA_EDITOR = {
    load: load,
    save: save,
    isDirty: isDirty,
    content: function () { return content; },
  };
})();
