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
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const uploadList = document.getElementById("uploadList");
  const toast = document.getElementById("toast");
  const saveBtn = document.getElementById("saveBtn");
  const emptyState = document.getElementById("emptyState");
  const addPhotosBtn = document.getElementById("addPhotosBtn");
  const themeToggle = document.getElementById("themeToggle");
  const THEME_KEY = "pa_admin_theme";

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

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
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

  function unsavedCount() {
    if (!savedSnapshot) return 0;
    const saved = JSON.parse(savedSnapshot);
    let count = 0;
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
    saveBtn.textContent = dirty ? "Save Changes · " + count : "Save Changes";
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

  function visiblePhotos() {
    if (filter === "all") return manifest.photos;
    if (filter === "home") return manifest.photos.filter(function (photo) { return photo.featured.home; });
    return manifest.photos.filter(function (photo) { return photo.category === filter; });
  }

  function countFor(tab) {
    if (tab === "all") return manifest.photos.length;
    if (tab === "home") return manifest.photos.filter(function (photo) { return photo.featured.home; }).length;
    return manifest.photos.filter(function (photo) { return photo.category === tab; }).length;
  }

  function renderFilters() {
    const tabs = [
      ["all", "All"],
      ["creative", "Creative"],
      ["weddings", "Weddings"],
      ["home", "Home Slideshow"],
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
    updateSaveButton();
  }

  function cycleCategory(photo) {
    const categories = manifest.categories.length ? manifest.categories : ["creative", "weddings"];
    const index = categories.indexOf(photo.category);
    photo.category = categories[(index + 1) % categories.length];
    renderFilters();
    renderGrid();
    updateSaveButton();
  }

  function renderGrid() {
    photoGrid.innerHTML = "";
    const photos = visiblePhotos();
    emptyState.hidden = photos.length > 0;
    photos.forEach(function (photo) {
      const card = document.createElement("article");
      card.className = "photo-card";
      card.dataset.id = photo.id;

      const preview = document.createElement("div");
      preview.className = "photo-preview";
      const img = document.createElement("img");
      img.src = photo.src;
      img.alt = photo.alt || photo.title;
      preview.appendChild(img);

      const body = document.createElement("div");
      body.className = "card-body";

      const toolbar = document.createElement("div");
      toolbar.className = "card-toolbar";

      const handle = document.createElement("span");
      handle.className = "drag-handle";
      handle.title = "Drag to reorder";
      handle.setAttribute("aria-hidden", "true");
      handle.textContent = "⋮⋮";
      card.draggable = true;

      const moves = document.createElement("div");
      moves.className = "move-controls";
      const prev = document.createElement("button");
      prev.type = "button";
      prev.className = "icon-btn";
      prev.textContent = "←";
      prev.setAttribute("aria-label", "Move photograph earlier");
      prev.addEventListener("click", function () { movePhoto(photo.id, -1); });
      const next = document.createElement("button");
      next.type = "button";
      next.className = "icon-btn";
      next.textContent = "→";
      next.setAttribute("aria-label", "Move photograph later");
      next.addEventListener("click", function () { movePhoto(photo.id, 1); });
      moves.appendChild(prev);
      moves.appendChild(next);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "danger-icon";
      del.textContent = "×";
      del.setAttribute("aria-label", "Delete photograph");
      del.addEventListener("click", async function () {
        if (!window.confirm("Delete this photograph from the live site?")) return;
        try {
          const result = await api("/api/admin/photo", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: photo.id }),
          });
          manifest = result.manifest;
          if (!manifest.portfolioCover) manifest.portfolioCover = Object.assign({}, DEFAULT_PORTFOLIO_COVER);
          markSaved();
          renderCoverBar();
          renderFilters();
          renderGrid();
          showToast("Photograph deleted");
        } catch (err) {
          showToast(err.message);
        }
      });

      toolbar.appendChild(handle);
      toolbar.appendChild(moves);
      toolbar.appendChild(del);

      const badge = document.createElement("button");
      badge.type = "button";
      badge.className = "cat-badge";
      badge.textContent = labelFor(photo.category);
      badge.setAttribute("aria-label", "Change category");
      badge.addEventListener("click", function () { cycleCategory(photo); });

      const pills = document.createElement("div");
      pills.className = "pill-row";
      [["home", "Home"], ["weddings", "Weddings"], ["creative", "Creative"]].forEach(function (pair) {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "pill";
        pill.textContent = pair[1];
        pill.setAttribute("aria-pressed", String(Boolean(photo.featured[pair[0]])));
        pill.addEventListener("click", function () {
          photo.featured[pair[0]] = !photo.featured[pair[0]];
          pill.setAttribute("aria-pressed", String(photo.featured[pair[0]]));
          renderFilters();
          updateSaveButton();
        });
        pills.appendChild(pill);
      });

      const coverPill = document.createElement("button");
      coverPill.type = "button";
      coverPill.className = "pill";
      coverPill.textContent = "Cover";
      coverPill.setAttribute("aria-pressed", String(currentCover().src === photo.src));
      coverPill.addEventListener("click", function () {
        setPortfolioCover({
          src: photo.src,
          alt: photo.alt || photo.title || DEFAULT_PORTFOLIO_COVER.alt,
          r2Key: photo.r2Key || "",
        });
      });
      pills.appendChild(coverPill);

      const fields = document.createElement("div");
      fields.className = "meta-fields";
      const title = document.createElement("input");
      title.value = photo.title || "";
      title.placeholder = "Title";
      title.addEventListener("input", function () {
        photo.title = title.value.trim() || "Photograph";
        updateSaveButton();
      });
      const alt = document.createElement("input");
      alt.value = photo.alt || "";
      alt.placeholder = "Alt text";
      alt.addEventListener("input", function () {
        photo.alt = alt.value.trim() || photo.title;
        updateSaveButton();
      });
      fields.appendChild(title);
      fields.appendChild(alt);

      body.appendChild(toolbar);
      body.appendChild(badge);
      body.appendChild(pills);
      body.appendChild(fields);
      card.appendChild(preview);
      card.appendChild(body);

      card.addEventListener("dragstart", function () {
        dragId = photo.id;
        card.classList.add("dragging");
      });
      card.addEventListener("dragend", function () {
        dragId = null;
        card.classList.remove("dragging");
      });
      card.addEventListener("dragover", function (e) { e.preventDefault(); });
      card.addEventListener("drop", function (e) {
        e.preventDefault();
        if (!dragId || dragId === photo.id) return;
        reorderPhotos(dragId, photo.id);
      });

      photoGrid.appendChild(card);
    });
  }

  async function saveManifest() {
    if (saving) return;
    saving = true;
    updateSaveButton();
    try {
      manifest = await api("/api/admin/manifest", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manifest),
      });
      if (!manifest.portfolioCover) manifest.portfolioCover = Object.assign({}, DEFAULT_PORTFOLIO_COVER);
      markSaved();
      renderCoverBar();
      renderFilters();
      renderGrid();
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
    const files = Array.from(fileList || []);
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
          featured: { home: false, weddings: false, creative: false },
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
    manifest = await api("/api/portfolio");
    if (!manifest.portfolioCover) manifest.portfolioCover = Object.assign({}, DEFAULT_PORTFOLIO_COVER);
    loginView.hidden = true;
    managerView.hidden = false;
    loginHeaderActions.hidden = true;
    managerHeaderActions.hidden = false;
    logoutBtn.hidden = false;
    markSaved();
    renderCoverBar();
    renderFilters();
    renderGrid();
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
        } else if (auth.methods.emailCode) {
          loginLede.textContent = "Sign in with a 6-digit email code to upload, arrange, and publish photographs.";
        } else if (auth.methods.password) {
          loginLede.textContent = "Sign in with the studio password to upload, arrange, and publish photographs.";
        }
      }
      if (auth.authenticated) await loadManager();
    } catch (err) {
      showMsg(loginMsg, err.message, true);
    }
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

  dropzone.addEventListener("click", function () { fileInput.click(); });
  fileInput.addEventListener("change", function () {
    handleFiles(fileInput.files);
    fileInput.value = "";
  });
  ["dragenter", "dragover"].forEach(function (eventName) {
    dropzone.addEventListener(eventName, function (e) {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
  });
  ["dragleave", "drop"].forEach(function (eventName) {
    dropzone.addEventListener(eventName, function (e) {
      e.preventDefault();
      dropzone.classList.remove("dragover");
    });
  });
  dropzone.addEventListener("drop", function (e) {
    handleFiles(e.dataTransfer.files);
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

  boot();
})();
