(function () {
  const loginView = document.getElementById("loginView");
  const managerView = document.getElementById("managerView");
  const loginNotice = document.getElementById("loginNotice");
  const loginLede = document.getElementById("loginLede");
  const loginMsg = document.getElementById("loginMsg");
  const emailLogin = document.getElementById("emailLogin");
  const passwordForm = document.getElementById("passwordForm");
  const logoutBtn = document.getElementById("logoutBtn");
  const loginHeaderActions = document.getElementById("loginHeaderActions");
  const managerHeaderActions = document.getElementById("managerHeaderActions");
  const photoGrid = document.getElementById("photoGrid");
  const filterTabs = document.getElementById("filterTabs");
  const fileInput = document.getElementById("fileInput");
  const uploadList = document.getElementById("uploadList");
  const toast = document.getElementById("toast");
  const saveBtn = document.getElementById("saveBtn");
  const emptyState = document.getElementById("emptyState");
  const addPhotosBtn = document.getElementById("addPhotosBtn");
  const themeToggle = document.getElementById("themeToggle");
  const selectModeBtn = document.getElementById("selectModeBtn");
  const dropOverlay = document.getElementById("dropOverlay");
  const drawerBackdrop = document.getElementById("drawerBackdrop");
  const editDrawer = document.getElementById("editDrawer");
  const drawerImage = document.getElementById("drawerImage");
  const drawerCaption = document.getElementById("drawerCaption");
  const drawerCategory = document.getElementById("drawerCategory");
  const drawerVisibility = document.getElementById("drawerVisibility");
  const drawerCoverBtn = document.getElementById("drawerCoverBtn");
  const drawerMoveEarlier = document.getElementById("drawerMoveEarlier");
  const drawerMoveLater = document.getElementById("drawerMoveLater");
  const drawerDeleteBtn = document.getElementById("drawerDeleteBtn");
  const drawerCloseBtn = document.getElementById("drawerCloseBtn");
  const bulkBar = document.getElementById("bulkBar");
  const bulkCount = document.getElementById("bulkCount");
  const sheetBackdrop = document.getElementById("sheetBackdrop");
  const choiceSheet = document.getElementById("choiceSheet");
  const choiceTitle = document.getElementById("choiceTitle");
  const choiceList = document.getElementById("choiceList");
  const THEME_KEY = "pa_admin_theme";
  const PLACE_KEYS = [
    ["home", "Home Slideshow"],
    ["weddings", "Weddings Slideshow"],
    ["creative", "Creative Hero Slideshow"],
    ["creativeStrip", "Creative 3-Box Strip"],
  ];

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(THEME_KEY, next); } catch (err) {}
    if (!themeToggle) return;
    const light = next === "light";
    themeToggle.setAttribute("aria-pressed", String(light));
    themeToggle.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
    themeToggle.querySelector(".theme-icon").textContent = light ? "☾" : "☀";
    themeToggle.querySelector(".theme-label").textContent = light ? "Dark" : "Light";
  }

  const DEFAULT_PORTFOLIO_COVER = {
    src: "/assets/images/portfolio/portfolio-cover.webp",
    alt: "Portrait of a man in a burgundy coat outdoors",
    r2Key: "",
  };

  let manifest = { version: 1, categories: ["creative", "weddings"], photos: [], portfolioCover: Object.assign({}, DEFAULT_PORTFOLIO_COVER) };
  let savedSnapshot = "";
  let filter = "all";
  let dragId = null;
  let saving = false;
  let selectMode = false;
  let selectedIds = {};
  let editingId = null;
  let dragDepth = 0;
  let choiceHandler = null;

  function featuredOf(photo) {
    const featured = photo && photo.featured && typeof photo.featured === "object" ? photo.featured : {};
    return {
      home: Boolean(featured.home),
      weddings: Boolean(featured.weddings),
      creative: Boolean(featured.creative),
      creativeStrip: Boolean(featured.creativeStrip),
    };
  }

  function normalizePhoto(photo) {
    photo.featured = featuredOf(photo);
    photo.hidden = Boolean(photo.hidden);
    photo.title = photo.title || "Photograph";
    photo.alt = photo.alt || photo.title;
    return photo;
  }

  function normalizeManifest(value) {
    const next = value && typeof value === "object" ? value : {};
    next.categories = Array.isArray(next.categories) && next.categories.length ? next.categories : ["creative", "weddings"];
    next.photos = Array.isArray(next.photos) ? next.photos.map(normalizePhoto) : [];
    if (!next.portfolioCover) next.portfolioCover = Object.assign({}, DEFAULT_PORTFOLIO_COVER);
    return next;
  }

  function snapshotOf(value) {
    return JSON.stringify({
      categories: value.categories || [],
      photos: value.photos || [],
      portfolioCover: value.portfolioCover || DEFAULT_PORTFOLIO_COVER,
    });
  }

  function currentCover() {
    const cover = manifest.portfolioCover;
    if (!cover || !cover.src) return Object.assign({}, DEFAULT_PORTFOLIO_COVER);
    return cover;
  }

  function photoById(id) {
    return manifest.photos.find(function (photo) { return photo.id === id; }) || null;
  }

  function unsavedCount() {
    let count = 0;
    if (window.PA_EDITOR && window.PA_EDITOR.isDirty && window.PA_EDITOR.isDirty()) count += 1;
    if (!savedSnapshot) return count;
    const saved = JSON.parse(savedSnapshot);
    if (JSON.stringify(saved.portfolioCover || {}) !== JSON.stringify(manifest.portfolioCover || {})) count += 1;
    if (JSON.stringify(saved.categories || []) !== JSON.stringify(manifest.categories || [])) count += 1;
    const savedPhotos = saved.photos || [];
    const currentPhotos = manifest.photos || [];
    const savedById = {};
    savedPhotos.forEach(function (photo, index) {
      savedById[photo.id] = { photo: photo, index: index };
    });
    currentPhotos.forEach(function (photo, index) {
      const previous = savedById[photo.id];
      if (!previous) {
        count += 1;
        return;
      }
      if (previous.index !== index || JSON.stringify(previous.photo) !== JSON.stringify(photo)) count += 1;
      delete savedById[photo.id];
    });
    count += Object.keys(savedById).length;
    return count;
  }

  function markSaved() {
    savedSnapshot = snapshotOf(manifest);
    updateSaveButton();
  }

  function updateSaveButton() {
    const count = unsavedCount();
    const dirty = count > 0;
    saveBtn.disabled = !dirty || saving;
    saveBtn.classList.toggle("is-dirty", dirty);
    saveBtn.textContent = dirty ? "Save · " + count : "Save";
  }

  function renderCoverBar() {
    const preview = document.getElementById("coverPreview");
    const label = document.getElementById("coverLabel");
    if (!preview) return;
    const cover = currentCover();
    preview.src = cover.src;
    preview.alt = cover.alt || DEFAULT_PORTFOLIO_COVER.alt;
    if (label) {
      const isDefault = cover.src === DEFAULT_PORTFOLIO_COVER.src;
      label.textContent = isDefault ? "Default outdoor portrait" : (cover.alt || "Custom portfolio cover");
    }
  }

  function setPortfolioCover(cover) {
    manifest.portfolioCover = {
      src: cover.src,
      alt: cover.alt || DEFAULT_PORTFOLIO_COVER.alt,
      r2Key: cover.r2Key || "",
    };
    renderCoverBar();
    renderGrid();
    if (editingId) fillDrawer(photoById(editingId));
    updateSaveButton();
  }

  function showMsg(el, text, isError) {
    el.hidden = !text;
    el.textContent = text || "";
    el.classList.toggle("error", Boolean(isError));
  }

  function showToast(text) {
    toast.hidden = false;
    toast.textContent = text;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function () { toast.hidden = true; }, 2400);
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

  function labelFor(category) {
    if (category === "weddings") return "Weddings";
    if (category === "creative") return "Creative";
    return category.replace(/-/g, " ").replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
  }

  function captionOf(photo) {
    return photo.title || photo.alt || "Photograph";
  }

  function hasPlacement(photo) {
    const featured = featuredOf(photo);
    return featured.home || featured.weddings || featured.creative || featured.creativeStrip;
  }

  function visiblePhotos() {
    if (filter === "all") return manifest.photos;
    if (filter === "home") return manifest.photos.filter(function (photo) { return featuredOf(photo).home; });
    if (filter === "creativeStrip") return manifest.photos.filter(function (photo) { return featuredOf(photo).creativeStrip; });
    if (filter === "hidden") return manifest.photos.filter(function (photo) { return photo.hidden; });
    return manifest.photos.filter(function (photo) { return photo.category === filter; });
  }

  function countFor(tab) {
    if (tab === "all") return manifest.photos.length;
    if (tab === "home") return manifest.photos.filter(function (photo) { return featuredOf(photo).home; }).length;
    if (tab === "creativeStrip") return manifest.photos.filter(function (photo) { return featuredOf(photo).creativeStrip; }).length;
    if (tab === "hidden") return manifest.photos.filter(function (photo) { return photo.hidden; }).length;
    return manifest.photos.filter(function (photo) { return photo.category === tab; }).length;
  }

  function selectedPhotos() {
    return manifest.photos.filter(function (photo) { return selectedIds[photo.id]; });
  }

  function renderFilters() {
    const tabs = [
      ["all", "All"],
      ["creative", "Creative"],
      ["weddings", "Weddings"],
      ["home", "Home Slideshow"],
      ["creativeStrip", "Creative Strip"],
      ["hidden", "Hidden"],
    ];
    manifest.categories.forEach(function (category) {
      if (category !== "creative" && category !== "weddings") tabs.push([category, labelFor(category)]);
    });
    filterTabs.innerHTML = "";
    tabs.forEach(function (tab) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = tab[1] + " (" + countFor(tab[0]) + ")";
      btn.setAttribute("aria-pressed", String(filter === tab[0]));
      btn.addEventListener("click", function () {
        filter = tab[0];
        renderFilters();
        renderGrid();
      });
      filterTabs.appendChild(btn);
    });
  }

  function neighborId(id, delta) {
    const visible = visiblePhotos();
    const index = visible.findIndex(function (photo) { return photo.id === id; });
    const next = index + delta;
    if (index < 0 || next < 0 || next >= visible.length) return null;
    return visible[next].id;
  }

  function movePhoto(id, delta) {
    const targetId = neighborId(id, delta);
    if (!targetId) return;
    reorderPhotos(id, targetId);
  }

  function reorderPhotos(fromId, toId) {
    const from = manifest.photos.findIndex(function (item) { return item.id === fromId; });
    const to = manifest.photos.findIndex(function (item) { return item.id === toId; });
    if (from < 0 || to < 0 || from === to) return;
    const copy = manifest.photos.slice();
    const moved = copy.splice(from, 1)[0];
    copy.splice(to, 0, moved);
    manifest.photos = copy;
    renderFilters();
    renderGrid();
    if (editingId) fillDrawer(photoById(editingId));
    updateSaveButton();
  }

  function canDragTiles() {
    return window.matchMedia("(hover: hover) and (pointer: fine)").matches && !selectMode;
  }

  function renderGrid() {
    photoGrid.innerHTML = "";
    const photos = visiblePhotos();
    emptyState.hidden = photos.length > 0;
    photos.forEach(function (photo) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "photo-tile" + (photo.hidden ? " is-hidden" : "") + (selectedIds[photo.id] ? " is-selected" : "");
      tile.dataset.id = photo.id;
      tile.setAttribute("aria-label", (selectMode ? "Select " : "Edit ") + captionOf(photo));

      const frame = document.createElement("div");
      frame.className = "photo-frame";
      const img = document.createElement("img");
      img.src = photo.src;
      img.alt = photo.alt || photo.title;
      frame.appendChild(img);

      if (selectMode) {
        const check = document.createElement("span");
        check.className = "select-check";
        check.setAttribute("aria-hidden", "true");
        check.textContent = "✓";
        frame.appendChild(check);
      } else if (photo.hidden) {
        const badge = document.createElement("span");
        badge.className = "hidden-badge";
        badge.textContent = "Hidden";
        frame.appendChild(badge);
      } else if (hasPlacement(photo)) {
        const dot = document.createElement("span");
        dot.className = "status-dot";
        dot.title = "Used in a slideshow or strip";
        frame.appendChild(dot);
      }

      const caption = document.createElement("p");
      caption.className = "photo-caption";
      caption.textContent = captionOf(photo);

      tile.appendChild(frame);
      tile.appendChild(caption);

      tile.addEventListener("click", function () {
        if (selectMode) {
          if (selectedIds[photo.id]) delete selectedIds[photo.id];
          else selectedIds[photo.id] = true;
          renderGrid();
          updateBulkBar();
          return;
        }
        openDrawer(photo.id);
      });

      if (canDragTiles()) {
        tile.draggable = true;
        tile.addEventListener("dragstart", function () {
          dragId = photo.id;
          tile.classList.add("dragging");
        });
        tile.addEventListener("dragend", function () {
          dragId = null;
          tile.classList.remove("dragging");
        });
        tile.addEventListener("dragover", function (e) { e.preventDefault(); });
        tile.addEventListener("drop", function (e) {
          e.preventDefault();
          if (!dragId || dragId === photo.id) return;
          reorderPhotos(dragId, photo.id);
        });
      }

      photoGrid.appendChild(tile);
    });
  }

  function fillCategorySelect(select, value) {
    select.innerHTML = "";
    (manifest.categories.length ? manifest.categories : ["creative", "weddings"]).forEach(function (category) {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = labelFor(category);
      select.appendChild(option);
    });
    select.value = value;
  }

  function fillDrawer(photo) {
    if (!photo) return;
    drawerImage.src = photo.src;
    drawerImage.alt = photo.alt || photo.title || "Photograph";
    drawerCaption.value = captionOf(photo);
    fillCategorySelect(drawerCategory, photo.category);
    drawerVisibility.querySelectorAll("button").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(String(photo.hidden) === btn.getAttribute("data-hidden")));
    });
    document.getElementById("placeHome").checked = featuredOf(photo).home;
    document.getElementById("placeWeddings").checked = featuredOf(photo).weddings;
    document.getElementById("placeCreative").checked = featuredOf(photo).creative;
    document.getElementById("placeCreativeStrip").checked = featuredOf(photo).creativeStrip;
    const isCover = currentCover().src === photo.src;
    drawerCoverBtn.textContent = isCover ? "Current Portfolio Cover" : "Set as Portfolio Cover";
    drawerMoveEarlier.disabled = !neighborId(photo.id, -1);
    drawerMoveLater.disabled = !neighborId(photo.id, 1);
  }

  function openDrawer(id) {
    const photo = photoById(id);
    if (!photo) return;
    editingId = id;
    fillDrawer(photo);
    drawerBackdrop.hidden = false;
    editDrawer.hidden = false;
    document.body.style.overflow = "hidden";
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) drawerCaption.focus();
  }

  function closeDrawer() {
    editingId = null;
    drawerBackdrop.hidden = true;
    editDrawer.hidden = true;
    if (!selectMode) document.body.style.overflow = "";
  }

  function applyCaption(photo, value) {
    const caption = String(value || "").trim() || "Photograph";
    photo.title = caption;
    photo.alt = caption;
  }

  function setSelectMode(on) {
    selectMode = Boolean(on);
    if (!selectMode) selectedIds = {};
    selectModeBtn.setAttribute("aria-pressed", String(selectMode));
    selectModeBtn.textContent = selectMode ? "Selecting" : "Select";
    if (selectMode) closeDrawer();
    renderGrid();
    updateBulkBar();
  }

  function updateBulkBar() {
    const count = selectedPhotos().length;
    bulkBar.hidden = !selectMode;
    bulkCount.textContent = count + " selected";
    document.body.classList.toggle("is-selecting", selectMode);
  }

  function openChoice(title, choices, handler) {
    choiceTitle.textContent = title;
    choiceList.innerHTML = "";
    choiceHandler = handler;
    choices.forEach(function (choice) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = choice.label;
      btn.addEventListener("click", function () {
        const run = choiceHandler;
        closeChoice();
        if (run) run(choice.value);
      });
      choiceList.appendChild(btn);
    });
    sheetBackdrop.hidden = false;
    choiceSheet.hidden = false;
  }

  function closeChoice() {
    choiceHandler = null;
    sheetBackdrop.hidden = true;
    choiceSheet.hidden = true;
  }

  async function deletePhotoById(id) {
    const result = await api("/api/admin/photo", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id }),
    });
    manifest = normalizeManifest(result.manifest);
  }

  function photosDirty() {
    if (!savedSnapshot) return false;
    return snapshotOf(manifest) !== savedSnapshot;
  }

  async function saveManifest() {
    if (saving) return;
    saving = true;
    updateSaveButton();
    try {
      if (photosDirty()) {
        manifest = normalizeManifest(await api("/api/admin/manifest", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(manifest),
        }));
        markSaved();
        renderCoverBar();
        renderFilters();
        renderGrid();
        if (editingId) fillDrawer(photoById(editingId));
      }
      if (window.PA_EDITOR && window.PA_EDITOR.save) await window.PA_EDITOR.save();
      showToast("Saved and live");
    } catch (err) {
      showToast(err.message);
    } finally {
      saving = false;
      updateSaveButton();
    }
  }

  function canvasToWebp(file) {
    return new Promise(function (resolve, reject) {
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = function () {
        const max = 2000;
        let width = image.naturalWidth;
        let height = image.naturalHeight;
        const longEdge = Math.max(width, height);
        if (longEdge > max) {
          const scale = max / longEdge;
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0, width, height);
        canvas.toBlob(function (blob) {
          URL.revokeObjectURL(url);
          if (!blob) {
            reject(new Error("This browser could not convert the image to WebP."));
            return;
          }
          resolve(blob);
        }, "image/webp", 0.84);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read that image."));
      };
      image.src = url;
    });
  }

  function addUploadRow(name) {
    uploadList.hidden = false;
    const row = document.createElement("div");
    row.className = "upload-item";
    row.innerHTML = "<span></span><span>0%</span><div class=\"progress\"><span></span></div>";
    row.children[0].textContent = name;
    uploadList.appendChild(row);
    return {
      setProgress: function (pct) {
        row.children[1].textContent = pct + "%";
        row.children[2].firstChild.style.width = pct + "%";
      },
      done: function (text) {
        row.children[1].textContent = text;
      },
    };
  }

  function uploadBlob(blob, name, row) {
    return new Promise(function (resolve, reject) {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/admin/upload");
      xhr.withCredentials = true;
      xhr.upload.onprogress = function (e) {
        if (e.lengthComputable) row.setProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = function () {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch (err) {}
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.error || "Upload failed."));
      };
      xhr.onerror = function () { reject(new Error("Upload failed.")); };
      const form = new FormData();
      form.append("file", blob, name.replace(/\.[^.]+$/, "") + ".webp");
      xhr.send(form);
    });
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []).filter(function (file) {
      return file && String(file.type || "").indexOf("image/") === 0;
    });
    for (const file of files) {
      const row = addUploadRow(file.name);
      try {
        row.setProgress(8);
        const webp = await canvasToWebp(file);
        row.setProgress(20);
        const uploaded = await uploadBlob(webp, file.name, row);
        const title = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        manifest.photos.unshift({
          id: uploaded.id,
          src: uploaded.src,
          r2Key: uploaded.r2Key,
          title: title,
          alt: title,
          category: manifest.categories[0] || "creative",
          featured: { home: false, weddings: false, creative: false, creativeStrip: false },
          hidden: false,
        });
        row.setProgress(100);
        row.done("Uploaded");
        renderFilters();
        renderGrid();
        updateSaveButton();
      } catch (err) {
        row.done(err.message);
      }
    }
  }

  async function loadManager() {
    manifest = normalizeManifest(await api("/api/portfolio"));
    loginView.hidden = true;
    managerView.hidden = false;
    loginHeaderActions.hidden = true;
    managerHeaderActions.hidden = false;
    markSaved();
    renderCoverBar();
    renderFilters();
    renderGrid();
    if (window.PA_EDITOR && window.PA_EDITOR.load) await window.PA_EDITOR.load();
  }

  async function uploadCoverFile(file) {
    if (!file) return;
    const row = addUploadRow(file.name);
    try {
      row.setProgress(8);
      const webp = await canvasToWebp(file);
      row.setProgress(20);
      const uploaded = await uploadBlob(webp, file.name, row);
      row.setProgress(100);
      row.done("Uploaded");
      setPortfolioCover({
        src: uploaded.src,
        alt: "Portfolio cover photograph",
        r2Key: uploaded.r2Key,
      });
    } catch (err) {
      row.done(err.message);
    }
  }

  async function boot() {
    try {
      const auth = await api("/api/admin/auth");
      if (auth.message) {
        loginNotice.hidden = false;
        loginNotice.textContent = auth.message;
      }
      emailLogin.hidden = !auth.methods.emailCode;
      passwordForm.hidden = !auth.methods.password;
      if (loginLede) {
        if (auth.methods.emailCode && auth.methods.password) {
          loginLede.textContent = "Sign in with a 6-digit email code or the studio password.";
        } else         if (auth.methods.emailCode) {
          loginLede.textContent = "Sign in with a 6-digit email code to edit photographs, pages, and studio details.";
        } else if (auth.methods.password) {
          loginLede.textContent = "Sign in with the studio password to edit photographs, pages, and studio details.";
        }
      }
      if (auth.authenticated) await loadManager();
    } catch (err) {
      showMsg(loginMsg, err.message, true);
    }
  }

  function isFileDrag(event) {
    const types = event.dataTransfer && event.dataTransfer.types;
    if (!types) return false;
    return Array.prototype.indexOf.call(types, "Files") !== -1;
  }

  document.getElementById("requestCodeBtn").addEventListener("click", async function () {
    try {
      const result = await api("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request-code" }),
      });
      showMsg(loginMsg, result.message || "Check the studio email for the code.", false);
    } catch (err) {
      showMsg(loginMsg, err.message, true);
    }
  });

  document.getElementById("codeForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      await api("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify-code", code: document.getElementById("loginCode").value }),
      });
      await loadManager();
    } catch (err) {
      showMsg(loginMsg, err.message, true);
    }
  });

  passwordForm.addEventListener("submit", async function (e) {
    e.preventDefault();
    try {
      await api("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "password", password: document.getElementById("loginPassword").value }),
      });
      await loadManager();
    } catch (err) {
      showMsg(loginMsg, err.message, true);
    }
  });

  logoutBtn.addEventListener("click", async function () {
    if (unsavedCount() && !window.confirm("You have unsaved changes. Sign out anyway?")) return;
    await api("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    window.location.reload();
  });

  saveBtn.addEventListener("click", saveManifest);
  addPhotosBtn.addEventListener("click", function () { fileInput.click(); });
  document.getElementById("uploadCoverBtn").addEventListener("click", function () {
    document.getElementById("coverFileInput").click();
  });
  document.getElementById("coverFileInput").addEventListener("change", function () {
    const input = document.getElementById("coverFileInput");
    uploadCoverFile(input.files && input.files[0]);
    input.value = "";
  });
  document.getElementById("resetCoverBtn").addEventListener("click", function () {
    setPortfolioCover(DEFAULT_PORTFOLIO_COVER);
  });
  document.getElementById("addCategoryBtn").addEventListener("click", function () {
    const name = window.prompt("New category name");
    if (!name) return;
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!slug) return;
    if (!manifest.categories.includes(slug)) manifest.categories.push(slug);
    renderFilters();
    updateSaveButton();
  });
  selectModeBtn.addEventListener("click", function () {
    setSelectMode(!selectMode);
  });

  fileInput.addEventListener("change", function () {
    handleFiles(fileInput.files);
    fileInput.value = "";
  });

  drawerCloseBtn.addEventListener("click", closeDrawer);
  drawerBackdrop.addEventListener("click", closeDrawer);
  drawerCaption.addEventListener("input", function () {
    const photo = photoById(editingId);
    if (!photo) return;
    applyCaption(photo, drawerCaption.value);
    renderGrid();
    updateSaveButton();
  });
  drawerCategory.addEventListener("change", function () {
    const photo = photoById(editingId);
    if (!photo) return;
    photo.category = drawerCategory.value;
    renderFilters();
    renderGrid();
    updateSaveButton();
  });
  drawerVisibility.addEventListener("click", function (e) {
    const btn = e.target.closest("button[data-hidden]");
    const photo = photoById(editingId);
    if (!btn || !photo) return;
    photo.hidden = btn.getAttribute("data-hidden") === "true";
    fillDrawer(photo);
    renderFilters();
    renderGrid();
    updateSaveButton();
  });
  [["placeHome", "home"], ["placeWeddings", "weddings"], ["placeCreative", "creative"], ["placeCreativeStrip", "creativeStrip"]].forEach(function (pair) {
    document.getElementById(pair[0]).addEventListener("change", function () {
      const photo = photoById(editingId);
      if (!photo) return;
      photo.featured = featuredOf(photo);
      photo.featured[pair[1]] = document.getElementById(pair[0]).checked;
      renderFilters();
      renderGrid();
      updateSaveButton();
    });
  });
  drawerCoverBtn.addEventListener("click", function () {
    const photo = photoById(editingId);
    if (!photo) return;
    setPortfolioCover({
      src: photo.src,
      alt: photo.alt || photo.title || DEFAULT_PORTFOLIO_COVER.alt,
      r2Key: photo.r2Key || "",
    });
  });
  drawerMoveEarlier.addEventListener("click", function () {
    if (editingId) movePhoto(editingId, -1);
  });
  drawerMoveLater.addEventListener("click", function () {
    if (editingId) movePhoto(editingId, 1);
  });
  drawerDeleteBtn.addEventListener("click", async function () {
    const photo = photoById(editingId);
    if (!photo) return;
    if (!window.confirm("Delete this photograph from the live site?")) return;
    try {
      await deletePhotoById(photo.id);
      closeDrawer();
      markSaved();
      renderCoverBar();
      renderFilters();
      renderGrid();
      showToast("Photograph deleted");
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById("bulkDoneBtn").addEventListener("click", function () {
    setSelectMode(false);
  });
  document.getElementById("bulkCategoryBtn").addEventListener("click", function () {
    if (!selectedPhotos().length) {
      showToast("Select photographs first");
      return;
    }
    openChoice("Change Category", (manifest.categories || []).map(function (category) {
      return { value: category, label: labelFor(category) };
    }), function (category) {
      selectedPhotos().forEach(function (photo) { photo.category = category; });
      renderFilters();
      renderGrid();
      updateBulkBar();
      updateSaveButton();
    });
  });
  document.getElementById("bulkPlacementBtn").addEventListener("click", function () {
    if (!selectedPhotos().length) {
      showToast("Select photographs first");
      return;
    }
    const choices = [];
    PLACE_KEYS.forEach(function (pair) {
      choices.push({ value: pair[0] + ":on", label: "Add " + pair[1] });
      choices.push({ value: pair[0] + ":off", label: "Remove " + pair[1] });
    });
    openChoice("Add/Remove Placement", choices, function (value) {
      const parts = String(value).split(":");
      selectedPhotos().forEach(function (photo) {
        photo.featured = featuredOf(photo);
        photo.featured[parts[0]] = parts[1] === "on";
      });
      renderFilters();
      renderGrid();
      updateBulkBar();
      updateSaveButton();
    });
  });
  document.getElementById("bulkHideBtn").addEventListener("click", function () {
    const photos = selectedPhotos();
    if (!photos.length) {
      showToast("Select photographs first");
      return;
    }
    const hide = photos.some(function (photo) { return !photo.hidden; });
    photos.forEach(function (photo) { photo.hidden = hide; });
    renderFilters();
    renderGrid();
    updateBulkBar();
    updateSaveButton();
  });
  document.getElementById("bulkDeleteBtn").addEventListener("click", async function () {
    const photos = selectedPhotos();
    if (!photos.length) {
      showToast("Select photographs first");
      return;
    }
    if (!window.confirm("Delete " + photos.length + " photograph" + (photos.length === 1 ? "" : "s") + " from the live site?")) return;
    try {
      for (const photo of photos) {
        await deletePhotoById(photo.id);
        delete selectedIds[photo.id];
      }
      markSaved();
      renderCoverBar();
      renderFilters();
      renderGrid();
      updateBulkBar();
      showToast("Photographs deleted");
    } catch (err) {
      showToast(err.message);
    }
  });
  document.getElementById("choiceCancelBtn").addEventListener("click", closeChoice);
  sheetBackdrop.addEventListener("click", closeChoice);

  ["dragenter", "dragover"].forEach(function (eventName) {
    document.addEventListener(eventName, function (e) {
      if (!isFileDrag(e) || managerView.hidden) return;
      e.preventDefault();
      if (eventName === "dragenter") dragDepth += 1;
      dropOverlay.hidden = false;
    });
  });
  document.addEventListener("dragleave", function (e) {
    if (!isFileDrag(e) || managerView.hidden) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dropOverlay.hidden = true;
  });
  document.addEventListener("drop", function (e) {
    if (!isFileDrag(e) || managerView.hidden) return;
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.hidden = true;
    handleFiles(e.dataTransfer.files);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!choiceSheet.hidden) closeChoice();
    else if (!editDrawer.hidden) closeDrawer();
    else if (selectMode) setSelectMode(false);
  });

  window.addEventListener("beforeunload", function (e) {
    if (!unsavedCount()) return;
    e.preventDefault();
    e.returnValue = "";
  });

  if (themeToggle) {
    applyTheme(currentTheme());
    themeToggle.addEventListener("click", function () {
      applyTheme(currentTheme() === "light" ? "dark" : "light");
    });
  }

  window.PA_ADMIN = {
    photos: function () { return manifest.photos || []; },
    refreshSave: updateSaveButton,
    toast: showToast,
    choose: openChoice,
  };

  boot();
})();
