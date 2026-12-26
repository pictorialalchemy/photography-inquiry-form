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
})();
