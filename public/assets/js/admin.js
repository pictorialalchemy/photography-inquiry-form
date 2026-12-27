(function () {
  const loginView = document.getElementById("loginView");
  const managerView = document.getElementById("managerView");
  const loginNotice = document.getElementById("loginNotice");
  const loginMsg = document.getElementById("loginMsg");
  const emailLogin = document.getElementById("emailLogin");
  const passwordForm = document.getElementById("passwordForm");
  const logoutBtn = document.getElementById("logoutBtn");
  const photoGrid = document.getElementById("photoGrid");
  const filterTabs = document.getElementById("filterTabs");
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const uploadList = document.getElementById("uploadList");
  const toast = document.getElementById("toast");

  const DEFAULT_PORTFOLIO_COVER = {
    src: "/assets/images/portfolio/portfolio-cover.webp",
    alt: "Portrait of a man in a burgundy coat outdoors",
    r2Key: "",
  };

  let manifest = { version: 1, categories: ["creative", "weddings"], photos: [], portfolioCover: Object.assign({}, DEFAULT_PORTFOLIO_COVER) };
  let filter = "all";
  let saveTimer = null;
  let dragId = null;

  function currentCover() {
    const cover = manifest.portfolioCover;
    if (!cover || !cover.src) return Object.assign({}, DEFAULT_PORTFOLIO_COVER);
    return cover;
  }

  function renderCoverBar() {
    const preview = document.getElementById("coverPreview");
    if (!preview) return;
    const cover = currentCover();
    preview.src = cover.src;
    preview.alt = cover.alt || DEFAULT_PORTFOLIO_COVER.alt;
  }

  function setPortfolioCover(cover) {
    manifest.portfolioCover = {
      src: cover.src,
      alt: cover.alt || DEFAULT_PORTFOLIO_COVER.alt,
      r2Key: cover.r2Key || "",
    };
    renderCoverBar();
    renderGrid();
    queueSave();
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
    if (filter === "weddings-carousel") return manifest.photos.filter(function (photo) { return photo.featured.weddings; });
    if (filter === "creative-carousel") return manifest.photos.filter(function (photo) { return photo.featured.creative; });
    return manifest.photos.filter(function (photo) { return photo.category === filter; });
  }

  function renderFilters() {
    const tabs = [
      ["all", "All"],
      ...manifest.categories.map(function (category) { return [category, labelFor(category)]; }),
      ["home", "Home Carousel"],
      ["weddings-carousel", "Wedding Carousel"],
      ["creative-carousel", "Creative Carousel"],
    ];
    filterTabs.innerHTML = "";
    tabs.forEach(function (tab) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = tab[1];
      btn.setAttribute("aria-pressed", String(filter === tab[0]));
      btn.addEventListener("click", function () {
        filter = tab[0];
        renderFilters();
        renderGrid();
      });
      filterTabs.appendChild(btn);
    });
  }

  function movePhoto(id, delta) {
    const index = manifest.photos.findIndex(function (photo) { return photo.id === id; });
    const next = index + delta;
    if (index < 0 || next < 0 || next >= manifest.photos.length) return;
    const copy = manifest.photos.slice();
    const item = copy.splice(index, 1)[0];
    copy.splice(next, 0, item);
    manifest.photos = copy;
    renderGrid();
    queueSave();
  }

  function renderGrid() {
    photoGrid.innerHTML = "";
    visiblePhotos().forEach(function (photo) {
      const card = document.createElement("article");
      card.className = "photo-card";
      card.draggable = true;
      card.dataset.id = photo.id;

      const img = document.createElement("img");
      img.src = photo.src;
      img.alt = photo.alt || photo.title;

      const category = document.createElement("select");
      manifest.categories.forEach(function (value) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = labelFor(value);
        if (photo.category === value) option.selected = true;
        category.appendChild(option);
      });
      category.addEventListener("change", function () {
        photo.category = category.value;
        queueSave();
      });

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
          queueSave();
        });
        pills.appendChild(pill);
      });

      const coverPill = document.createElement("button");
      coverPill.type = "button";
      coverPill.className = "pill";
      coverPill.textContent = "Portfolio Cover";
      coverPill.setAttribute("aria-pressed", String(currentCover().src === photo.src));
      coverPill.addEventListener("click", function () {
        setPortfolioCover({
          src: photo.src,
          alt: photo.alt || photo.title || DEFAULT_PORTFOLIO_COVER.alt,
          r2Key: photo.r2Key || "",
        });
      });
      pills.appendChild(coverPill);

      const title = document.createElement("input");
      title.value = photo.title || "";
      title.placeholder = "Title";
      title.addEventListener("change", function () {
        photo.title = title.value.trim() || "Photograph";
        queueSave();
      });

      const alt = document.createElement("input");
      alt.value = photo.alt || "";
      alt.placeholder = "Alt text";
      alt.addEventListener("change", function () {
        photo.alt = alt.value.trim() || photo.title;
        queueSave();
      });

      const moves = document.createElement("div");
      moves.className = "move-controls";
      const up = document.createElement("button");
      up.type = "button";
      up.className = "icon-btn";
      up.textContent = "Move up";
      up.addEventListener("click", function () { movePhoto(photo.id, -1); });
      const down = document.createElement("button");
      down.type = "button";
      down.className = "icon-btn";
      down.textContent = "Move down";
      down.addEventListener("click", function () { movePhoto(photo.id, 1); });
      moves.appendChild(up);
      moves.appendChild(down);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "danger-btn";
      del.textContent = "Delete";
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
          renderCoverBar();
          renderFilters();
          renderGrid();
          showToast("Saved — live now");
        } catch (err) {
          showToast(err.message);
        }
      });

      card.appendChild(img);
      card.appendChild(category);
      card.appendChild(pills);
      card.appendChild(title);
      card.appendChild(alt);
      card.appendChild(moves);
      card.appendChild(del);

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
        const from = manifest.photos.findIndex(function (item) { return item.id === dragId; });
        const to = manifest.photos.findIndex(function (item) { return item.id === photo.id; });
        if (from < 0 || to < 0) return;
        const copy = manifest.photos.slice();
        const moved = copy.splice(from, 1)[0];
        copy.splice(to, 0, moved);
        manifest.photos = copy;
        renderGrid();
        queueSave();
      });

      photoGrid.appendChild(card);
    });
  }

  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveManifest, 500);
  }

  async function saveManifest() {
    try {
      manifest = await api("/api/admin/manifest", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manifest),
      });
      if (!manifest.portfolioCover) manifest.portfolioCover = Object.assign({}, DEFAULT_PORTFOLIO_COVER);
      renderCoverBar();
      renderGrid();
      showToast("Saved — live now");
    } catch (err) {
      showToast(err.message);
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
        renderGrid();
        await saveManifest();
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
    logoutBtn.hidden = false;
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
    await api("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    window.location.reload();
  });

  document.getElementById("saveBtn").addEventListener("click", saveManifest);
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
    queueSave();
  });

  document.getElementById("chooseFilesBtn").addEventListener("click", function () { fileInput.click(); });
  dropzone.addEventListener("click", function (e) {
    if (e.target.id !== "chooseFilesBtn") fileInput.click();
  });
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

  boot();
})();
