(function () {
  var API_BASE_URL = "";
  var loadingRequests = 0;
  var loadingTimer;
  var snapReady;
  var renderVersion = 0;
  var stopHeroAnimation;
  var heroTitles = [
    "Upgrade Setup & Koleksi Game Favoritmu.",
    "Saatnya Rakit Setup Gaming.",
    "Tambah Koleksi Game Fisik.",
    "Cari Konsol Buat Mabar.",
    "Lengkapi Setup dengan Aksesori."
  ];
  var catalogDefaults = { keyword: "", category: "SEMUA", platform: "SEMUA", conditionStatus: "SEMUA", sortBy: "kode" };
  var categoryArt = new Map([
    ["semua", ["indigo", '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>']],
    ["konsol", ["indigo", '<rect x="2" y="6" width="20" height="12" rx="3"/><path d="M6 12h4m-2-2v4m8-3h.01M18 13h.01"/>']],
    ["game", ["sky", '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>']],
    ["aksesori", ["mint", '<path d="M6 11h4m-2-2v4m7-2h.01M17 13h.01"/><rect x="2" y="7" width="20" height="10" rx="5"/>']],
    ["garansi & retur", ["amber", '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>']]
  ]);
  var buyerSessionKey = "liolio-buyer-session";
  var staffSessionKey = "liolio-staff-session";
  var guestCartKey = "liolio-guest-cart";
  var buyerRoutes = ["profil", "pesanan", "keranjang", "beli-langsung", "bantuan"];
  var directCheckoutKey = "liolio-direct-checkout";
  var staffRoutes = ["kasir", "kasir-stok", "staf-absensi", "staf-slip-gaji", "staf-rekap-absensi", "staf-dashboard", "staf-transaksi", "staf-operasional", "staf-laporan", "staf-master"];

  var state = {
    route: "beranda",
    theme: document.documentElement.getAttribute("data-theme") || "light",
    buyerCart: [],
    posCart: loadJson("liolio-pos-cart", []),
    buyerSession: loadJson(buyerSessionKey, null),
    buyerUser: null,
    staffSession: loadJson(staffSessionKey, null),
    catalogFilter: { ...catalogDefaults },
    posFilter: { keyword: "", category: "SEMUA" },
    trxTab: "penjualan",
    opsTab: "biaya",
    reportTab: "penjualan",
    purchaseDate: null,
    purchaseSupplier: null,
    purchaseDraft: []
  };

  state.buyerUser = state.buyerSession ? state.buyerSession.customer : null;
  var legacyCart = loadJson("liolio-buyer-cart", null);
  if (Array.isArray(legacyCart) && loadJson(cartKey(), null) === null) {
    saveJson(cartKey(), legacyCart);
  }
  state.buyerCart = loadJson(cartKey(), []);
  try {
    localStorage.removeItem("liolio-buyer-cart");
    localStorage.removeItem("liolio-buyer-user");
    localStorage.removeItem("liolio-guest-receipts");
  } catch (e) { }

  function setBuyerSession(session, mergeGuest) {
    var previousUser = state.buyerUser;
    var direct = loadJson(directCheckoutKey, null, sessionStorage);
    if (direct && previousUser && (!session || previousUser.id !== session.customer.id)) {
      saveJson(directCheckoutKey, null, sessionStorage);
    } else if (direct && session && mergeGuest && !direct.customerId) {
      direct.customerId = session.customer.id;
      saveJson(directCheckoutKey, direct, sessionStorage);
    }
    if (currentToken(state.buyerSession) !== currentToken(session)) state.checkoutDraft = null;
    state.buyerSession = session;
    state.buyerUser = session ? session.customer : null;
    state.buyerCart = loadJson(cartKey(), []);
    if (session && mergeGuest) {
      var guestCart = loadJson(guestCartKey, []);
      guestCart.forEach(function (guestItem) {
        var existing = state.buyerCart.find(function (item) { return lineKey(item) === lineKey(guestItem); });
        if (existing) {
          existing.quantity += guestItem.quantity;
          existing.maxStock = guestItem.maxStock;
          existing.sellingPrice = guestItem.sellingPrice;
        } else {
          state.buyerCart.push(guestItem);
        }
      });
      saveJson(cartKey(), state.buyerCart);
      saveJson(guestCartKey, []);
    }
    saveJson(buyerSessionKey, session);
  }

  function setStaffSession(session) {
    var changed = currentToken(state.staffSession) !== currentToken(session);
    state.staffSession = session;
    saveJson(staffSessionKey, session);
    if (changed) {
      state.purchaseDate = state.purchaseSupplier = null;
      state.purchaseDraft = [];
      state.posCart = [];
      saveJson("liolio-pos-cart", []);
      state.attendanceAdmin = null;
      state.restockProduct = null;
      state.trxTab = "penjualan";
      state.opsTab = "biaya";
      state.reportTab = "penjualan";
      state.reportDateFilter = null;
      state.masterTab = null;
    }
  }

  function cartKey() {
    return state.buyerUser ? "liolio-buyer-cart:" + state.buyerUser.id : guestCartKey;
  }

  function currentToken(session) {
    return session ? session.token : null;
  }

  function loadJson(key, fallback, storage) {
    try {
      var raw = (storage || localStorage).getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJson(key, value, storage) {
    try {
      storage = storage || localStorage;
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(value));
    } catch (e) { }
  }

  function esc(val) {
    if (val === null || val === undefined) return "";
    return String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function rp(num) {
    var n = Number(num || 0);
    var formatted = Math.abs(Math.round(n)).toLocaleString("id-ID");
    return (n < 0 ? "-Rp\u00a0" : "Rp\u00a0") + formatted;
  }

  function todayIso() {
    var now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  var alertTimer;
  var alertAnimation;

  function showAlert(message, type) {
    var box = document.getElementById("alert-banner");
    if (!box) return;
    clearAlert();
    box.className = "alert " + (type === "error" ? "alert-error" : "alert-success");
    box.setAttribute("role", type === "error" ? "alert" : "status");
    box.textContent = message;
    box.hidden = false;
    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
    if (!reducedMotion) {
      alertAnimation = box.animate([
        { opacity: 0, transform: "translateY(-10px)" },
        { opacity: 1, transform: "translateY(0)" }
      ], { duration: 240, easing: "ease-out" });
    }
    alertTimer = window.setTimeout(function () {
      if (reducedMotion) return clearAlert();
      var space = box.offsetHeight + parseFloat(getComputedStyle(box).marginBottom);
      alertAnimation = box.animate([
        { opacity: 1, transform: "translateY(0)", marginTop: "0px" },
        { opacity: 0, transform: "translateY(-8px)", marginTop: "0px", offset: 0.55 },
        { opacity: 0, marginTop: -space + "px" }
      ], { duration: 360, easing: "ease-in-out", fill: "forwards" });
      alertAnimation.onfinish = clearAlert;
    }, type === "error" ? 7000 : 5000);
  }

  function clearAlert() {
    window.clearTimeout(alertTimer);
    if (alertAnimation) {
      alertAnimation.onfinish = null;
      alertAnimation.cancel();
      alertAnimation = null;
    }
    var box = document.getElementById("alert-banner");
    if (box) box.hidden = true;
  }

  function setLoading(active) {
    var el = document.getElementById("loading-banner");
    loadingRequests += active ? 1 : -1;
    if (active && loadingRequests === 1) {
      loadingTimer = window.setTimeout(function () { el.hidden = false; }, 200);
    } else if (!loadingRequests) {
      window.clearTimeout(loadingTimer);
      el.hidden = true;
    }
    document.getElementById("app-view").setAttribute("aria-busy", String(loadingRequests > 0));
  }

  async function apiFetch(path, options, checkingSession) {
    var opts = Object.assign({ headers: {} }, options || {});
    var staffOnly = path.startsWith("/api/staff/") || path.startsWith("/api/pos/");
    var buyerOnly = path.indexOf("/api/store/") === 0;
    var media = path.indexOf("/api/returns/media/") === 0;
    var staffRequest = staffOnly || (media && isStaffMode());
    var buyerRequest = buyerOnly || (media && !staffRequest);
    var session = staffRequest ? state.staffSession : buyerRequest ? state.buyerSession : null;
    if (session) opts.headers["Authorization"] = "Bearer " + session.token;
    setLoading(true);
    try {
      var res = await fetch(API_BASE_URL + path, opts);
      if (res.ok && (media || opts.download)) return await res.blob();
      var text = await res.text();
      var data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch (e) {
        data = text;
      }
      if (!res.ok) {
        if (res.status === 401 && session && (staffRequest || buyerRequest)) {
          var active = staffRequest ? state.staffSession : state.buyerSession;
          if (currentToken(active) === session.token) {
            if (staffRequest) setStaffSession(null);
            else setBuyerSession(null);
            if (!checkingSession) {
              var returnTo = state.route;
              if (staffRequest && staffRoutes.includes(returnTo)) {
                navigate("staf-login", false, { replace: true, returnTo: returnTo });
              } else if (buyerRequest && buyerRoutes.includes(returnTo)) {
                navigate("masuk", false, { replace: true, returnTo: returnTo });
              } else {
                updateNavAndRoute();
              }
              showAlert("Sesi berakhir. Silakan masuk kembali.", "error");
            }
          }
          throw new Error("Sesi berakhir. Silakan masuk kembali.");
        }
        var msg = "Permintaan gagal (" + res.status + ")";
        if (data && typeof data === "object") {
          msg = data.error || Object.values(data).join(", ");
        } else if (typeof data === "string" && data) {
          msg = data;
        }
        throw Object.assign(new Error(msg), { status: res.status });
      }
      return data;
    } finally {
      setLoading(false);
    }
  }

  function cardToneClass(platform, category) {
    var p = (platform || "").toUpperCase();
    if (p.indexOf("SWITCH") >= 0) return "tone-rose";
    if (p.indexOf("VITA") >= 0) return "tone-mint";
    if (p.indexOf("PS2") >= 0 || p.indexOf("PS1") >= 0) return "tone-deep";
    if ((category || "").toLowerCase() === "aksesori") return "tone-sky";
    return "tone-indigo";
  }

  function productSvg(category, platform) {
    var p = (platform || "").toUpperCase();
    var k = (category || "").toLowerCase();
    if (k.indexOf("kaset") >= 0 || k.indexOf("cartridge") >= 0) {
      var top = p.indexOf("SWITCH") >= 0 ? "#E11D48" : "#4F46E5";
      return '<svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">'
        + '<rect x="22" y="14" width="52" height="68" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>'
        + '<path d="M22 22C22 17.5817 25.5817 14 30 14H66C70.4183 14 74 17.5817 74 22V28H22V22Z" fill="' + top + '"/>'
        + '<circle cx="48" cy="54" r="16" stroke="' + top + '" stroke-width="2.5"/>'
        + '<circle cx="48" cy="54" r="5" stroke="' + top + '" stroke-width="2"/></svg>';
    }
    if (p.indexOf("SWITCH") >= 0 || p.indexOf("VITA") >= 0) {
      var lp = p.indexOf("SWITCH") >= 0 ? "#0284C7" : "#0D9488";
      var rpCol = p.indexOf("SWITCH") >= 0 ? "#E11D48" : "#0D9488";
      return '<svg width="112" height="96" viewBox="0 0 112 96" fill="none" aria-hidden="true">'
        + '<rect x="10" y="26" width="18" height="44" rx="9" fill="' + lp + '"/>'
        + '<rect x="84" y="26" width="18" height="44" rx="9" fill="' + rpCol + '"/>'
        + '<rect x="26" y="26" width="60" height="44" rx="4" fill="#1E293B"/>'
        + '<rect x="31" y="31" width="50" height="34" rx="2" fill="#334155"/>'
        + '<circle cx="19" cy="39" r="3.5" fill="#0F172A"/><circle cx="93" cy="53" r="3.5" fill="#0F172A"/></svg>';
    }
    if (k.indexOf("konsol") >= 0 && p.indexOf("PS5") >= 0) {
      return '<svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">'
        + '<path d="M33 16L37 14V82L33 80V16Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>'
        + '<path d="M63 16L59 14V82L63 80V16Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>'
        + '<rect x="38" y="15" width="20" height="66" rx="4" fill="#0F172A"/>'
        + '<line x1="40" y1="20" x2="40" y2="76" stroke="#6366F1" stroke-width="2"/>'
        + '<line x1="56" y1="20" x2="56" y2="76" stroke="#6366F1" stroke-width="2"/></svg>';
    }
    if (k.indexOf("konsol") >= 0) {
      return '<svg width="112" height="96" viewBox="0 0 112 96" fill="none" aria-hidden="true">'
        + '<polygon points="24,34 88,34 96,48 16,48" fill="#334155"/>'
        + '<rect x="16" y="48" width="80" height="12" rx="2" fill="#1E293B"/>'
        + '<rect x="18" y="62" width="76" height="10" rx="2" fill="#0F172A"/>'
        + '<line x1="22" y1="60" x2="90" y2="60" stroke="#6366F1" stroke-width="2"/></svg>';
    }
    if (p.indexOf("PS2") >= 0 && k.indexOf("aksesori") >= 0) {
      return '<svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">'
        + '<rect x="26" y="18" width="44" height="60" rx="6" fill="#1E293B" stroke="#94A3B8" stroke-width="2"/>'
        + '<rect x="33" y="26" width="30" height="18" rx="3" fill="#EEF2FF"/>'
        + '<rect x="34" y="64" width="6" height="10" fill="#FACC15"/><rect x="45" y="64" width="6" height="10" fill="#FACC15"/><rect x="56" y="64" width="6" height="10" fill="#FACC15"/></svg>';
    }
    return '<svg width="112" height="96" viewBox="0 0 112 96" fill="none" aria-hidden="true">'
      + '<path d="M32 34H80C88 34 94 42 92 54L89 67C87.5 73 80 74 75 68L68 60H44L37 68C32 74 24.5 73 23 67L20 54C18 42 24 34 32 34Z" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>'
      + '<path d="M34 43V51M30 47H38" stroke="#4F46E5" stroke-width="2.5" stroke-linecap="round"/>'
      + '<circle cx="47" cy="54" r="4" fill="#1E293B"/><circle cx="65" cy="54" r="4" fill="#1E293B"/></svg>';
  }

  function applyTheme(next) {
    state.theme = next;
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("liolio-theme", next); } catch (e) { }
    renderNav();
  }

  function openDialog(kickerHtml, title, bodyHtml, onReady) {
    var dlg = document.getElementById("app-dialog");
    document.getElementById("app-dialog-kicker").innerHTML = kickerHtml || "";
    document.getElementById("app-dialog-title").textContent = title;
    var body = document.getElementById("app-dialog-body");
    body.innerHTML = bodyHtml;
    if (typeof onReady === "function") onReady(body, dlg);
    dlg.showModal();
  }

  function confirmAction(question, source) {
    var dialog = document.getElementById("confirm-action");
    if (dialog.open) return Promise.resolve(false);
    var version = renderVersion;
    dialog.returnValue = "cancel";
    dialog.querySelector("#confirm-question").textContent = question;
    return new Promise(function (resolve) {
      dialog.addEventListener("close", function () {
        resolve(dialog.returnValue === "accept" && source.isConnected && version === renderVersion);
      }, { once: true });
      dialog.showModal();
    });
  }

  function bindConfirmations() {
    var questions = new Map(Object.entries({
      "form-checkout": "Buat pesanan dan lanjutkan ke pembayaran?",
      "form-modal-retur": "Kirim pengajuan retur?",
      "form-profil": "Simpan perubahan profil?",
      "form-pos-checkout": "Proses transaksi kasir dan cetak nota?",
      "attendance-edit": "Simpan perubahan absensi?",
      "form-ship": "Simpan status pengiriman dan resi?",
      "form-add-draft": "Tambahkan produk ke draf pembelian?",
      "form-save-beli": "Simpan pembelian dan tambahkan stok?",
      "form-staf-retur": "Simpan data retur?",
      "form-ops-biaya": "Catat biaya operasional?",
      "form-gaji": "Simpan data gaji?",
      "form-kry-mdl": "Simpan data karyawan?",
      "form-mp": "Simpan data produk?",
      "form-mk": "Simpan kategori?",
      "form-mc": "Simpan data pelanggan?",
      "form-ms": "Simpan data supplier?"
    }));

    // Submit again after approval so native validation and the chosen submitter are preserved.
    var approved = new WeakSet();
    document.addEventListener("submit", async function (event) {
      var form = event.target;
      if (approved.has(form)) return;
      var button = event.submitter;
      var question = questions.get(form.id);
      if (form.id === "product-detail-form") {
        question = button && button.value === "buy" ? "Lanjut ke pembelian langsung?" : "Tambahkan produk ke keranjang?";
      }
      if (!question) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!await confirmAction(question, form)) return;
      if (button && (button.disabled || button.form !== form)) return;
      approved.add(form);
      try { form.requestSubmit(button || undefined); }
      finally { approved.delete(form); }
    }, true);
  }

  function chooseStaffExit() {
    var dialog = document.getElementById("staff-exit");
    dialog.returnValue = "cancel";
    return new Promise(function (resolve) {
      dialog.addEventListener("close", function () { resolve(dialog.returnValue); }, { once: true });
      dialog.showModal();
    });
  }

  function closeDialog() {
    var exit = document.getElementById("staff-exit");
    if (exit.open) exit.close("cancel");
    var confirmation = document.getElementById("confirm-action");
    if (confirmation.open) confirmation.close("cancel");
    var dlg = document.getElementById("app-dialog");
    if (dlg && dlg.open) dlg.close();
  }

  async function openMediaViewer(mediaPath, mediaType, code) {
    try {
      var path = "/" + mediaPath.replace(/^\/+/, "");
      if (!path.startsWith("/api/returns/media/")) throw new Error("Lokasi bukti retur tidak valid.");
      var version = renderVersion;
      var blob = await apiFetch(path);
      if (version !== renderVersion) return;
      var url = URL.createObjectURL(blob);
      var content = mediaType === "VIDEO"
        ? '<video src="' + url + '" controls width="560" height="320"></video>'
        : '<img src="' + url + '" alt="Bukti foto retur ' + esc(code) + '" width="560">';
      if (document.getElementById("app-dialog").open) {
        URL.revokeObjectURL(url);
        return;
      }
      openDialog("", "Bukti Retur " + code, '<div class="media-preview-box">' + content + '</div>',
        function (body, dialog) {
          dialog.addEventListener("close", function () { URL.revokeObjectURL(url); }, { once: true });
        });
    } catch (err) { showAlert(err.message, "error"); }
  }

  function isStaffMode() {
    return state.route === "kasir" || state.route === "kasir-stok" || state.route.indexOf("staf-") === 0;
  }

  function isAdmin() {
    return state.staffSession && String(state.staffSession.role).toLowerCase() === "admin";
  }

  function renderNav() {
    var linksEl = document.getElementById("main-nav-links");
    var actionsEl = document.getElementById("main-nav-actions");
    var subLabel = document.getElementById("brand-sub-label");
    var themeButton = document.getElementById("theme-toggle");
    var darkMode = state.theme === "dark";
    themeButton.setAttribute("aria-pressed", String(darkMode));
    themeButton.title = darkMode ? "Aktifkan mode terang" : "Aktifkan mode gelap";
    var staffFooter = document.getElementById("staff-footer-links");
    if (staffFooter.hidden === Boolean(state.staffSession)) {
      staffFooter.hidden = !state.staffSession;
      staffFooter.innerHTML = state.staffSession
        ? '<a href="#kasir">Kasir</a><a href="#staf-dashboard">Portal Staf</a>'
        : "";
    }
    var cartUnits = state.buyerCart.reduce(function (s, i) { return s + i.quantity; }, 0);
    var cartBtn = document.getElementById("header-cart");
    cartBtn.hidden = isStaffMode();
    cartBtn.setAttribute("aria-label", "Keranjang, " + cartUnits + " barang");
    cartBtn.setAttribute("aria-current", state.route === "keranjang" ? "page" : "false");
    cartBtn.querySelector(".cart-count").textContent = "(" + cartUnits + ")";

    if (isStaffMode()) {
      subLabel.textContent = "OPERASIONAL & KASIR";
      var staffLinks = "";
      if (state.route === "kasir" || state.route === "kasir-stok") {
        staffLinks += '<button type="button" class="nav-item" data-nav="staf-dashboard">Dashboard</button>';
        staffLinks += '<button type="button" class="nav-item ' + (state.route === "kasir" ? "active-solid" : "") + '" data-nav="kasir">Kasir (POS)</button>';
        staffLinks += '<button type="button" class="nav-item ' + (state.route === "kasir-stok" ? "active-solid" : "") + '" data-nav="kasir-stok">Stok Produk</button>';
      } else if (state.staffSession) {
        staffLinks += '<button type="button" class="nav-item ' + (state.route === "staf-dashboard" ? "active-solid" : "") + '" data-nav="staf-dashboard">Dashboard</button>';
        staffLinks += '<button type="button" class="nav-item" data-nav="kasir">Kasir</button>';
        staffLinks += '<button type="button" class="nav-item ' + (state.route === "staf-absensi" ? "active-solid" : "") + '" data-nav="staf-absensi">Absensi Saya</button>';
        if (!isAdmin()) staffLinks += '<button type="button" class="nav-item ' + (state.route === "staf-slip-gaji" ? "active-solid" : "") + '" data-nav="staf-slip-gaji">Slip Gaji Saya</button>';
        if (isAdmin()) staffLinks += '<button type="button" class="nav-item ' + (state.route === "staf-rekap-absensi" ? "active-solid" : "") + '" data-nav="staf-rekap-absensi">Rekap Absensi</button>';
        staffLinks += '<button type="button" class="nav-item ' + (state.route === "staf-transaksi" ? "active-solid" : "") + '" data-nav="staf-transaksi">Stok &amp; Retur</button>';
        staffLinks += '<button type="button" class="nav-item ' + (state.route === "staf-operasional" ? "active-solid" : "") + '" data-nav="staf-operasional">' + (isAdmin() ? "Gaji &amp; Operasional" : "Biaya Operasional") + '</button>';
        staffLinks += '<button type="button" class="nav-item ' + (state.route === "staf-laporan" ? "active-solid" : "") + '" data-nav="staf-laporan">Laporan</button>';
        if (isAdmin()) staffLinks += '<button type="button" class="nav-item ' + (state.route === "staf-master" ? "active-solid" : "") + '" data-nav="staf-master">Data Master</button>';
      } else {
        staffLinks += '<button type="button" class="nav-item ' + (state.route === "kasir" ? "active-solid" : "") + '" data-nav="kasir">Kasir (POS)</button>';
      }
      linksEl.innerHTML = staffLinks;

      var staffActions = "";
      if (state.staffSession) {
        staffActions += '<button type="button" class="btn btn-outline btn-sm" id="btn-staff-logout">Keluar</button>';
      } else {
        staffActions += '<button type="button" class="btn btn-outline btn-sm" data-nav="beranda">Buka Toko</button>';
      }
      actionsEl.innerHTML = staffActions;
    } else {
      subLabel.textContent = "TOKO GAME & KONSOL";
      linksEl.innerHTML =
        '<button type="button" class="nav-item ' + (state.route === "beranda" ? "active" : "") + '" data-nav="beranda">Beranda</button>'
        + '<button type="button" class="nav-item ' + (state.route === "katalog" ? "active" : "") + '" data-nav="katalog">Katalog</button>'
        + (state.buyerUser ? '<button type="button" class="nav-item ' + (state.route === "pesanan" ? "active" : "") + '" data-nav="pesanan">Pesanan Saya</button>' : "")
        + '<button type="button" class="nav-item ' + (state.route === "bantuan" ? "active" : "") + '" data-nav="bantuan">Bantuan &amp; Garansi</button>';

      var buyerBtn = state.buyerUser
        ? '<button type="button" class="btn btn-primary btn-sm account-button" data-nav="profil" title="' + esc(state.buyerUser.name) + '"><span>' + esc(state.buyerUser.name) + "</span></button>"
        : '<button type="button" class="btn btn-primary btn-sm" data-nav="masuk">Masuk / Daftar</button>';
      actionsEl.innerHTML = buyerBtn;
    }
    var logoutBtn = document.getElementById("btn-staff-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async function () {
        var token = currentToken(state.staffSession);
        logoutBtn.disabled = true;
        try {
          var day = await apiFetch("/api/staff/attendance/today").catch(function () { return null; });
          if (!logoutBtn.isConnected || currentToken(state.staffSession) !== token) return;
          var message = "Sesi staf telah ditutup.";
          if (!day) {
            if (!await confirmAction("Status absensi tidak dapat diperiksa. Keluar sementara tanpa mencatat jam pulang?", this)) return;
            message = "Sesi ditutup. Periksa absensi saat terhubung kembali.";
          } else if (day.timeIn && !day.timeOut) {
            var choice = await chooseStaffExit();
            if (choice === "cancel" || currentToken(state.staffSession) !== token) return;
            if (choice === "checkout") {
              var saved = await apiFetch("/api/staff/attendance/check-out", { method: "POST" });
              message = "Absen pulang tercatat pukul " + saved.timeOut.slice(11, 16) + " WIB. Sesi ditutup.";
            } else {
              message = "Keluar sementara. Jam pulang belum dicatat.";
            }
          } else if (!await confirmAction("Keluar dari akun staf?", this)) return;
          if (currentToken(state.staffSession) !== token) return;
          setStaffSession(null);
          navigate("staf-login", false, { replace: true });
          showAlert(message, "success");
        } catch (err) {
          if (currentToken(state.staffSession) === token) showAlert("Gagal keluar. " + err.message, "error");
        } finally { logoutBtn.disabled = false; }
      });
    }
  }

  function updateNavAndRoute() {
    renderNav();
    renderRoute();
  }

  function loginDestination(staffLogin, fallback) {
    var entry = window.history.state || {};
    var routes = staffLogin ? staffRoutes : buyerRoutes;
    return routes.includes(entry.returnTo) ? entry.returnTo : fallback;
  }

  function navigate(route, resetAlert, options) {
    options = options || {};
    if (resetAlert !== false) clearAlert();
    closeDialog();
    if (!staffRoutes.includes(route) && !buyerRoutes.includes(route) &&
        !["beranda", "katalog", "masuk", "staf-login"].includes(route)) route = "beranda";
    var returnTo = options.returnTo;
    if (staffRoutes.includes(route) && !state.staffSession) {
      returnTo = route;
      route = "staf-login";
    } else if ((route === "profil" || route === "pesanan") && !state.buyerSession) {
      returnTo = route;
      route = "masuk";
    } else if (route === "staf-login" && state.staffSession) {
      route = "staf-dashboard";
    } else if (route === "masuk" && state.buyerSession) {
      route = "profil";
    }
    var routeChanged = state.route !== route;
    if (routeChanged) document.getElementById("app-view").replaceChildren();
    state.route = route;
    var hash = "#" + route;
    var historyEntry = returnTo ? { returnTo: returnTo } : {};
    if (options.claimId) historyEntry.claimId = options.claimId;
    if (options.replace || window.location.hash === hash) {
      window.history.replaceState(historyEntry, "", hash);
    } else {
      window.history.pushState(historyEntry, "", hash);
    }
    var menuBtn = document.getElementById("mobile-menu-btn");
    var menuPanel = document.getElementById("nav-utama-panel");
    if (menuBtn && menuPanel) {
      menuBtn.setAttribute("aria-expanded", "false");
      menuPanel.classList.remove("is-open");
    }
    if (routeChanged && resetAlert !== false) window.scrollTo(0, 0);
    updateNavAndRoute();
  }

  function productArtwork(product) {
    return product.imageUrl
      ? '<img class="product-photo" src="' + esc(product.imageUrl) + '" alt="' + esc(product.name) + '">'
      : productSvg(product.category, product.platform);
  }

  function lineKey(item) {
    return JSON.stringify([item.productId, item.color || ""]);
  }

  function productQuantity(items, productId) {
    return items.reduce(function (sum, item) { return sum + (item.productId === productId ? item.quantity : 0); }, 0);
  }

  function cartItem(product, color) {
    return { productId: product.id, name: product.name, platform: product.platform,
      sellingPrice: product.sellingPrice, quantity: 1, maxStock: product.stock, color: color || null };
  }

  function renderProductCardHtml(product) {
    var stock = product.stock;
    var condition = product.conditionStatus === "Baru" ? "BARU" : "BEKAS";
    var stockClass = stock < 5 ? "chip-rose" : "chip-mint";
    var stockLabel = stock <= 0 ? "Stok Habis" : stock < 5 ? "Stok Terbatas (" + stock + ")" : "Tersedia " + stock + " unit";
    return '<article class="product-card product-card-link">'
      + '<div class="product-art ' + cardToneClass(product.platform, product.category) + '">'
      + '<span class="art-badge-left chip ' + (condition === "BARU" ? "chip-indigo" : "chip-rose") + '">' + condition + '</span>'
      + '<span class="art-badge-right">' + esc(product.platform) + '</span>' + productArtwork(product) + '</div>'
      + '<div class="product-body"><div class="product-meta-row"><span>' + esc(product.category) + '</span></div>'
      + '<h3 class="product-title">' + esc(product.name) + '</h3><div class="product-price">' + rp(product.sellingPrice) + '</div>'
      + '<div><span class="chip ' + stockClass + '">' + stockLabel + '</span></div></div>'
      + '<button type="button" class="product-card-control" data-detail-prod="' + esc(product.id)
      + '" aria-label="Detail ' + esc(product.name) + '"></button></article>';
  }

  function bindProductCardEvents(container, products) {
    container.querySelectorAll("[data-detail-prod]").forEach(function (button) {
      button.addEventListener("click", function () {
        var product = products.find(function (item) { return item.id === button.getAttribute("data-detail-prod"); });
        if (!product) return;
        var outOfStock = product.stock <= 0;
        var colors = product.colors || [];
        var colorField = colors.length
          ? '<div class="field-group"><label for="product-color">Warna</label><select id="product-color" required>'
            + '<option value="">Pilih warna</option>' + colors.map(function (color) {
              return '<option value="' + esc(color) + '">' + esc(color) + '</option>';
            }).join("") + '</select></div>'
          : "";
        openDialog(
          '<div class="row-actions"><span class="chip chip-indigo">' + (product.conditionStatus === "Baru" ? "Baru" : "Bekas")
          + '</span><span class="chip chip-sky">' + esc(product.platform) + ' / ' + esc(product.category) + '</span></div>',
          product.name,
          '<form class="form-stack" id="product-detail-form"><div class="product-art detail-product-art '
          + cardToneClass(product.platform, product.category) + '">' + productArtwork(product) + '</div>'
          + '<div class="row-actions detail-product-summary"><strong class="product-price">' + rp(product.sellingPrice)
          + '</strong><span class="chip ' + (outOfStock ? "chip-rose" : "chip-mint") + '">'
          + (outOfStock ? "Stok Habis" : "Sisa stok " + product.stock + " unit") + '</span></div>'
          + (product.description ? '<p class="page-lead">' + esc(product.description) + '</p>' : '')
          + colorField
          + '<p class="alert alert-error" data-product-error role="alert" hidden></p>'
          + '<div class="modal-foot"><button type="submit" class="btn btn-outline" name="action" value="cart"'
          + (outOfStock ? ' disabled' : '') + '>Masukkan Keranjang</button>'
          + '<button type="submit" class="btn btn-primary" name="action" value="buy"'
          + (outOfStock ? ' disabled' : '') + '>Beli Langsung</button></div></form>',
          function (body) {
            body.querySelector("#product-detail-form").addEventListener("submit", function (event) {
              event.preventDefault();
              if (outOfStock) return;
              var field = body.querySelector("#product-color");
              var item = cartItem(product, field ? field.value : null);
              if (event.submitter && event.submitter.value === "buy") {
                saveJson(directCheckoutKey, { id: crypto.randomUUID(), customerId: state.buyerUser ? state.buyerUser.id : null, item: item }, sessionStorage);
                navigate("beli-langsung");
                return;
              }
              if (productQuantity(state.buyerCart, item.productId) >= product.stock) {
                var error = body.querySelector("[data-product-error]");
                error.textContent = "Jumlah di keranjang sudah mencapai stok yang tersedia.";
                error.hidden = false;
                return;
              }
              var existing = state.buyerCart.find(function (entry) { return lineKey(entry) === lineKey(item); });
              if (existing) existing.quantity += 1;
              else state.buyerCart.push(item);
              saveJson(cartKey(), state.buyerCart);
              renderNav();
              closeDialog();
              showAlert(product.name + " ditambahkan ke keranjang.", "success");
            });
          }
        );
      });
    });
  }

  function animateHero(root) {
    var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var title = root.querySelector(".hero-title-text");
    var phrases = [
      { element: title, text: title.textContent, speed: 36 },
      { element: root.querySelector(".hero-copy-text"), speed: 22 },
      { element: root.querySelector(".hero-detail-text"), speed: 18 }
    ];
    phrases.forEach(function (phrase) { phrase.text = phrase.element.textContent; });
    var index = 0;
    var frame, timer;

    function stop() {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    }

    function play(lines) {
      var start;
      function tick(now) {
        if (start === undefined) start = now;
        var elapsed = now - start;
        var pending = false;
        for (var line of lines) {
          var length = Math.max(0, Math.min(line.text.length, Math.floor(elapsed / line.speed)));
          if (line.element.textContent.length !== length) line.element.textContent = line.text.slice(0, length);
          if (length < line.text.length) pending = true;
          elapsed -= line.speed * line.text.length + 110;
        }
        if (pending) frame = requestAnimationFrame(tick);
      }
      lines.forEach(function (line) { line.element.textContent = ""; });
      frame = requestAnimationFrame(tick);
      timer = setTimeout(next, 8000);
    }

    function next() {
      index = (index + 1) % heroTitles.length;
      phrases[0].text = heroTitles[index];
      play(phrases.slice(0, 1));
    }

    function updateMotion() {
      stop();
      phrases.forEach(function (phrase) { phrase.element.textContent = phrase.text; });
      if (!motion.matches) timer = setTimeout(next, 8000);
    }

    motion.addEventListener("change", updateMotion);
    if (!motion.matches) play(phrases);
    return function () {
      stop();
      motion.removeEventListener("change", updateMotion);
    };
  }

  function recommendProducts(products) {
    var cartIds = new Set(state.buyerCart.map(function (item) { return item.productId; }));
    var inCart = products.filter(function (product) { return cartIds.has(product.id); });
    var platforms = new Set(inCart.map(function (product) { return product.platform; }));
    var categories = new Set(inCart.map(function (product) { return product.category; }));
    function affinity(product) {
      return (platforms.has(product.platform) ? 2 : 0) + (categories.has(product.category) ? 1 : 0);
    }
    var ranked = products.filter(function (product) { return product.stock > 0 && !cartIds.has(product.id); })
      .sort(function (a, b) { return affinity(b) - affinity(a) || b.soldCount - a.soldCount; });
    var seen = new Set();
    var firstByCategory = ranked.filter(function (product) {
      if (seen.has(product.category)) return false;
      seen.add(product.category);
      return true;
    });
    var featuredIds = new Set(firstByCategory.map(function (product) { return product.id; }));
    return firstByCategory.concat(ranked.filter(function (product) { return !featuredIds.has(product.id); })).slice(0, 7);
  }

  function renderProductShelf(id, title, products, sort) {
    if (!products.length) return "";
    return '<section class="product-shelf" aria-labelledby="' + id + '-title">'
      + '<div class="section-bar"><h2 id="' + id + '-title">' + title + '</h2></div><div class="product-shelf-row">'
      + '<button type="button" class="btn icon-button shelf-arrow shelf-arrow-prev" data-shelf-direction="-1" aria-label="Geser ke kiri" aria-controls="' + id + '">&larr;</button>'
      + '<div class="product-shelf-track" id="' + id + '" tabindex="0" role="region" aria-labelledby="' + id + '-title">'
      + products.map(renderProductCardHtml).join("")
      + '<div class="card shelf-end"><button type="button" class="btn btn-primary" data-shelf-sort="' + sort
      + '" data-nav="katalog">Lihat lainnya &rarr;</button></div></div>'
      + '<button type="button" class="btn icon-button shelf-arrow shelf-arrow-next" data-shelf-direction="1" aria-label="Geser ke kanan" aria-controls="' + id + '">&rarr;</button>'
      + '</div></section>';
  }

  function renderCategoryTile(category, label, attributes, hint) {
    var [tone, icon] = categoryArt.get(category.toLowerCase()) || categoryArt.get("semua");
    return '<button type="button" class="cat-tile cat-tile-' + tone + '"' + attributes
      + '><span class="cat-name">' + esc(label) + '</span>'
      + (hint ? '<span class="cat-meta">' + esc(hint) + '</span>' : "")
      + '<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">'
      + icon + '</svg></button>';
  }

  async function renderBeranda(root) {
    var products = await apiFetch("/api/products?sortBy=terlaris");
    var popular = products.filter(function (product) { return product.soldCount > 0; }).slice(0, 7);
    var recommended = recommendProducts(products);
    var title = esc(heroTitles[0]);
    var copy = "Konsol, game fisik, dan aksesori siap dibeli.";
    var detail = "Cari berdasarkan platform dan kondisi, lalu cek stok sebelum checkout.";
    root.innerHTML =
      '<section class="hero-grid" aria-labelledby="judul-hero">'
      + '<div class="hero-intro"><h1 id="judul-hero" class="hero-title"><span class="sr-only">' + title + '</span>'
      + '<span class="hero-text-space" aria-hidden="true">' + title + '</span><span class="hero-title-text" aria-hidden="true">' + title + '</span></h1>'
      + '<p class="hero-copy"><span class="sr-only">' + copy + '</span><span class="hero-text-space" aria-hidden="true">' + copy
      + '</span><span class="hero-copy-text" aria-hidden="true">' + copy + '</span></p>'
      + '<p class="hero-detail"><span class="sr-only">' + detail + '</span><span class="hero-text-space" aria-hidden="true">' + detail
      + '</span><span class="hero-detail-text" aria-hidden="true">' + detail + '</span></p>'
      + '<div class="hero-cta-row"><button type="button" class="btn btn-primary" data-nav="katalog">Belanja Katalog</button></div></div>'
      + '<div class="category-matrix">'
      + ["Konsol", "Game", "Aksesori"].map(function (category) {
        return renderCategoryTile(category, category, ' data-cat-jump="' + category + '"');
      }).join("")
      + renderCategoryTile("Garansi & Retur", "Garansi & Retur", ' data-nav="bantuan"', "Klaim 7 Hari →")
      + "</div></section>"
      + '<section class="trust-strip">'
      + '<article class="trust-item"><h2>100% Original &amp; Teruji</h2><p>Unit baru dan bekas terawat lulus uji fungsi.</p></article>'
      + '<article class="trust-item"><h2>Garansi Tukar Unit 7 Hari</h2><p>Tukar unit atau servis dengan bukti foto/video.</p></article>'
      + '<article class="trust-item"><h2>Hanya Stok Tersedia</h2><p>Ready stock, mendukung QRIS, Debit, dan Tunai.</p></article>'
      + "</section>"
      + renderProductShelf("produk-terlaris", "Produk Terlaris", popular, "terlaris")
      + renderProductShelf("rekomendasi-produk", "Rekomendasi Produk", recommended, "kode");

    root.querySelectorAll("[data-cat-jump]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.catalogFilter = { ...catalogDefaults, category: el.getAttribute("data-cat-jump") };
        navigate("katalog");
      });
    });
    root.querySelectorAll("[data-shelf-direction]").forEach(function (button) {
      button.addEventListener("click", function () {
        var track = root.querySelector("#" + button.getAttribute("aria-controls"));
        var direction = Number(button.getAttribute("data-shelf-direction"));
        track.scrollBy({ left: track.clientWidth * direction, behavior: "auto" });
      });
    });
    root.querySelectorAll("[data-shelf-sort]").forEach(function (button) {
      button.addEventListener("click", function () {
        state.catalogFilter = { ...catalogDefaults, sortBy: button.getAttribute("data-shelf-sort") };
      });
    });
    bindProductCardEvents(root, products);
  }

  async function renderKatalog(root) {
    var f = state.catalogFilter;
    var q = new URLSearchParams({
      keyword: f.keyword,
      category: f.category,
      platform: f.platform,
      conditionStatus: f.conditionStatus,
      sortBy: f.sortBy
    });
    var [products, categories] = await Promise.all([
      apiFetch("/api/products?" + q.toString()),
      apiFetch("/api/categories")
    ]);
    var categoryTiles = ["SEMUA"].concat(categories.map(function (category) { return category.name; }))
      .map(function (category) {
        var label = category === "SEMUA" ? "Semua Kategori" : category;
        return renderCategoryTile(category, label, ' data-catalog-category="' + esc(category) + '" aria-pressed="'
          + (category === f.category) + '"');
    }).join("");
    root.innerHTML =
      '<div class="page-head"><div><h1>Katalog Game &amp; Konsol</h1></div></div>'
      + '<form class="catalog-filters" id="form-katalog" aria-label="Filter katalog">'
      + '<div class="catalog-categories" role="group" aria-label="Kategori">' + categoryTiles + '</div>'
      + '<div class="field-group catalog-search"><label for="kat-q">Cari Produk</label><input type="search" id="kat-q" value="' + esc(f.keyword) + '" placeholder="Cari produk atau kode, misalnya PRD-001"></div>'
      + '<div class="field-group"><label for="kat-plat">Platform</label><select id="kat-plat"><option value="SEMUA">Semua Platform</option><option value="PS5">PS5</option><option value="SWITCH">SWITCH</option><option value="PS4">PS4</option><option value="PS2">PS2</option><option value="PS1">PS1</option><option value="PS Vita">PS Vita</option></select></div>'
      + '<div class="field-group"><label for="kat-kond">Kondisi</label><select id="kat-kond"><option value="SEMUA">Semua Kondisi</option><option value="Baru">Baru</option><option value="Bekas">Bekas</option></select></div>'
      + '<div class="field-group"><label for="kat-urut">Urutkan</label><select id="kat-urut"><option value="kode">Kode Produk</option><option value="terlaris">Paling Laris</option><option value="termurah">Harga Terendah</option><option value="termahal">Harga Tertinggi</option></select></div>'
      + '<div class="row-actions catalog-filter-actions"><button type="submit" class="btn btn-primary">Terapkan</button><button type="button" class="btn btn-outline" id="btn-kat-reset">Reset</button></div>'
      + "</form>"
      + (products.length === 0
        ? '<div class="empty-state"><h2>Tidak ada produk yang cocok</h2><p>Ubah kata kunci atau reset filter kategori dan platform.</p><button type="button" class="btn btn-primary" id="btn-kat-reset2">Tampilkan Semua</button></div>'
        : '<div class="product-grid">' + products.map(renderProductCardHtml).join("") + "</div>");

    root.querySelector("#kat-plat").value = f.platform;
    root.querySelector("#kat-kond").value = f.conditionStatus;
    root.querySelector("#kat-urut").value = f.sortBy;

    function applyFilters(category) {
      state.catalogFilter = {
        keyword: root.querySelector("#kat-q").value,
        category: category,
        platform: root.querySelector("#kat-plat").value,
        conditionStatus: root.querySelector("#kat-kond").value,
        sortBy: root.querySelector("#kat-urut").value
      };
      renderRoute();
    }
    root.querySelector("#form-katalog").addEventListener("submit", function (e) {
      e.preventDefault();
      applyFilters(f.category);
    });
    root.querySelectorAll("[data-catalog-category]").forEach(function (tile) {
      tile.addEventListener("click", function () {
        applyFilters(tile.getAttribute("data-catalog-category"));
      });
    });
    var resetFn = function () {
      state.catalogFilter = { ...catalogDefaults };
      renderRoute();
    };
    root.querySelector("#btn-kat-reset").addEventListener("click", resetFn);
    if (root.querySelector("#btn-kat-reset2")) root.querySelector("#btn-kat-reset2").addEventListener("click", resetFn);
    bindProductCardEvents(root, products);
  }

  function paymentLabel(status) {
    return { PENDING: "Menunggu pembayaran", FAILED: "Pembayaran berakhir", REFUNDED: "Dana dikembalikan",
      REVIEW: "Pembayaran perlu ditinjau", PAID: "Lunas" }[status] || "Lunas";
  }

  function paymentPath(receipt) {
    return "/api/store/orders/" + encodeURIComponent(receipt) + "/payment";
  }

  function loadSnap(payment) {
    if (window.snap && typeof window.snap.pay === "function") return Promise.resolve();
    if (!snapReady) {
      snapReady = new Promise(function (resolve, reject) {
        if (!["https://app.midtrans.com/snap/snap.js", "https://app.sandbox.midtrans.com/snap/snap.js"].includes(payment.scriptUrl)) {
          reject(new Error("Alamat Snap Midtrans tidak valid."));
          return;
        }
        var script = document.createElement("script");
        script.src = payment.scriptUrl;
        script.dataset.clientKey = payment.clientKey;
        var timeout = setTimeout(fail, 12000);
        function fail() {
          clearTimeout(timeout);
          script.remove();
          reject(new Error("Snap belum bisa dibuka. Coba kembali dari Pesanan Saya."));
        }
        script.addEventListener("error", fail, { once: true });
        script.addEventListener("load", function () {
          if (!window.snap || typeof window.snap.pay !== "function") return fail();
          clearTimeout(timeout);
          resolve();
        }, { once: true });
        document.head.append(script);
      }).catch(function (error) {
        snapReady = null;
        throw error;
      });
    }
    return snapReady;
  }

  async function checkPayment(receipt, expectedToken) {
    if (expectedToken !== currentToken(state.buyerSession)) return;
    try {
      var result = await apiFetch(paymentPath(receipt), { method: "POST" });
      if (expectedToken !== currentToken(state.buyerSession) || state.route !== "pesanan") return;
      showAlert(paymentLabel(result.order.paymentStatus) + " (" + receipt + ").",
        result.order.paymentStatus === "FAILED" ? "error" : "success");
      renderRoute();
    } catch (error) {
      if (expectedToken === currentToken(state.buyerSession)) showAlert(error.message, "error");
    }
  }

  async function showSnap(receipt, payment, expectedToken) {
    await loadSnap(payment);
    if (expectedToken !== currentToken(state.buyerSession) || state.route !== "pesanan") return;
    var update = function () { checkPayment(receipt, expectedToken); };
    window.snap.pay(payment.token, { onSuccess: update, onPending: update, onError: update, onClose: update });
  }

  async function renderKeranjang(root, direct = false) {
    var draft = direct ? loadJson(directCheckoutKey, null, sessionStorage) : null;
    var customerId = state.buyerUser ? state.buyerUser.id : null;
    var items = direct ? (draft && draft.customerId === customerId ? [draft.item] : []) : state.buyerCart;
    var checkoutRoute = direct ? "beli-langsung" : "keranjang";
    if (items.length === 0) {
      root.innerHTML =
        '<div class="page-head"><h1>' + (direct ? "Beli Langsung" : "Keranjang &amp; Checkout") + '</h1></div>'
        + '<div class="empty-state"><h2>Keranjang belanja masih kosong</h2><p>Pilih konsol, kaset fisik, atau aksesori dari Katalog Game.</p><button type="button" class="btn btn-primary" data-nav="katalog">Buka Katalog Game</button></div>';
      return;
    }

    var version = renderVersion;
    var products = await apiFetch("/api/products");
    if (version !== renderVersion) return;
    var stockById = new Map(products.map(function (p) { return [p.id, p]; }));
    function persistItems(updated) {
      items = updated;
      if (direct) {
        draft.item = updated[0];
        saveJson(directCheckoutKey, draft, sessionStorage);
      } else {
        state.buyerCart = updated;
        saveJson(cartKey(), updated);
      }
    }
    function colorOptions(item) {
      var product = stockById.get(item.productId);
      return product ? product.colors || [] : [];
    }
    function invalidColor(item) {
      var options = colorOptions(item);
      return options.length ? !options.includes(item.color) : Boolean(item.color);
    }
    var refreshed = items.map(function (item) {
      var product = stockById.get(item.productId);
      return Object.assign({}, item, { maxStock: product ? product.stock : 0,
        sellingPrice: product ? product.sellingPrice : item.sellingPrice });
    });
    if (JSON.stringify(refreshed) !== JSON.stringify(items)) persistItems(refreshed);
    var total = items.reduce(function (s, i) { return s + i.sellingPrice * i.quantity; }, 0);
    var shortage = items.some(function (i) {
      return productQuantity(items, i.productId) > i.maxStock || invalidColor(i);
    });
    var bu = state.checkoutDraft || state.buyerUser || {};
    var totalRow = '<div class="checkout-total"><span>Total Pembayaran</span><strong>' + rp(total) + '</strong></div>';
    var rows = items.map(function (it) {
      var key = esc(lineKey(it));
      var amount = productQuantity(items, it.productId);
      var colors = colorOptions(it);
      var selectColor = invalidColor(it) && it.maxStock > 0;
      var color = selectColor
        ? '<div class="field-group"><label>Perbarui warna<select data-cart-color="' + key + '">'
          + '<option value="pending">Pilih warna</option>' + (colors.length ? colors.map(function (value) {
            return '<option value="' + esc(value) + '">' + esc(value) + '</option>';
          }).join("") : '<option value="">Tanpa pilihan warna</option>') + '</select></label></div>'
        : it.color ? '<div class="item-price-note">Warna ' + esc(it.color) + '</div>' : '';
      var controls = direct ? "" : '<div class="row-actions"><div class="qty-control">'
        + '<button type="button" class="qty-btn" data-cart-delta="-1" data-cart-key="' + key + '" aria-label="Kurangi">-</button>'
        + '<span class="cart-quantity">' + it.quantity + '</span>'
        + '<button type="button" class="qty-btn" data-cart-delta="1" data-cart-key="' + key + '" aria-label="Tambah"'
        + (amount >= it.maxStock ? ' disabled' : '') + '>+</button></div>'
        + '<button type="button" class="btn btn-danger-soft btn-sm" data-cart-del="' + key + '">Hapus</button></div>';
      return '<div class="cart-row checkout-item"><div>'
        + '<span class="chip chip-indigo">' + esc(it.platform) + '</span> <span class="mono">' + esc(it.productId) + '</span>'
        + '<div><strong>' + esc(it.name) + '</strong></div>' + color
        + '<div class="item-price-note">' + rp(it.sellingPrice) + ' / unit &middot; Stok ' + it.maxStock + '</div>'
        + (amount > it.maxStock ? '<div class="cart-stock-warning">' + (it.maxStock ? "Jumlah melebihi stok tersedia." : "Stok habis.") + '</div>' : '')
        + '</div><div><div class="product-price">' + rp(it.sellingPrice * it.quantity) + '</div>' + controls + '</div></div>';
    }).join("");

    var checkoutPanel = !state.buyerUser
      ? '<section class="card checkout-panel"><h2>Ringkasan Pesanan</h2>' + totalRow
        + '<button type="button" class="btn btn-primary btn-block" id="btn-checkout-login">Masuk untuk Checkout</button></section>'
      : '<section class="card checkout-panel"><h2>Pengiriman &amp; Pembayaran</h2>'
        + '<form class="form-stack" id="form-checkout">'
        + '<div class="form-grid-2"><div class="field-group"><label for="co-nama">Nama Penerima</label><input type="text" id="co-nama" autocomplete="shipping name" maxlength="100" required value="' + esc(bu.name || "") + '"></div>'
        + '<div class="field-group"><label for="co-hp">No. WhatsApp / HP</label><input type="tel" id="co-hp" autocomplete="shipping tel" maxlength="20" required value="' + esc(bu.phone || "") + '"></div></div>'
        + '<div class="field-group"><label for="co-email">Email Penerima</label><input type="email" id="co-email" autocomplete="shipping email" maxlength="100" required value="' + esc(bu.email || "") + '"></div>'
        + '<div class="field-group"><label for="co-alamat">Alamat</label><textarea id="co-alamat" autocomplete="shipping street-address" maxlength="1000" required>' + esc(bu.address || "") + '</textarea></div>'
        + totalRow
        + '<button type="submit" class="btn btn-primary btn-block"' + (shortage ? ' disabled' : '') + '>Pilih Metode Pembayaran</button></form></section>';

    root.innerHTML =
      '<div class="page-head"><h1>' + (direct ? "Beli Langsung" : "Keranjang &amp; Checkout") + '</h1>'
      + '<button type="button" class="btn btn-outline btn-sm" data-nav="katalog">Kembali ke Katalog</button></div>'
      + '<div class="split-layout">'
      + '<section class="card"><h2>Produk Pilihan</h2>' + rows + "</section>"
      + checkoutPanel + "</div>";

    function updateItems(updated) {
      persistItems(updated);
      if (!direct) renderNav();
      renderRoute();
    }

    root.querySelectorAll("[data-cart-delta]").forEach(function (button) {
      button.addEventListener("click", async function () {
        var key = button.getAttribute("data-cart-key");
        var item = items.find(function (entry) { return lineKey(entry) === key; });
        var delta = Number(button.getAttribute("data-cart-delta"));
        if (!item || (delta > 0 && productQuantity(items, item.productId) >= item.maxStock)) return;
        if (item.quantity + delta <= 0 && !await confirmAction("Hapus produk dari keranjang?", this)) return;
        item.quantity += delta;
        updateItems(items.filter(function (entry) { return entry.quantity > 0; }));
      });
    });

    root.querySelectorAll("[data-cart-del]").forEach(function (button) {
      button.addEventListener("click", async function () {
        if (!await confirmAction("Hapus produk dari keranjang?", this)) return;
        var key = button.getAttribute("data-cart-del");
        updateItems(items.filter(function (entry) { return lineKey(entry) !== key; }));
      });
    });

    root.querySelectorAll("[data-cart-color]").forEach(function (select) {
      select.addEventListener("change", function () {
        var key = select.getAttribute("data-cart-color");
        var item = items.find(function (entry) { return lineKey(entry) === key; });
        if (!item || select.selectedIndex === 0) return;
        item.color = select.value || null;
        var match = items.find(function (entry) { return entry !== item && lineKey(entry) === lineKey(item); });
        if (match) {
          match.quantity += item.quantity;
          updateItems(items.filter(function (entry) { return entry !== item; }));
        } else updateItems(items);
      });
    });

    var loginButton = root.querySelector("#btn-checkout-login");
    if (loginButton) {
      loginButton.addEventListener("click", function () {
        navigate("masuk", true, { returnTo: checkoutRoute });
      });
      return;
    }

    var form = root.querySelector("#form-checkout");
    form.addEventListener("input", function () {
      state.checkoutDraft = {
        name: form.querySelector("#co-nama").value,
        phone: form.querySelector("#co-hp").value,
        email: form.querySelector("#co-email").value,
        address: form.querySelector("#co-alamat").value
      };
    });
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var ownerKey = cartKey();
      var token = currentToken(state.buyerSession);
      var submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        var payload = {
          customerName: root.querySelector("#co-nama").value,
          customerPhone: root.querySelector("#co-hp").value,
          customerEmail: root.querySelector("#co-email").value,
          customerAddress: root.querySelector("#co-alamat").value,
          items: items.map(function (i) { return { productId: i.productId, quantity: i.quantity, color: i.color || null }; })
        };
        var requestBody = JSON.stringify(payload);
        var digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(requestBody));
        var fingerprint = Array.from(new Uint8Array(digest), function (byte) {
          return byte.toString(16).padStart(2, "0");
        }).join("");
        if (token !== currentToken(state.buyerSession)) return;
        var checkoutStateKey = "liolio-checkout:" + state.buyerUser.id + (direct ? ":direct" : "");
        var checkout = loadJson(checkoutStateKey, null);
        if (!checkout || checkout.fingerprint !== fingerprint) {
          checkout = { id: crypto.randomUUID(), fingerprint: fingerprint };
          saveJson(checkoutStateKey, checkout);
        }
        var result = await apiFetch("/api/store/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": checkout.id },
          body: requestBody
        });
        saveJson(checkoutStateKey, null);
        var order = result.order;
        if (direct) {
          var pending = loadJson(directCheckoutKey, null, sessionStorage);
          if (pending && pending.id === draft.id) saveJson(directCheckoutKey, null, sessionStorage);
        } else {
          var latest = ownerKey === cartKey() ? state.buyerCart : loadJson(ownerKey, []);
          var purchased = new Map(payload.items.map(function (i) { return [lineKey(i), i.quantity]; }));
          var remaining = latest.map(function (item) {
            return Object.assign({}, item, { quantity: item.quantity - (purchased.get(lineKey(item)) || 0) });
          }).filter(function (item) { return item.quantity > 0; });
          saveJson(ownerKey, remaining);
          if (ownerKey === cartKey()) {
            state.buyerCart = remaining;
            renderNav();
          }
        }
        if (token === currentToken(state.buyerSession) && state.route === checkoutRoute) {
          state.checkoutDraft = null;
          showAlert("Pesanan " + order.receiptNumber + " dibuat. " + paymentLabel(order.paymentStatus) + ".", "success");
          navigate("pesanan", false);
          if (result.payment) await showSnap(order.receiptNumber, result.payment, token);
        }
      } catch (err) {
        showAlert(err.message, "error");
      } finally { submit.disabled = false; }
    });
  }

  async function renderPesanan(root) {
    var products = await apiFetch("/api/products");
    var prodMap = {};
    products.forEach(function (p) { prodMap[p.id] = p; });

    var orders = state.buyerUser ? await apiFetch("/api/store/orders") : [];

    var html = '<div class="page-head"><div><h1>Pesanan Saya</h1></div>'
      + '<div class="row-actions">' + (!state.buyerUser ? '<button type="button" class="btn btn-outline btn-sm" data-nav="masuk">Masuk Akun Pembeli</button>' : "")
      + '<button type="button" class="btn btn-primary btn-sm" data-nav="katalog">+ Belanja Lagi</button></div></div>';

    if (orders.length === 0) {
      html += '<div class="empty-state"><h2>Belum ada pesanan</h2><button type="button" class="btn btn-primary" data-nav="katalog">Lihat Katalog Game</button></div>';
      root.innerHTML = html;
      return;
    }

    html += '<div class="form-stack">' + orders.map(function (o) {
      var itemLines = (o.items || []).map(function (it) {
        var pn = prodMap[it.productId] ? prodMap[it.productId].name : it.productId;
        return '<div class="cart-row"><div><div style="font-weight:700;">' + esc(pn) + (it.color ? " &middot; " + esc(it.color) : "") + '</div><div style="font-size:0.84rem; color:var(--text-muted);"><span class="mono">' + esc(it.productId) + "</span> / " + it.quantity + " unit x " + rp(it.sellingPrice) + '</div></div><div style="font-weight:700;">' + rp(it.subtotal) + "</div></div>";
      }).join("");
      var paid = !o.paymentStatus || o.paymentStatus === "PAID";
      var shipStatus = !paid ? paymentLabel(o.paymentStatus)
        : o.channel === "ONLINE" ? (o.shippingStatus || "Menunggu Dikirim") : "Pembelian di toko";
      var paymentButtons = o.paymentStatus === "PENDING"
        ? '<button type="button" class="btn btn-primary btn-sm" data-pay-order="' + esc(o.receiptNumber) + '">Lanjut Bayar</button>'
          + '<button type="button" class="btn btn-outline btn-sm" data-check-order="' + esc(o.receiptNumber) + '">Cek Status</button>'
        : '';
      var warrantyUntil = new Date(o.saleDate + "T00:00:00");
      warrantyUntil.setDate(warrantyUntil.getDate() + 7);
      var returnAction = !paid ? "" : new Date(todayIso() + "T00:00:00") <= warrantyUntil
        ? '<button type="button" class="btn btn-amber-soft btn-sm" data-open-retur="' + esc(o.receiptNumber) + '">Ajukan Retur</button>'
        : '<span class="page-lead">Garansi berakhir</span>';
      var shipCls = shipStatus === "Selesai" ? "chip-mint" : (shipStatus === "Dikirim" ? "chip-indigo" : "chip-amber");
      var resiBadge = o.trackingNumber ? '<span class="mono chip chip-sky">Resi: ' + esc(o.trackingNumber) + "</span>" : "";
      return '<article class="card"><div class="row-actions" style="justify-content:space-between; width:100%; margin-bottom:12px;"><div class="row-actions"><span class="mono" style="font-weight:800; color:var(--logo-indigo);">' + esc(o.receiptNumber) + '</span><span style="color:var(--text-muted);">' + esc(o.saleDate) + '</span><span class="chip chip-indigo">' + esc(o.paymentMethod) + '</span>' + resiBadge + '</div><span class="chip ' + shipCls + '">' + esc(shipStatus) + '</span></div>'
        + itemLines
        + '<div class="row-actions" style="justify-content:space-between; width:100%; padding-top:14px;"><div><div style="font-size:0.82rem; color:var(--text-muted);">Total Belanja</div><div class="product-price" style="font-size:1.35rem;">' + rp(o.totalPaid) + '</div></div><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-view-nota="' + esc(o.receiptNumber) + '">Lihat Nota</button>' + paymentButtons + returnAction + '</div></div></article>';
    }).join("") + "</div>";
    root.innerHTML = html;

    root.querySelectorAll("[data-pay-order]").forEach(function (button) {
      button.addEventListener("click", async function () {
        if (!await confirmAction("Lanjutkan pembayaran pesanan ini?", this)) return;
        var receipt = button.getAttribute("data-pay-order");
        var token = currentToken(state.buyerSession);
        button.disabled = true;
        try {
          var result = await apiFetch(paymentPath(receipt), { method: "POST" });
          if (token !== currentToken(state.buyerSession) || state.route !== "pesanan") return;
          if (result.payment) await showSnap(receipt, result.payment, token);
          else {
            showAlert(result.order.paymentStatus === "PENDING"
              ? "Sesi Snap sudah berakhir, status pembayaran sedang dikonfirmasi."
              : paymentLabel(result.order.paymentStatus), "success");
            renderRoute();
          }
        } catch (error) { showAlert(error.message, "error"); }
        finally { button.disabled = false; }
      });
    });

    root.querySelectorAll("[data-check-order]").forEach(function (button) {
      button.addEventListener("click", async function () {
        button.disabled = true;
        try { await checkPayment(button.getAttribute("data-check-order"), currentToken(state.buyerSession)); }
        finally { button.disabled = false; }
      });
    });

    root.querySelectorAll("[data-view-nota]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var o = orders.find(function (x) { return x.receiptNumber === btn.getAttribute("data-view-nota"); });
        if (!o) return;
        showReceiptDialog(o, prodMap);
      });
    });

    root.querySelectorAll("[data-open-retur]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var o = orders.find(function (x) { return x.receiptNumber === btn.getAttribute("data-open-retur"); });
        if (!o) return;
        var quantities = new Map();
        (o.items || []).forEach(function (it) {
          quantities.set(it.productId, (quantities.get(it.productId) || 0) + it.quantity);
        });
        var opts = Array.from(quantities, function ([productId, quantity]) {
          return { productId: productId, quantity: quantity };
        }).map(function (it) {
          var pn = prodMap[it.productId] ? prodMap[it.productId].name : it.productId;
          return '<option value="' + esc(it.productId) + '">' + esc(it.productId) + " - " + esc(pn) + " (Maks " + it.quantity + ")</option>";
        }).join("");

        openDialog(
          '<span class="chip chip-rose">KLAIM GARANSI 7 HARI</span>',
          "Ajukan Retur Nota " + o.receiptNumber,
          '<form class="form-stack" id="form-modal-retur">'
          + '<div class="form-grid-2"><div class="field-group"><label for="mr-prod">Produk Bermasalah</label><select id="mr-prod" required>' + opts + "</select></div>"
          + '<div class="field-group"><label for="mr-qty">Jumlah Unit</label><input type="number" id="mr-qty" min="1" value="1" required></div></div>'
          + '<div class="field-group"><label for="mr-alasan">Jelaskan Kendala Produk</label><textarea id="mr-alasan" required placeholder="Contoh: Kaset gagal terbaca di konsol atau tombol analog drift"></textarea></div>'
          + '<div class="field-group"><label for="mr-media">Unggah Foto atau Video Bukti Kendala (JPG/PNG/WEBP/MP4/WEBM)</label><input type="file" id="mr-media" accept="image/*,video/*" required><div id="mr-prev" class="media-preview-box" hidden></div></div>'
          + '<div class="field-group"><label for="mr-solusi">Solusi Penyelesaian</label><select id="mr-solusi"><option value="Tukar Unit Baru">Tukar Unit Baru</option><option value="Servis Garansi">Servis Garansi</option><option value="Refund">Refund Dana</option></select></div>'
          + '<div class="modal-foot"><button type="button" class="btn btn-outline" id="mr-batal">Batal</button><button type="submit" class="btn btn-primary">Kirim Pengajuan Retur</button></div></form>',
          function (b) {
            b.querySelector("#mr-batal").addEventListener("click", closeDialog);
            bindFilePreview(b.querySelector("#mr-media"), b.querySelector("#mr-prev"));
            b.querySelector("#form-modal-retur").addEventListener("submit", async function (ev) {
              ev.preventDefault();
              try {
                var fd = new FormData();
                fd.append("receiptNumber", o.receiptNumber);
                fd.append("productId", b.querySelector("#mr-prod").value);
                fd.append("quantity", b.querySelector("#mr-qty").value);
                fd.append("reason", b.querySelector("#mr-alasan").value);
                fd.append("resolutionType", b.querySelector("#mr-solusi").value);
                fd.append("mediaFile", b.querySelector("#mr-media").files[0]);
                var created = await apiFetch("/api/store/returns", { method: "POST", body: fd });
                closeDialog();
                showAlert("Pengajuan retur " + created.id + " beserta bukti " + created.mediaType + " berhasil dikirim.", "success");
                navigate("bantuan", false);
              } catch (err) {
                showAlert(err.message, "error");
              }
            });
          }
        );
      });
    });
  }

  function showReceiptDialog(order, prodMap) {
    var rows = (order.items || []).map(function (it) {
      var pn = prodMap[it.productId] ? prodMap[it.productId].name : it.productId;
      return '<div class="cart-row"><div><div style="font-weight:700;">' + esc(pn) + (it.color ? " &middot; " + esc(it.color) : "") + '</div><div style="font-size:0.82rem; color:var(--text-muted);">' + it.quantity + " unit x " + rp(it.sellingPrice) + '</div></div><div style="font-weight:700;">' + rp(it.subtotal) + "</div></div>";
    }).join("");
    openDialog(
      '<span class="chip chip-indigo">BUKTI NOTA PENJUALAN LIOLIO.ID</span>',
      order.receiptNumber,
      '<p style="margin:0 0 12px; color:var(--text-muted); font-weight:600;">Tanggal: ' + esc(order.saleDate) + " | Pelanggan: " + esc(order.customerId) + " | Metode: " + esc(order.paymentMethod) + "</p>"
      + (order.paymentStatus ? '<p class="page-lead">' + esc(paymentLabel(order.paymentStatus)) + '</p>' : '')
      + (order.cashierId ? '<p class="page-lead">Kasir ' + esc(order.cashierId) + '</p>' : '')
      + rows
      + '<div class="row-actions" style="justify-content:space-between; width:100%; padding-top:14px;"><strong>Total Pembayaran</strong><span class="product-price" style="font-size:1.45rem;">' + rp(order.totalPaid) + "</span></div>"
      + '<div class="modal-foot no-print"><button type="button" class="btn btn-outline" id="rc-print">Cetak Nota</button><button type="button" class="btn btn-primary" id="rc-ok">Selesai</button></div>',
      function (b) {
        b.querySelector("#rc-print").addEventListener("click", function () { window.print(); });
        b.querySelector("#rc-ok").addEventListener("click", closeDialog);
      }
    );
  }

  function bindFilePreview(input, previewBox) {
    if (!input || !previewBox) return;
    input.addEventListener("change", function () {
      previewBox.innerHTML = "";
      if (!input.files || !input.files.length) {
        previewBox.hidden = true;
        return;
      }
      var f = input.files[0];
      var url = URL.createObjectURL(f);
      previewBox.hidden = false;
      if (f.type.indexOf("video/") === 0) {
        previewBox.innerHTML = '<video src="' + url + '" controls width="420" height="240"></video>';
      } else if (f.type.indexOf("image/") === 0) {
        previewBox.innerHTML = '<img src="' + url + '" alt="Pratinjau bukti retur" width="420" height="260">';
      } else {
        previewBox.textContent = "File: " + f.name;
      }
    });
  }

  async function renderBantuan(root) {
    var products = await apiFetch("/api/products");
    var prodMap = {};
    products.forEach(function (p) { prodMap[p.id] = p; });
    var returns = state.buyerUser ? await apiFetch("/api/store/returns") : [];

    var listHtml = returns.length === 0
      ? '<div class="empty-state"><h3>Belum ada pengajuan retur pada akun ini</h3><p>Masuk ke akun pembeli dan ajukan retur dari halaman Pesanan Saya jika unit mengalami kendala.</p><button type="button" class="btn btn-outline" data-nav="pesanan">Buka Pesanan Saya</button></div>'
      : '<div class="form-stack">' + returns.map(function (r) {
        var pn = prodMap[r.productId] ? prodMap[r.productId].name : r.productId;
        var chipCls = r.status === "Selesai" ? "chip-mint" : (r.status === "Ditolak" ? "chip-rose" : "chip-amber");
        var mediaBtn = r.mediaPath
          ? '<button type="button" class="btn btn-outline btn-sm" data-bnt-media="' + esc(r.mediaPath) + '" data-bnt-type="' + esc(r.mediaType) + '" data-bnt-code="' + esc(r.id) + '">' + (r.mediaType === "VIDEO" ? "Putar Bukti Video" : "Lihat Bukti Foto") + "</button>"
          : '<span style="font-size:0.82rem; color:var(--text-muted);">Tanpa lampiran media</span>';
        return '<article class="card"><div class="row-actions" style="justify-content:space-between; width:100%; margin-bottom:8px;"><div class="row-actions"><span class="mono" style="font-weight:800; color:var(--logo-indigo);">' + esc(r.id) + '</span><span>Nota: <strong class="mono">' + esc(r.receiptNumber) + '</strong></span><span style="color:var(--text-muted);">' + esc(r.returnDate) + '</span></div><span class="chip ' + chipCls + '">' + esc(r.status) + "</span></div>"
          + '<h3 style="margin-bottom:4px;"><span class="mono">' + esc(r.productId) + "</span> - " + esc(pn) + " (" + r.quantity + " unit)</h3>"
          + '<p style="margin:0 0 12px; color:var(--text-muted);">Kendala: ' + esc(r.reason) + "</p>"
          + '<div class="row-actions"><span class="chip chip-indigo">Solusi: ' + esc(r.resolutionType) + "</span>" + mediaBtn + "</div></article>";
      }).join("") + "</div>";

    root.innerHTML =
      '<div class="page-head"><div><h1>Bantuan &amp; Garansi Pembeli</h1><p class="page-lead">Perlindungan garansi 7 hari dengan lampiran bukti foto atau video kendala produk.</p></div>' + (state.buyerUser ? '<button type="button" class="btn btn-primary btn-sm" data-nav="pesanan">Pilih Pesanan untuk Retur</button>' : "") + '</div>'
      + '<section class="trust-strip">'
      + '<article class="kpi-card kpi-indigo"><h2>Garansi Tukar Unit 7 Hari</h2><p style="margin:0; font-size:0.9rem;">Unit konsol, controller, atau kaset yang mengalami cacat fungsi dapat ditukar baru atau diservis dalam 7 hari.</p></article>'
      + '<article class="kpi-card kpi-sky"><h2>Wajib Lampirkan Foto / Video</h2><p style="margin:0; font-size:0.9rem;">Unggah foto atau rekaman video kendala saat mengajukan retur agar verifikasi teknisi lebih cepat.</p></article>'
      + '<article class="kpi-card kpi-amber"><h2>Pilihan Penyelesaian Fleksibel</h2><p style="margin:0; font-size:0.9rem;">Bebas memilih Tukar Unit Baru, Servis Garansi Gratis, atau Refund Dana Penuh apabila stok pengganti kosong.</p></article>'
      + "</section>"
      + (state.buyerUser
          ? '<section><div class="section-bar" style="margin-top:0;"><div><h2>Status Klaim Retur &amp; Garansi Saya</h2></div></div>' + listHtml + "</section>"
          : '<section class="card" style="margin-top:20px;"><h2>Cara Mengajukan Retur &amp; Klaim Garansi</h2>'
            + '<ol style="margin:10px 0 0; padding-left:20px; line-height:1.7; color:var(--text-muted);">'
            + '<li><strong>Masuk ke Akun Pembeli:</strong> Klik menu <strong>Masuk / Daftar</strong> di pojok kanan atas untuk mengakses riwayat pesanan Anda.</li>'
            + '<li><strong>Pilih Pesanan:</strong> Buka menu <strong>Pesanan Saya</strong>, lalu pilih nota pembelian produk yang mengalami kendala.</li>'
            + '<li><strong>Unggah Bukti Foto / Video:</strong> Klik tombol <strong>Ajukan Retur</strong>, isi alasan kendala, pilih solusi (Tukar Unit Baru / Servis / Refund), dan lampirkan foto atau video bukti.</li>'
            + '<li><strong>Verifikasi Staf:</strong> Tim teknis LioLio.id akan memeriksa bukti yang Anda kirimkan dan memproses penggantian unit atau servis garansi.</li>'
            + "</ol></section>");

    root.querySelectorAll("[data-bnt-media]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openMediaViewer(btn.getAttribute("data-bnt-media"), btn.getAttribute("data-bnt-type"), btn.getAttribute("data-bnt-code"));
      });
    });
  }

  function renderMasuk(root) {
    var staffLogin = state.route === "staf-login";
    var forCheckout = !staffLogin && ["keranjang", "beli-langsung"].includes(loginDestination(false));
    root.innerHTML =
      '<section class="auth-box card card-elevated" aria-labelledby="auth-title">'
      + '<div class="auth-header"><h1 id="auth-title">' + (staffLogin ? "Masuk Staf" : "Masuk Akun") + '</h1>'
      + (forCheckout ? '<p>Masuk atau daftar untuk melanjutkan checkout.</p>' : "") + '</div>'
      + (staffLogin ? "" : '<div class="auth-tabs"><button type="button" class="tab-link" id="tab-bm" aria-pressed="true">Masuk</button><button type="button" class="tab-link" id="tab-bd" aria-pressed="false">Daftar</button></div>')
      + '<div id="buyer-auth-slot"></div>'
      + (staffLogin ? '<div class="auth-footer"><a href="#beranda" data-nav="beranda">Kembali ke Toko</a></div>' : "")
      + "</section>";

    var slot = root.querySelector("#buyer-auth-slot");
    var loginTab = root.querySelector("#tab-bm");
    var registerTab = root.querySelector("#tab-bd");
    function showForm(register, email) {
      if (!staffLogin) {
        loginTab.classList.toggle("active", !register);
        loginTab.setAttribute("aria-pressed", String(!register));
        registerTab.classList.toggle("active", register);
        registerTab.setAttribute("aria-pressed", String(register));
      }
      if (register) {
        slot.innerHTML = '<form class="form-stack" id="form-b-reg">'
          + '<div class="field-group"><label for="br-nama">Nama Lengkap</label><input type="text" id="br-nama" placeholder="Masukkan nama lengkap" name="name" autocomplete="name" maxlength="100" required></div>'
          + '<div class="field-group"><label for="br-email">Email</label><input type="email" id="br-email" placeholder="nama@contoh.com" name="email" autocomplete="email" maxlength="100" required></div>'
          + '<div class="field-group"><label for="br-hp">No. WhatsApp / HP</label><input type="tel" id="br-hp" placeholder="Contoh 081234567890" name="phone" autocomplete="tel" maxlength="20" required></div>'
          + '<div class="field-group"><label for="br-pass">Kata Sandi</label><input type="password" id="br-pass" placeholder="Buat kata sandi" name="password" autocomplete="new-password" required></div>'
          + '<div class="field-group"><label for="br-alamat">Alamat</label><textarea id="br-alamat" placeholder="Nama jalan, nomor rumah, kecamatan, kota, dan kode pos" name="address" autocomplete="street-address" maxlength="1000" required></textarea></div>'
          + '<p class="alert alert-error auth-error" role="alert" hidden></p><button type="submit" class="btn btn-primary btn-block">Daftar</button></form>';
      } else {
        var inputType = staffLogin ? "text" : "email";
        slot.innerHTML = '<form class="form-stack" id="form-b-login">'
          + '<div class="field-group"><label for="bl-email">' + (staffLogin ? "Username atau ID Staf" : "Email") + '</label>'
          + '<input type="' + inputType + '" id="bl-email" placeholder="' + (staffLogin ? "Masukkan username atau ID staf" : "nama@contoh.com") + '" name="username" autocomplete="username" autocapitalize="none" maxlength="100" required></div>'
          + '<div class="field-group"><label for="bl-pass">Kata Sandi</label><input type="password" id="bl-pass" placeholder="Masukkan kata sandi" name="password" autocomplete="current-password" required></div>'
          + '<p class="alert alert-error auth-error" role="alert" hidden></p><button type="submit" class="btn btn-primary btn-block">Masuk</button></form>';
      }

      var form = slot.querySelector("form");
      var error = form.querySelector(".auth-error");
      if (email) form.querySelector("#bl-email").value = email;
      form.noValidate = true;
      error.id = "auth-feedback";
      function showAuthError(message, field) {
        error.textContent = message;
        error.hidden = false;
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", error.id);
        field.focus({ preventScroll: true });
        error.scrollIntoView({ block: "nearest" });
      }
      form.addEventListener("input", function () {
        error.hidden = true;
        form.querySelectorAll('[aria-invalid="true"]').forEach(function (field) {
          field.removeAttribute("aria-invalid");
          field.removeAttribute("aria-describedby");
        });
      });
      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        var submit = form.querySelector('button[type="submit"]');
        if (submit.disabled) return;
        for (var field of form.querySelectorAll("input, textarea")) {
          if (field.required && !field.value.trim()) {
            return showAuthError(field.labels[0].textContent + " wajib diisi.", field);
          }
          if (field.type === "email" && !field.value.includes("@")) {
            return showAuthError("Email harus memuat tanda @, misalnya nama@contoh.com.", field);
          }
          if (!field.validity.valid) {
            return showAuthError(field.type === "email" ? "Format email tidak valid. Contoh: nama@contoh.com." : field.validationMessage, field);
          }
        }
        if (register && !await confirmAction("Daftarkan akun dengan email " + form.elements.email.value + "?", form)) return;
        var payload = Object.fromEntries(new FormData(form));
        if (!register) payload.username = payload.username.trim();
        var path = staffLogin ? "/api/auth/login" : register ? "/api/auth/customer/register" : "/api/auth/customer/login";
        var destination = loginDestination(staffLogin, staffLogin ? "staf-dashboard" : "pesanan");
        submit.disabled = true;
        if (loginTab) {
          loginTab.disabled = true;
          registerTab.disabled = true;
        }
        submit.textContent = register ? "Mendaftar..." : "Memeriksa...";
        error.hidden = true;
        clearAlert();
        try {
          function authenticate() {
            return apiFetch(path, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload)
            });
          }
          var session = await authenticate();
          if (staffLogin && session.confirmOvertime && form.isConnected) {
            if (!await confirmAction("Hari ini libur. Masuk dan catat kehadiran untuk lembur?", form)) return;
            payload.confirmOvertime = true;
            session = await authenticate();
          }
          if (!form.isConnected) return;
          if (register) {
            showForm(false, payload.email.trim());
            showAlert("Pendaftaran berhasil", "success");
            slot.querySelector("#bl-pass").focus({ preventScroll: true });
            return;
          }
          if (staffLogin) setStaffSession(session);
          else setBuyerSession(session, true);
          navigate(destination, false, { replace: true });
          showAlert("Berhasil masuk." + (session.attendanceMessage ? " " + session.attendanceMessage : ""), "success");
        } catch (err) {
          if (form.isConnected) {
            if (!register && err.status === 401) {
              error.textContent = staffLogin ? "Username/ID staf atau kata sandi salah." : "Email atau kata sandi salah.";
            } else if (!register && (!err.status || err.status >= 500)) {
              error.textContent = err.status === 503 ? err.message : "Login belum bisa diproses. Coba lagi.";
            } else {
              error.textContent = err.message;
            }
            if (!register && err.status === 401) {
              showAuthError(error.textContent, form.elements.password);
              form.elements.password.select();
            } else {
              error.hidden = false;
              error.scrollIntoView({ block: "nearest" });
            }
          }
        } finally {
          submit.disabled = false;
          if (loginTab) {
            loginTab.disabled = false;
            registerTab.disabled = false;
          }
          submit.textContent = register ? "Daftar" : "Masuk";
        }
      });
    }

    if (!staffLogin) {
      loginTab.addEventListener("click", function () { showForm(false); slot.querySelector("input").focus(); });
      registerTab.addEventListener("click", function () { showForm(true); slot.querySelector("input").focus(); });
    }
    showForm(false);
  }

  function renderProfil(root) {
    var u = state.buyerUser;
    root.innerHTML =
      '<div class="card card-elevated" style="max-width:720px; margin:0 auto;">'
      + '<div class="row-actions" style="justify-content:space-between; width:100%; margin-bottom:18px;">'
      + '<div class="account-heading"><h1>' + esc(u.name) + '</h1><p class="page-lead">' + esc(u.email) + " | " + esc(u.phone) + "</p></div>"
      + '<button type="button" class="btn btn-danger-soft btn-sm" id="btn-buyer-logout">Keluar Akun</button></div>'
      + '<h2>Informasi Pengiriman Tersimpan</h2>'
      + '<form class="form-stack" id="form-profil" style="margin-top:12px;">'
      + '<div class="form-grid-2"><div class="field-group"><label for="pf-nama">Nama Lengkap</label><input type="text" id="pf-nama" required value="' + esc(u.name) + '"></div>'
      + '<div class="field-group"><label for="pf-hp">No. WhatsApp / HP</label><input type="text" id="pf-hp" required value="' + esc(u.phone) + '"></div></div>'
      + '<div class="field-group"><label for="pf-email">Email</label><input type="email" id="pf-email" required value="' + esc(u.email || "") + '"></div>'
      + '<div class="field-group"><label for="pf-alamat">Alamat</label><textarea id="pf-alamat" required>' + esc(u.address || "") + "</textarea></div>"
      + '<div class="row-actions" style="justify-content:flex-end;"><button type="button" class="btn btn-outline" data-nav="pesanan">Lihat Pesanan Saya</button><button type="submit" class="btn btn-primary">Simpan Perubahan Profil</button></div>'
      + "</form></div>";

    root.querySelector("#btn-buyer-logout").addEventListener("click", async function () {
      if (!await confirmAction("Keluar dari akun pembeli?", this)) return;
      setBuyerSession(null);
      showAlert("Anda telah keluar dari akun pembeli.", "success");
      navigate("masuk", false, { replace: true });
    });
    root.querySelector("#form-profil").addEventListener("submit", async function (e) {
      e.preventDefault();
      var token = currentToken(state.buyerSession);
      var submit = e.currentTarget.querySelector('[type="submit"]');
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        var updated = await apiFetch("/api/store/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: root.querySelector("#pf-nama").value,
            phone: root.querySelector("#pf-hp").value,
            email: root.querySelector("#pf-email").value,
            address: root.querySelector("#pf-alamat").value
          })
        });
        if (token !== currentToken(state.buyerSession)) return;
        setBuyerSession({ token: token, customer: updated });
        state.checkoutDraft = null;
        updateNavAndRoute();
        showAlert("Profil pengiriman berhasil diperbarui.", "success");
      } catch (err) { if (root.isConnected) showAlert(err.message, "error"); }
      finally { submit.disabled = false; }
    });
  }

  async function renderKasir(root) {
    var pf = state.posFilter;
    var q = new URLSearchParams({ keyword: pf.keyword, category: pf.category });
    var [products, customers] = await Promise.all([
      apiFetch("/api/pos/products?" + q.toString()),
      apiFetch("/api/pos/customers")
    ]);
    var prodMap = {};
    products.forEach(function (p) { prodMap[p.id] = p; });

    var totalPos = state.posCart.reduce(function (s, i) { return s + i.sellingPrice * i.quantity; }, 0);
    var posCards = products.map(function (p) {
      var habis = p.stock <= 0;
      var menipis = p.stock > 0 && p.stock < 5;
      return '<article class="pos-item-card">'
        + '<div class="pos-item-top"><span class="mono">' + esc(p.id) + '</span><span class="chip chip-indigo">' + esc(p.platform) + "</span></div>"
        + '<div class="pos-item-name">' + esc(p.name) + "</div>"
        + '<div class="pos-item-bottom"><div><div style="font-weight:800; color:var(--logo-indigo);">' + rp(p.sellingPrice) + '</div><div style="font-size:0.78rem; font-weight:700; color:' + ((habis || menipis) ? "var(--rose-soft-ink)" : "var(--mint-soft-ink)") + ';">Stok ' + p.stock + "</div></div>"
        + '<button type="button" class="btn btn-primary btn-sm" data-pos-add="' + esc(p.id) + '" ' + (habis ? "disabled" : "") + ">" + (habis ? "Habis" : "+ Nota") + "</button></div></article>";
    }).join("");

    var cartHtml = state.posCart.length === 0
      ? '<div class="empty-state" style="padding:20px; margin-bottom:16px;"><h3>Belum ada item di nota aktif</h3><p style="margin:0;">Klik tombol <strong>+ Nota</strong> pada kartu produk di sebelah kiri.</p></div>'
      : '<div style="margin-bottom:16px;">' + state.posCart.map(function (it) {
        return '<div class="cart-row"><div style="flex:1; min-width:140px;"><div style="font-weight:700; font-size:0.92rem;">' + esc(it.name) + '</div><div style="font-size:0.8rem; color:var(--text-muted);">' + rp(it.sellingPrice) + " / unit</div></div>"
          + '<div class="qty-control"><button type="button" class="qty-btn" data-pos-delta="-1" data-pos-id="' + esc(it.productId) + '">-</button><span style="min-width:24px; text-align:center; font-weight:800;">' + it.quantity + '</span><button type="button" class="qty-btn" data-pos-delta="1" data-pos-id="' + esc(it.productId) + '">+</button></div>'
          + '<div style="text-align:right; min-width:110px;"><div style="font-weight:800; color:var(--logo-indigo); font-size:0.92rem;">' + rp(it.sellingPrice * it.quantity) + '</div><button type="button" class="btn btn-danger-soft btn-sm" style="margin-top:4px;" data-pos-del="' + esc(it.productId) + '">Hapus</button></div></div>';
      }).join("") + "</div>";

    var custOpts = customers.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.id) + " - " + esc(c.name) + "</option>";
    }).join("");

    root.innerHTML =
      '<div class="page-head"><div><h1>Kasir Point of Sale (POS)</h1></div></div>'
      + '<div class="split-layout"><section>'
      + '<form class="filter-bar" id="form-pos-cari"><div class="field-group field-group-grow"><label for="pos-q">Cari Produk</label><input type="search" id="pos-q" value="' + esc(pf.keyword) + '" placeholder="Cari kode (PRD-001) atau nama konsol / game..."></div><div class="row-actions"><button type="submit" class="btn btn-primary">Cari</button><button type="button" class="btn btn-outline" id="btn-pos-reset">Reset</button></div></form>'
      + '<div class="tab-bar">'
      + '<button type="button" class="tab-link ' + (pf.category === "SEMUA" ? "active" : "") + '" data-pos-cat="SEMUA">Semua Kategori</button>'
      + '<button type="button" class="tab-link ' + (pf.category === "Konsol" ? "active" : "") + '" data-pos-cat="Konsol">Konsol</button>'
      + '<button type="button" class="tab-link ' + (pf.category === "Game" ? "active" : "") + '" data-pos-cat="Game">Game</button>'
      + '<button type="button" class="tab-link ' + (pf.category === "Aksesori" ? "active" : "") + '" data-pos-cat="Aksesori">Aksesori</button>'
      + "</div>"
      + (products.length === 0 ? '<div class="empty-state"><h3>Produk tidak ditemukan</h3><p>Ubah kata kunci pencarian Anda.</p></div>' : '<div class="pos-grid">' + posCards + "</div>")
      + '</section><section class="card card-elevated">'
      + '<div class="row-actions" style="justify-content:space-between; width:100%; margin-bottom:10px;"><span class="chip chip-indigo">NOTA KASIR AKTIF</span>' + (state.posCart.length ? '<button type="button" class="btn btn-outline btn-sm" id="btn-pos-clear">Kosongkan</button>' : "") + "</div>"
      + cartHtml
      + '<form class="form-stack" id="form-pos-checkout">'
      + '<div class="form-grid-2"><div class="field-group"><label for="pos-tgl">Tanggal Jual</label><input type="date" id="pos-tgl" value="' + todayIso() + '" required></div>'
      + '<div class="field-group"><label for="pos-plg">Pelanggan</label><select id="pos-plg">' + custOpts + "</select></div></div>"
      + '<fieldset style="border:none; padding:0; margin:0;"><legend style="font-size:0.85rem; font-weight:700; margin-bottom:8px;">Metode Pembayaran</legend><div class="radio-pills" style="grid-template-columns:repeat(3, minmax(0, 1fr));">'
      + '<div class="radio-pill"><input type="radio" id="pq" name="posMetode" value="QRIS" checked><label for="pq">QRIS</label></div>'
      + '<div class="radio-pill"><input type="radio" id="pt" name="posMetode" value="Tunai"><label for="pt">Tunai</label></div>'
      + '<div class="radio-pill"><input type="radio" id="pd" name="posMetode" value="Debit"><label for="pd">Debit</label></div>'
      + "</div></fieldset>"
      + '<div class="row-actions" style="justify-content:space-between; padding-top:10px; border-top:1px solid var(--border);"><span style="color:var(--text-muted); font-weight:700;">Total Bayar</span><span class="product-price" style="font-size:1.6rem;">' + rp(totalPos) + "</span></div>"
      + '<button type="submit" class="btn btn-primary btn-block" ' + (state.posCart.length === 0 ? "disabled" : "") + ">Proses &amp; Cetak Nota</button>"
      + "</form></section></div>";

    root.querySelector("#form-pos-cari").addEventListener("submit", function (e) {
      e.preventDefault();
      state.posFilter.keyword = root.querySelector("#pos-q").value;
      renderRoute();
    });
    root.querySelector("#btn-pos-reset").addEventListener("click", function () {
      state.posFilter = { keyword: "", category: "SEMUA" };
      renderRoute();
    });
    root.querySelectorAll("[data-pos-cat]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.posFilter.category = btn.getAttribute("data-pos-cat");
        renderRoute();
      });
    });
    root.querySelectorAll("[data-pos-add]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        if (!await confirmAction("Tambahkan produk ke nota?", this)) return;
        var p = prodMap[btn.getAttribute("data-pos-add")];
        if (!p || p.stock <= 0) return;
        var item = state.posCart.find(function (x) { return x.productId === p.id; });
        if (!item) state.posCart.push({ productId: p.id, name: p.name, sellingPrice: p.sellingPrice, quantity: 1, maxStock: p.stock });
        else if (item.quantity + 1 <= p.stock) item.quantity += 1;
        else return showAlert("Jumlah sudah mencapai batas stok (" + p.stock + " unit).", "error");
        saveJson("liolio-pos-cart", state.posCart);
        renderRoute();
      });
    });
    root.querySelectorAll("[data-pos-delta]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        var id = btn.getAttribute("data-pos-id");
        var delta = Number(btn.getAttribute("data-pos-delta"));
        var idx = state.posCart.findIndex(function (x) { return x.productId === id; });
        if (idx < 0) return;
        var next = state.posCart[idx].quantity + delta;
        if (next <= 0 && !await confirmAction("Hapus produk dari nota?", this)) return;
        if (next <= 0) state.posCart.splice(idx, 1);
        else if (next > state.posCart[idx].maxStock) return showAlert("Stok tersedia hanya " + state.posCart[idx].maxStock + " unit.", "error");
        else state.posCart[idx].quantity = next;
        saveJson("liolio-pos-cart", state.posCart);
        renderRoute();
      });
    });
    root.querySelectorAll("[data-pos-del]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        if (!await confirmAction("Hapus produk dari nota?", this)) return;
        var id = btn.getAttribute("data-pos-del");
        state.posCart = state.posCart.filter(function (x) { return x.productId !== id; });
        saveJson("liolio-pos-cart", state.posCart);
        renderRoute();
      });
    });
    var clearBtn = root.querySelector("#btn-pos-clear");
    if (clearBtn) {
      clearBtn.addEventListener("click", async function () {
        if (!await confirmAction("Kosongkan seluruh nota kasir?", this)) return;
        state.posCart = [];
        saveJson("liolio-pos-cart", []);
        renderRoute();
      });
    }
    root.querySelector("#form-pos-checkout").addEventListener("submit", async function (e) {
      e.preventDefault();
      var submit = e.currentTarget.querySelector('[type="submit"]');
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        var payload = {
          saleDate: root.querySelector("#pos-tgl").value,
          customerId: root.querySelector("#pos-plg").value,
          paymentMethod: root.querySelector("input[name='posMetode']:checked").value,
          channel: "POS",
          items: state.posCart.map(function (i) { return { productId: i.productId, quantity: i.quantity }; })
        };
        var order = await apiFetch("/api/pos/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        state.posCart = [];
        saveJson("liolio-pos-cart", []);
        showAlert("Transaksi POS " + order.receiptNumber + " berhasil disimpan dan stok dikurangi.", "success");
        await renderKasir(root);
        showReceiptDialog(order, prodMap);
      } catch (err) { showAlert(err.message, "error"); } finally { submit.disabled = false; }
    });
  }

  function jakartaDate() {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" }).format(new Date());
  }

  function renderAttendanceToday(day, name) {
    var action = day.timeOut || day.absence ? "" : '<button type="button" class="btn btn-primary" data-attendance-action="'
      + (day.timeIn ? 'check-out">Absen Pulang' : 'check-in">Absen Masuk') + '</button>';
    return '<section class="card staff-attendance"><div class="page-head"><div><h2>Jadwal dan absensi</h2>'
      + (name ? '<p class="page-lead">' + esc(name) + '</p>' : '')
      + '<p class="page-lead">' + esc(day.date) + ' &middot; ' + (day.shiftStart ? esc(day.shiftStart.slice(0, 5)) + ' sampai ' + esc(day.shiftEnd.slice(0, 5)) + ' WIB' : 'Hari libur') + '</p></div>'
      + '<span class="chip chip-indigo">' + esc(day.status) + '</span></div>'
      + '<div class="row-actions"><span>Masuk ' + esc(day.timeIn ? day.timeIn.slice(11, 16) : "-")
      + ' &middot; Pulang ' + esc(day.timeOut ? day.timeOut.slice(11, 16) : "-") + '</span>' + action
      + '<button type="button" class="btn btn-outline" data-nav="kasir">Buka Kasir</button></div></section>';
  }

  function bindAttendanceButtons(root) {
    var button = root.querySelector("[data-attendance-action]");
    if (!button) return;
    button.addEventListener("click", async function () {
      if (!await confirmAction(button.textContent.trim() + " sekarang?", this)) return;
      button.disabled = true;
      try {
        await apiFetch("/api/staff/attendance/" + button.getAttribute("data-attendance-action"), { method: "POST" });
        showAlert("Absensi tersimpan.", "success");
        renderRoute();
      } catch (error) {
        showAlert(error.message, "error");
      } finally { button.disabled = false; }
    });
  }

  function renderAttendanceTable(days) {
    if (!days.length) return '<div class="empty-state">Belum ada absensi pada periode ini.</div>';
    return '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>Tanggal</th><th>Shift</th><th>Masuk WIB</th><th>Pulang WIB</th><th>Durasi</th><th>Status</th><th>Uang Hadir</th><th>Lembur</th></tr></thead><tbody>'
      + days.map(function (day) {
        var minutes = day.workedMinutes;
        var duration = minutes == null ? "-" : Math.floor(minutes / 60) + " j " + (minutes % 60) + " m";
        return '<tr><td class="table-date">' + esc(day.date) + '</td><td>' + esc(day.shiftStart ? day.shiftStart.slice(0, 5) + " - " + day.shiftEnd.slice(0, 5) : "Libur")
          + '</td><td>' + esc(day.timeIn ? day.timeIn.replace("T", " ").slice(0, 16) : "-")
          + '</td><td>' + esc(day.timeOut ? day.timeOut.replace("T", " ").slice(0, 16) : "-")
          + '</td><td>' + duration + '</td><td>' + esc(day.status) + '</td><td>' + rp(day.attendanceAmount)
          + '</td><td>' + rp(day.overtimeAmount)
          + (day.overtimeMinutes ? "<br>" + day.overtimeMinutes + " menit" : "")
          + (day.overtimeStatus ? "<br>" + esc(day.overtimeStatus) : "") + '</td></tr>';
      }).join("") + '</tbody></table></div></div>';
  }

  async function renderMyAttendance(root) {
    var month = state.myAttendanceMonth || jakartaDate().slice(0, 7);
    var results = await Promise.all([
      apiFetch("/api/staff/attendance/today"),
      apiFetch("/api/staff/attendance/mine?month=" + encodeURIComponent(month))
    ]);
    root.innerHTML = '<div class="page-head"><h1>Absensi Saya</h1></div>' + renderAttendanceToday(results[0])
      + '<div class="section-bar"><h2>Riwayat Absensi</h2><div class="field-group"><label for="my-att-month">Periode</label><input id="my-att-month" type="month" value="'
      + esc(month) + '"></div></div>' + renderAttendanceTable(results[1]);
    bindAttendanceButtons(root);
    root.querySelector("#my-att-month").addEventListener("change", function (event) {
      if (event.currentTarget.value) {
        state.myAttendanceMonth = event.currentTarget.value;
        renderRoute();
      }
    });
  }

  async function renderMyPayroll(root) {
    var records = await apiFetch("/api/staff/payrolls/mine");
    root.innerHTML = '<div class="page-head"><h1>Slip Gaji Saya</h1></div>'
      + (records.length ? '<div class="form-stack">' + records.map(function (r) {
        var breakdown = r.attendanceMonth
          ? '<div>Tunjangan tetap <strong>' + rp(r.fixedAllowance) + '</strong></div><div>Uang hadir <strong>' + rp(r.attendanceAllowance)
            + '</strong></div><div>Uang lembur <strong>' + rp(r.overtimeAllowance) + '</strong></div>'
          : '<div>Tunjangan <strong>' + rp(r.allowance) + '</strong></div>';
        return '<section class="card"><div class="page-head"><h2>' + esc(r.salaryPeriod) + '</h2><span class="chip chip-indigo">' + esc(r.paymentStatus)
          + '</span></div><div class="form-stack"><div>Gaji pokok <strong>' + rp(r.baseSalary) + '</strong></div>'
          + breakdown + '<div>Potongan <strong>' + rp(r.deduction) + '</strong></div>'
          + '<div class="checkout-total"><span>Total</span><strong>' + rp(r.totalSalary) + '</strong></div>'
          + (r.paymentStatus === "Lunas" ? '<div>Dibayar ' + esc(r.paymentDate) + ' &middot; ' + esc(r.paymentMethod) + '</div>' : '')
          + '</div></section>';
      }).join("") + '</div>' : '<div class="empty-state">Belum ada slip gaji.</div>');
  }

  function describeChange(raw) {
    var day = JSON.parse(raw);
    var schedule = day.shiftStart ? day.shiftStart.slice(0, 5) + " - " + day.shiftEnd.slice(0, 5) : "Libur";
    return esc([schedule, day.status, day.timeIn || "-", day.timeOut || "-", day.overtimeStatus || "-", rp(day.overtimeAmount)].join(" | "));
  }

  async function renderAttendanceAdmin(root) {
    var employees = await apiFetch("/api/staff/employees");
    if (!employees.length) {
      root.innerHTML = '<h1>Rekap Absensi</h1><div class="empty-state">Belum ada karyawan.</div>';
      return;
    }
    var selected = state.attendanceAdmin || { employeeId: employees[0].id, date: jakartaDate() };
    if (!employees.some(function (employee) { return employee.id === selected.employeeId; })) selected.employeeId = employees[0].id;
    var date = selected.date, month = date.slice(0, 7);
    var employeeQuery = "employeeId=" + encodeURIComponent(selected.employeeId);
    var dateQuery = employeeQuery + "&date=" + encodeURIComponent(date);
    var [changes, days, day, totals] = await Promise.all([
      apiFetch("/api/staff/attendance/changes?" + dateQuery),
      apiFetch("/api/staff/attendance?" + employeeQuery + "&month=" + encodeURIComponent(month)),
      apiFetch("/api/staff/attendance/day?" + dateQuery),
      apiFetch("/api/staff/attendance/summary?" + employeeQuery + "&month=" + encodeURIComponent(month))
    ]);
    root.innerHTML = '<div class="page-head"><h1>Rekap Absensi</h1></div>'
      + '<form id="attendance-filter" class="filter-bar"><div class="field-group field-group-grow"><label for="att-employee">Karyawan</label><select id="att-employee" required>'
      + employees.map(function (employee) { return '<option value="' + esc(employee.id) + '">' + esc(employee.name) + '</option>'; }).join("")
      + '</select></div><div class="field-group"><label for="att-date">Tanggal</label><input id="att-date" type="date" value="' + esc(date)
      + '" required></div><button class="btn btn-primary" type="submit">Tampilkan</button></form>'
      + '<section class="card staff-attendance"><h2>Jadwal, Koreksi &amp; Lembur</h2><p class="page-lead">' + esc(date)
      + ' &middot; WIB. Kosongkan jam shift untuk menetapkan hari libur.</p>'
      + '<form class="form-stack" id="attendance-edit"><div class="form-grid-2">'
      + '<div class="field-group"><label for="att-shift">Mulai shift</label><input type="time" id="att-shift" value="' + esc(day.shiftStart ? day.shiftStart.slice(0, 5) : "") + '"></div>'
      + '<div class="field-group"><label for="att-end">Selesai shift</label><input type="time" id="att-end" value="' + esc(day.shiftEnd ? day.shiftEnd.slice(0, 5) : "") + '"></div>'
      + '<div class="field-group"><label for="att-absence">Kehadiran</label><select id="att-absence"><option value="">Ikuti jam absensi</option><option>Izin</option><option>Sakit</option><option>Cuti</option><option>Alpa</option></select></div>'
      + '<div class="field-group"><label for="att-reason">Alasan perubahan</label><input type="text" id="att-reason" maxlength="500" required placeholder="Misalnya koreksi jam pulang"></div>'
      + '<div class="field-group"><label for="att-in">Absen masuk</label><input type="datetime-local" step="1" id="att-in" value="' + esc(day.timeIn || "") + '"></div>'
      + '<div class="field-group"><label for="att-out">Absen pulang</label><input type="datetime-local" step="1" id="att-out" value="' + esc(day.timeOut || "") + '"></div>'
      + '<div class="field-group"><label for="att-overtime">Persetujuan lembur</label><select id="att-overtime"><option>Menunggu</option><option>Disetujui</option><option>Ditolak</option></select></div>'
      + '<div class="field-group"><label for="att-amount">Nominal lembur per hari (Rp)</label><input type="number" min="1" max="2147483647" id="att-amount" value="' + (day.overtimeAmount || 50000) + '"></div>'
      + '</div><p class="page-lead">Lembur minimal 60 menit setelah shift atau pada hari libur. Nominal awal Rp50.000 per hari.</p>'
      + '<div class="row-actions"><button class="btn btn-primary" type="submit">Simpan Absensi</button></div></form>'
      + '<details class="attendance-history"><summary>Riwayat perubahan (' + changes.length + ')</summary>'
      + changes.map(function (change) {
          return "<p><strong>" + esc(change.changedAt.replace("T", " ")) + " WIB - " + esc(change.adminId) + "</strong><br>"
            + esc(change.reason) + "<br>Sebelum: " + describeChange(change.beforeData)
            + "<br>Sesudah: " + describeChange(change.afterData) + "</p>";
        }).join("") + "</details></section>"
      + '<div class="section-bar"><h2>Rekap ' + esc(month) + '</h2></div><p class="page-lead">' + totals.attendanceDays + ' hari mendapat uang hadir &middot; '
      + totals.overtimeDays + ' lembur disetujui &middot; ' + totals.pendingDays + ' perlu ditinjau &middot; Tambahan '
      + rp(totals.attendanceAmount + totals.overtimeAmount) + '</p>' + renderAttendanceTable(days);
    root.querySelector("#att-employee").value = selected.employeeId;
    root.querySelector("#att-overtime").value = day.overtimeStatus || "Menunggu";
    var overtime = root.querySelector("#att-overtime");
    var shift = root.querySelector("#att-shift");
    var end = root.querySelector("#att-end");
    var absence = root.querySelector("#att-absence");
    var timeIn = root.querySelector("#att-in");
    var timeOut = root.querySelector("#att-out");
    var amount = root.querySelector("#att-amount");
    absence.value = day.absence || "";
    function syncAttendance() {
      end.disabled = absence.disabled = !shift.value;
      end.required = Boolean(shift.value);
      timeIn.disabled = timeOut.disabled = !!(shift.value && absence.value);
      overtime.disabled = timeIn.disabled || !timeIn.value || !timeOut.value;
      amount.disabled = overtime.disabled || overtime.value !== "Disetujui";
      amount.required = !amount.disabled;
    }
    [shift, end, absence, timeIn, timeOut, overtime].forEach(function (input) {
      input.addEventListener("input", syncAttendance);
    });
    syncAttendance();
    root.querySelector("#attendance-filter").addEventListener("submit", function (event) {
      event.preventDefault();
      state.attendanceAdmin = { employeeId: root.querySelector("#att-employee").value, date: root.querySelector("#att-date").value };
      renderRoute();
    });
    root.querySelector("#attendance-edit").addEventListener("submit", async function (event) {
      event.preventDefault();
      var submit = event.currentTarget.querySelector("button[type=submit]");
      submit.disabled = true;
      try {
        await apiFetch("/api/staff/attendance/day?" + dateQuery, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shiftStart: shift.value || null, shiftEnd: end.disabled ? null : end.value,
            timeIn: timeIn.disabled ? null : timeIn.value || null, timeOut: timeOut.disabled ? null : timeOut.value || null,
            absence: absence.disabled ? null : absence.value || null,
            overtimeStatus: overtime.disabled ? null : overtime.value,
            overtimeAmount: amount.disabled ? null : Number(amount.value),
            reason: root.querySelector("#att-reason").value.trim()
          })
        });
        showAlert("Absensi diperbarui.", "success");
        renderRoute();
      } catch (error) { showAlert(error.message, "error"); }
      finally { submit.disabled = false; }
    });
  }

  async function renderStafDashboard(root) {
    var [data, attendance] = await Promise.all([
      apiFetch("/api/staff/dashboard"),
      apiFetch("/api/staff/attendance/today")
    ]);
    var s = data.stats;
    var recentRows = (data.recentSales || []).filter(function (o) {
      return !o.paymentStatus || o.paymentStatus === "PAID";
    }).map(function (o) {
      return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(o.receiptNumber) + "</td><td class='table-date'>" + esc(o.saleDate) + '</td><td class="mono">' + esc(o.customerId) + "</td><td>" + esc(o.paymentMethod) + '</td><td style="font-weight:700;">' + rp(o.totalPaid) + "</td></tr>";
    }).join("");
    var lowRows = (data.lowStockProducts || []).map(function (p) {
      return '<div class="cart-row"><div><div style="font-size:0.78rem; font-weight:700; color:var(--rose-soft-ink);">' + esc(p.platform) + " | Sisa " + p.stock + ' unit (<span class="mono">' + esc(p.id) + '</span>)</div><div style="font-weight:700;">' + esc(p.name) + '</div></div><button type="button" class="btn btn-rose btn-sm" data-dash-restock="' + esc(p.id) + '">+ Restock</button></div>';
    }).join("") || '<p style="margin:0; color:var(--text-muted);">Seluruh stok berada pada batas aman.</p>';
    var retRows = (data.openReturns || []).map(function (r) {
      var mediaBtn = r.mediaPath ? '<button type="button" class="btn btn-outline btn-sm" data-d-media="' + esc(r.mediaPath) + '" data-d-type="' + esc(r.mediaType) + '" data-d-code="' + esc(r.id) + '">Lihat Bukti</button>' : "";
      return '<div style="padding-bottom:12px; margin-bottom:12px; border-bottom:1px solid var(--border);"><div class="mono" style="font-size:0.78rem; font-weight:700; color:var(--amber-soft-ink);">' + esc(r.id) + " | Nota " + esc(r.receiptNumber) + '</div><div style="font-weight:700; margin:4px 0;">' + esc(r.productId) + " (" + r.quantity + ' unit)</div><div style="font-size:0.86rem; color:var(--text-muted); margin-bottom:10px;">' + esc(r.reason) + '</div><div class="row-actions"><button type="button" class="btn btn-primary btn-sm" data-go-ret="' + esc(r.id) + '">Kelola Retur</button>' + mediaBtn + "</div></div>";
    }).join("") || '<p style="margin:0; color:var(--text-muted);">Tidak ada antrean retur aktif.</p>';

    root.innerHTML =
      '<div class="page-head"><h1>Dashboard Operasional LioLio</h1><button type="button" class="btn btn-rose" id="btn-dash-beli">+ Input Stok Masuk</button></div>'
      + renderAttendanceToday(attendance, state.staffSession.name)
      + '<section class="kpi-grid">'
      + '<article class="kpi-card kpi-indigo"><div class="kpi-label">Omzet Penjualan</div><div class="kpi-value">' + rp(s.revenue) + '</div><div class="kpi-note">Total dari ' + s.receiptCount + " nota transaksi</div></article>"
      + (s.grossProfit == null ? "" : '<article class="kpi-card kpi-mint"><div class="kpi-label">Laba Kotor</div><div class="kpi-value">' + rp(s.grossProfit) + '</div><div class="kpi-note">Bersih setelah gaji &amp; ops: ' + rp(s.netOperationalProfit) + "</div></article>")
      + '<article class="kpi-card kpi-amber"><div class="kpi-label">Stok Menipis (&lt; 5)</div><div class="kpi-value">' + s.lowStockCount + ' Produk</div></article>'
      + '<article class="kpi-card kpi-sky"><div class="kpi-label">Retur Diproses</div><div class="kpi-value">' + s.openReturnsCount + ' Klaim</div></article>'
      + "</section>"
      + '<div class="split-layout"><section><div class="section-bar" style="margin-top:0;"><h2>Transaksi Penjualan Terbaru</h2></div><div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>No. Nota</th><th>Tanggal</th><th>ID Pelanggan</th><th>Bayar</th><th>Total</th></tr></thead><tbody>' + recentRows + "</tbody></table></div></div></section>"
      + '<div class="form-stack"><section class="card"><h2>Peringatan Stok Menipis (&lt; 5)</h2>' + lowRows + '</section><section class="card"><h2>Antrean Retur &amp; Garansi</h2>' + retRows + "</section></div></div>";

    bindAttendanceButtons(root);
    root.querySelector("#btn-dash-beli").addEventListener("click", function () { state.trxTab = "pembelian"; navigate("staf-transaksi"); });
    root.querySelectorAll("[data-dash-restock]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.restockProduct = b.getAttribute("data-dash-restock");
        state.trxTab = "pembelian";
        navigate("staf-transaksi");
      });
    });
    root.querySelectorAll("[data-go-ret]").forEach(function (b) {
      b.addEventListener("click", function () { state.trxTab = "retur"; navigate("staf-transaksi", true, { claimId: b.dataset.goRet }); });
    });
    root.querySelectorAll("[data-d-media]").forEach(function (b) {
      b.addEventListener("click", function () { openMediaViewer(b.getAttribute("data-d-media"), b.getAttribute("data-d-type"), b.getAttribute("data-d-code")); });
    });
  }

  async function renderStafTransaksi(root) {
    var [sales, purchases, returns, products, suppliers] = await Promise.all([
      apiFetch("/api/staff/sales"),
      apiFetch("/api/staff/purchases"),
      apiFetch("/api/staff/returns"),
      apiFetch("/api/staff/products"),
      apiFetch("/api/staff/suppliers")
    ]);
    var supMap = {};
    suppliers.forEach(function (s) { supMap[s.id] = s; });
    var prodMap = {};
    products.forEach(function (p) { prodMap[p.id] = p; });

    var bodyHtml = "";
    if (state.trxTab === "penjualan") {
      bodyHtml = '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>No. Nota</th><th>Tanggal</th><th>ID Pelanggan</th><th>Kanal</th><th>Kasir</th><th>Metode Bayar</th><th>Total Bayar</th><th>Pengiriman &amp; Resi</th><th>Aksi</th></tr></thead><tbody>'
        + sales.map(function (o) {
          var shippable = o.channel === "ONLINE" && (!o.paymentStatus || o.paymentStatus === "PAID");
          var st = shippable ? (o.shippingStatus || "Menunggu Dikirim") : o.channel === "ONLINE" ? paymentLabel(o.paymentStatus) : "";
          var sc = st === "Selesai" ? "chip-mint" : (st === "Dikirim" ? "chip-indigo" : "chip-amber");
          var resiTxt = o.trackingNumber ? '<div class="mono" style="font-size:0.8rem; margin-top:4px;">Resi: ' + esc(o.trackingNumber) + "</div>" : "";
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(o.receiptNumber) + "</td><td class='table-date'>" + esc(o.saleDate) + '</td><td class="mono">' + esc(o.customerId) + "</td><td>" + esc(o.channel) + "</td><td>" + esc(o.cashierId || "-") + "</td><td>" + esc(o.paymentMethod) + '</td><td style="font-weight:700;">' + rp(o.totalPaid) + '</td><td>' + (st ? '<span class="chip ' + sc + '">' + esc(st) + '</span>' + resiTxt : '&ndash;') + '</td><td><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-trx-nota="' + esc(o.receiptNumber) + '">Lihat Struk</button>' + (shippable ? '<button type="button" class="btn btn-primary btn-sm" data-ship-nota="' + esc(o.receiptNumber) + '">Pengiriman</button>' : "") + '</div></td></tr>';
        }).join("") + "</tbody></table></div></div>";
    } else if (state.trxTab === "pembelian") {
      var prodOpts = products.map(function (p) { return '<option value="' + esc(p.id) + '" data-hp="' + p.purchasePrice + '">' + esc(p.name) + " (Stok: " + p.stock + ")</option>"; }).join("");
      var supOpts = suppliers.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + "</option>"; }).join("");
      var draftRows = state.purchaseDraft.map(function (d, idx) {
        return '<tr><td class="mono">' + esc(d.productId) + " - " + esc(d.name) + "</td><td>" + d.quantityIn + "</td><td>" + rp(d.unitPurchasePrice) + '</td><td style="font-weight:700;">' + rp(d.quantityIn * d.unitPurchasePrice) + '</td><td><button type="button" class="btn btn-danger-soft btn-sm" data-del-draft="' + idx + '">Hapus</button></td></tr>';
      }).join("");
      var draftTotal = state.purchaseDraft.reduce(function (s, d) { return s + d.quantityIn * d.unitPurchasePrice; }, 0);

      bodyHtml = '<section class="card" style="margin-bottom:24px;"><span class="chip chip-rose" style="margin-bottom:8px;">FAKTUR BARANG MASUK</span><h2>Input Pembelian Stok dari Supplier</h2>'
        + '<form class="filter-bar" style="background:var(--surface-subtle); margin-top:12px;" id="form-add-draft"><div class="field-group field-group-grow"><label for="bd-prod">Pilih Produk</label><select id="bd-prod">' + prodOpts + '</select></div><div class="field-group" style="max-width:130px;"><label for="bd-qty">Qty Masuk</label><input type="number" id="bd-qty" min="1" value="5" required></div><div class="field-group" style="max-width:200px;"><label for="bd-hp">Harga Beli Satuan (Rp)</label><input type="number" id="bd-hp" min="500" required></div><button type="submit" class="btn btn-primary">+ Tambah ke Faktur</button></form>'
        + (state.purchaseDraft.length ? '<div class="table-wrap" style="margin-bottom:16px;"><div class="table-scroll"><table class="data-table"><thead><tr><th>Produk</th><th>Qty Masuk</th><th>Harga Beli Satuan</th><th>Subtotal</th><th>Aksi</th></tr></thead><tbody>' + draftRows + "</tbody></table></div></div>" : "")
        + '<form class="form-stack" id="form-save-beli"><div class="form-grid-2"><div class="field-group"><label for="pb-tgl">Tanggal Beli</label><input type="date" id="pb-tgl" value="' + todayIso() + '" required></div><div class="field-group"><label for="pb-sup">Supplier</label><select id="pb-sup">' + supOpts + '</select></div></div><div class="row-actions" style="justify-content:space-between; width:100%;"><strong>Total Pembelian: ' + rp(draftTotal) + '</strong><button type="submit" class="btn btn-rose" ' + (state.purchaseDraft.length === 0 ? "disabled" : "") + '>Simpan Pembelian &amp; Tambah Stok</button></div></form></section>'
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>No. Faktur</th><th>Tanggal Beli</th><th>Supplier</th><th>Rincian Item</th><th>Total Pembelian</th></tr></thead><tbody>'
        + purchases.map(function (po) {
          var supName = supMap[po.supplierId] ? supMap[po.supplierId].name : po.supplierId;
          var dets = (po.items || []).map(function (i) {
            var pName = prodMap[i.productId] ? prodMap[i.productId].name : i.productId;
            return '<div style="font-size:0.82rem;">' + esc(pName) + " (+" + i.quantityIn + " x " + rp(i.unitPurchasePrice) + ")</div>";
          }).join("");
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(po.invoiceNumber) + "</td><td class='table-date'>" + esc(po.purchaseDate) + "</td><td>" + esc(supName) + "</td><td>" + dets + '</td><td style="font-weight:700;">' + rp(po.totalAmount) + "</td></tr>";
        }).join("") + "</tbody></table></div></div>";
    } else {
      var paidSales = sales.filter(function (o) { return o.paymentStatus === "PAID"; });
      var notaOpts = paidSales.map(function (o) { return '<option value="' + esc(o.receiptNumber) + '">' + esc(o.receiptNumber) + " (" + esc(o.customerId) + ")</option>"; }).join("");

      bodyHtml = '<section class="card" style="margin-bottom:24px;"><span class="chip chip-indigo" style="margin-bottom:8px;">LAYANAN GARANSI</span><h2>Input Pengajuan Retur Baru</h2>'
        + '<form class="form-stack" id="form-staf-retur" style="margin-top:12px;">'
        + '<div class="form-grid-3"><div class="field-group"><label for="sr-tgl">Tanggal Retur</label><input type="date" id="sr-tgl" value="' + todayIso() + '" required></div><div class="field-group"><label for="sr-nota">No. Nota</label><select id="sr-nota">' + notaOpts + '</select></div><div class="field-group"><label for="sr-prod">Produk</label><select id="sr-prod" required></select></div></div>'
        + '<div class="form-grid-3"><div class="field-group"><label for="sr-qty">Qty Retur</label><input type="number" id="sr-qty" min="1" value="1" required></div><div class="field-group"><label for="sr-alasan">Alasan Kendala</label><input type="text" id="sr-alasan" required placeholder="Jelaskan kendala unit"></div><div class="field-group"><label for="sr-media">Bukti Foto / Video</label><input type="file" id="sr-media" accept="image/*,video/*"></div></div>'
        + '<div class="form-grid-2"><div class="field-group"><label for="sr-solusi">Penyelesaian</label><select id="sr-solusi"><option value="Tukar Unit Baru">Tukar Unit Baru</option><option value="Servis Garansi">Servis Garansi</option><option value="Refund">Refund Dana</option></select></div><div class="field-group"><label for="sr-status">Status</label><select id="sr-status"><option value="Diproses">Diproses</option><option value="Selesai">Selesai</option><option value="Ditolak">Ditolak</option></select></div></div>'
        + '<div id="sr-prev" class="media-preview-box" hidden></div><div style="display:flex; justify-content:flex-end;"><button type="submit" class="btn btn-primary">Simpan Data Retur</button></div></form></section>'
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID Retur</th><th>Tanggal</th><th>No. Nota</th><th>Produk</th><th>Qty</th><th>Alasan</th><th>Bukti Media</th><th>Status</th></tr></thead><tbody>'
        + returns.map(function (r) {
          var pName = prodMap[r.productId] ? prodMap[r.productId].name : r.productId;
          var mb = r.mediaPath ? '<button type="button" class="btn btn-outline btn-sm" data-sr-media="' + esc(r.mediaPath) + '" data-sr-type="' + esc(r.mediaType) + '" data-sr-code="' + esc(r.id) + '">' + (r.mediaType === "VIDEO" ? "Putar Video" : "Lihat Foto") + "</button>" : '<span style="font-size:0.8rem; color:var(--text-muted);">Tanpa file</span>';
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(r.id) + "</td><td class='table-date'>" + esc(r.returnDate) + '</td><td class="mono">' + esc(r.receiptNumber) + "</td><td>" + esc(pName) + "</td><td>" + r.quantity + "</td><td>" + esc(r.reason) + "</td><td>" + mb + '</td><td><div class="row-actions"><select data-ret-sel="' + esc(r.id) + '" style="min-width:115px; padding:6px;"><option value="Diproses" ' + (r.status === "Diproses" ? "selected" : "") + '>Diproses</option><option value="Selesai" ' + (r.status === "Selesai" ? "selected" : "") + '>Selesai</option><option value="Ditolak" ' + (r.status === "Ditolak" ? "selected" : "") + '>Ditolak</option></select><button type="button" class="btn btn-soft btn-sm" data-ret-save="' + esc(r.id) + '">Simpan</button></div></td></tr>';
        }).join("") + "</tbody></table></div></div>";
    }

    root.innerHTML =
      '<div class="page-head"><div><h1>Manajemen Transaksi</h1></div></div>'
      + '<div class="tab-bar">'
      + '<button type="button" class="tab-link ' + (state.trxTab === "penjualan" ? "active" : "") + '" data-tt="penjualan">Riwayat Penjualan (' + sales.length + ")</button>"
      + '<button type="button" class="tab-link ' + (state.trxTab === "pembelian" ? "active" : "") + '" data-tt="pembelian">Pembelian Stok (' + purchases.length + ")</button>"
      + '<button type="button" class="tab-link ' + (state.trxTab === "retur" ? "active" : "") + '" data-tt="retur">Retur Barang (' + returns.length + ")</button>"
      + "</div>" + bodyHtml;

    root.querySelectorAll("[data-tt]").forEach(function (b) {
      b.addEventListener("click", function () { state.trxTab = b.getAttribute("data-tt"); renderRoute(); });
    });
    root.querySelectorAll("[data-trx-nota]").forEach(function (b) {
      b.addEventListener("click", function () {
        var o = sales.find(function (x) { return x.receiptNumber === b.getAttribute("data-trx-nota"); });
        if (o) showReceiptDialog(o, prodMap);
      });
    });
    root.querySelectorAll("[data-ship-nota]").forEach(function (b) {
      b.addEventListener("click", function () {
        var o = sales.find(function (x) { return x.receiptNumber === b.getAttribute("data-ship-nota"); });
        if (!o) return;
        openDialog("", "Update Pengiriman & Resi " + o.receiptNumber,
          '<form class="form-stack" id="form-ship">'
          + (o.recipientName ? '<div><strong>' + esc(o.recipientName) + '</strong><br>' + esc(o.recipientPhone) + ' &middot; ' + esc(o.recipientEmail) + '<br>' + esc(o.recipientAddress) + '</div>' : '<div>Alamat penerima belum tersimpan pada nota ini.</div>')
          + '<div class="field-group"><label for="sh-resi">Nomor Resi Pengiriman</label><input type="text" id="sh-resi" value="' + esc(o.trackingNumber || "") + '" placeholder="Contoh: JNE-882910394"></div>'
          + '<div class="field-group"><label for="sh-st">Status Pengiriman</label><select id="sh-st"><option value="Menunggu Dikirim">Menunggu Dikirim</option><option value="Dikirim">Dikirim</option><option value="Selesai">Selesai</option></select></div>'
          + '<div class="modal-foot"><button type="button" class="btn btn-outline" id="sh-bat">Batal</button><button type="submit" class="btn btn-primary">Simpan Resi</button></div></form>',
          function (dlgBody) {
            dlgBody.querySelector("#sh-st").value = o.shippingStatus || "Menunggu Dikirim";
            dlgBody.querySelector("#sh-bat").addEventListener("click", closeDialog);
            dlgBody.querySelector("#form-ship").addEventListener("submit", async function (ev) {
              ev.preventDefault();
              try {
                await apiFetch("/api/staff/sales/" + encodeURIComponent(o.receiptNumber) + "/shipping", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    trackingNumber: dlgBody.querySelector("#sh-resi").value,
                    shippingStatus: dlgBody.querySelector("#sh-st").value
                  })
                });
                closeDialog(); showAlert("Nomor resi & status pengiriman disimpan.", "success"); renderRoute();
              } catch (err) { showAlert(err.message, "error"); }
            });
          });
      });
    });

    if (state.trxTab === "pembelian") {
      var date = root.querySelector("#pb-tgl");
      var supplier = root.querySelector("#pb-sup");
      if (state.purchaseDate !== null) date.value = state.purchaseDate;
      if (state.purchaseSupplier !== null) supplier.value = state.purchaseSupplier;
      supplier.required = true;
      date.addEventListener("input", function () { state.purchaseDate = date.value; });
      supplier.addEventListener("change", function () { state.purchaseSupplier = supplier.value; });
      var sel = root.querySelector("#bd-prod"), inpHp = root.querySelector("#bd-hp");
      if (state.restockProduct && prodMap[state.restockProduct]) sel.value = state.restockProduct;
      state.restockProduct = null;
      var syncHp = function () { if (sel.selectedOptions[0]) inpHp.value = sel.selectedOptions[0].getAttribute("data-hp"); };
      sel.addEventListener("change", syncHp);
      syncHp();
      root.querySelector("#form-add-draft").addEventListener("submit", function (e) {
        e.preventDefault();
        var pid = sel.value;
        state.purchaseDraft.push({ productId: pid, name: prodMap[pid] ? prodMap[pid].name : pid, quantityIn: Number(root.querySelector("#bd-qty").value), unitPurchasePrice: Number(inpHp.value) });
        renderRoute();
      });
      root.querySelectorAll("[data-del-draft]").forEach(function (b) {
        b.addEventListener("click", async function () {
          if (!await confirmAction("Hapus item dari draf pembelian?", this)) return;
          state.purchaseDraft.splice(Number(b.getAttribute("data-del-draft")), 1);
          renderRoute();
        });
      });
      root.querySelector("#form-save-beli").addEventListener("submit", async function (e) {
        e.preventDefault();
        var submit = e.currentTarget.querySelector('[type="submit"]');
        if (submit.disabled) return;
        submit.disabled = true;
        try {
          var created = await apiFetch("/api/staff/purchases", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              purchaseDate: root.querySelector("#pb-tgl").value,
              supplierId: root.querySelector("#pb-sup").value,
              items: state.purchaseDraft.map(function (d) { return { productId: d.productId, quantityIn: d.quantityIn, unitPurchasePrice: d.unitPurchasePrice }; })
            })
          });
          state.purchaseDate = state.purchaseSupplier = null;
          state.purchaseDraft = [];
          showAlert("Faktur pembelian " + created.invoiceNumber + " berhasil disimpan dan stok bertambah.", "success");
          renderRoute();
        } catch (err) { showAlert(err.message, "error"); } finally { submit.disabled = false; }
      });
    }

    if (state.trxTab === "retur") {
      var receipt = root.querySelector("#sr-nota");
      var product = root.querySelector("#sr-prod");
      var qty = root.querySelector("#sr-qty");
      var status = root.querySelector("#sr-status");
      var saveReturn = root.querySelector("#form-staf-retur [type=submit]");
      function updateReturnLimit() {
        var option = product.selectedOptions[0];
        var limit = option ? Number(option.dataset.limit || 0) : 0;
        qty.max = limit;
        qty.value = Math.min(limit, Math.max(1, Number(qty.value) || 1));
        qty.disabled = saveReturn.disabled = !limit;
      }
      function updateReturnProducts() {
        var order = paidSales.find(function (o) { return o.receiptNumber === receipt.value; });
        var counts = new Map();
        (order ? order.items : []).forEach(function (item) {
          counts.set(item.productId, (counts.get(item.productId) || 0) + item.quantity);
        });
        if (status.value !== "Ditolak") returns.forEach(function (r) {
          if (r.receiptNumber === receipt.value && r.status !== "Ditolak" && counts.has(r.productId)) {
            counts.set(r.productId, counts.get(r.productId) - r.quantity);
          }
        });
        var previous = product.value;
        product.replaceChildren();
        counts.forEach(function (limit, id) {
          if (limit <= 0) return;
          var option = new Option((prodMap[id] || {}).name || id, id);
          option.dataset.limit = limit;
          product.add(option);
          if (id === previous) product.value = id;
        });
        if (!product.length) product.add(new Option("Tidak ada unit yang bisa diretur", ""));
        updateReturnLimit();
      }
      receipt.addEventListener("change", updateReturnProducts);
      status.addEventListener("change", updateReturnProducts);
      product.addEventListener("change", updateReturnLimit);
      updateReturnProducts();
      bindFilePreview(root.querySelector("#sr-media"), root.querySelector("#sr-prev"));
      root.querySelector("#form-staf-retur").addEventListener("submit", async function (e) {
        e.preventDefault();
        try {
          var fd = new FormData();
          fd.append("returnDate", root.querySelector("#sr-tgl").value);
          fd.append("receiptNumber", root.querySelector("#sr-nota").value);
          fd.append("productId", root.querySelector("#sr-prod").value);
          fd.append("quantity", root.querySelector("#sr-qty").value);
          fd.append("reason", root.querySelector("#sr-alasan").value);
          fd.append("resolutionType", root.querySelector("#sr-solusi").value);
          fd.append("status", root.querySelector("#sr-status").value);
          if (root.querySelector("#sr-media").files[0]) fd.append("mediaFile", root.querySelector("#sr-media").files[0]);
          var created = await apiFetch("/api/staff/returns", { method: "POST", body: fd });
          showAlert("Data retur " + created.id + " berhasil disimpan.", "success");
          renderRoute();
        } catch (err) { showAlert(err.message, "error"); }
      });
      root.querySelectorAll("[data-sr-media]").forEach(function (b) {
        b.addEventListener("click", function () { openMediaViewer(b.getAttribute("data-sr-media"), b.getAttribute("data-sr-type"), b.getAttribute("data-sr-code")); });
      });
      root.querySelectorAll("[data-ret-save]").forEach(function (b) {
        b.addEventListener("click", async function () {
          var id = b.getAttribute("data-ret-save");
          var st = root.querySelector('[data-ret-sel="' + id + '"]').value;
          if (!await confirmAction("Ubah status retur " + id + " menjadi " + st + "?", b)) return;
          try {
            await apiFetch("/api/staff/returns/" + encodeURIComponent(id) + "/status", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: st })
            });
            showAlert("Status retur " + id + " diperbarui menjadi " + st + ".", "success");
            renderRoute();
          } catch (err) { showAlert(err.message, "error"); }
        });
      });
    }
  }

  async function renderStafOperasional(root) {
    if (!isAdmin() && (state.opsTab === "gaji" || state.opsTab === "karyawan")) state.opsTab = "biaya";

    var expData = await apiFetch("/api/staff/expenses");
    var payrolls = isAdmin() ? await apiFetch("/api/staff/payrolls") : [];
    var employees = isAdmin() ? await apiFetch("/api/staff/employees") : [];
    var empMap = {};
    employees.forEach(function (e) { empMap[e.id] = e; });

    var bodyHtml = "";
    if (state.opsTab === "biaya") {
      var expRows = (expData.expenses || []).map(function (o) {
        return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(o.id) + "</td><td class='table-date'>" + esc(o.expenseDate) + '</td><td><span class="chip chip-amber">' + esc(o.category) + "</span></td><td>" + esc(o.description) + "</td><td>" + esc(o.paymentMethod) + '</td><td style="font-weight:700;">' + rp(o.amount) + "</td>" + (isAdmin() ? '<td><button type="button" class="btn btn-danger-soft btn-sm" data-del-ops="' + esc(o.id) + '">Hapus</button></td>' : "") + "</tr>";
      }).join("");
      var rekapRows = (expData.combinedReport || []).map(function (r) {
        return '<tr><td class="mono" style="font-weight:700;">' + esc(r.id_pengeluaran) + "</td><td>" + esc(r.tanggal) + '</td><td><span class="chip ' + (r.jenis_pengeluaran === "Gaji Karyawan" ? "chip-indigo" : "chip-amber") + '">' + esc(r.jenis_pengeluaran) + "</span></td><td>" + esc(r.rincian) + '</td><td class="mono">' + esc(r.id_karyawan) + '</td><td style="font-weight:700;">' + rp(r.nominal) + '</td><td><span class="chip chip-mint">' + esc(r.status) + "</span></td></tr>";
      }).join("");

      bodyHtml = '<section class="card" style="margin-bottom:24px;"><h2>Catat Biaya Operasional Baru</h2>'
        + '<form class="form-stack" id="form-ops-biaya" style="margin-top:12px;">'
        + '<div class="form-grid-3"><div class="field-group"><label for="ob-tgl">Tanggal</label><input type="date" id="ob-tgl" value="' + todayIso() + '" required></div><div class="field-group"><label for="ob-kat">Kategori</label><select id="ob-kat"><option value="Listrik & Internet">Listrik &amp; Internet</option><option value="Sewa & Kebersihan">Sewa &amp; Kebersihan</option><option value="Kemasan & Struk">Kemasan &amp; Struk</option><option value="Servis & Garansi">Servis &amp; Garansi</option><option value="Operasional Lainnya">Operasional Lainnya</option></select></div><div class="field-group"><label for="ob-met">Metode Bayar</label><select id="ob-met"><option value="Tunai">Tunai</option><option value="Transfer">Transfer</option><option value="QRIS">QRIS</option></select></div></div>'
        + '<div class="form-grid-3"><div class="field-group"><label for="ob-desc">Rincian Pengeluaran</label><input type="text" id="ob-desc" required placeholder="Contoh: Kertas thermal & bubble wrap"></div><div class="field-group"><label for="ob-nom">Nominal (Rp)</label><input type="number" id="ob-nom" min="1" required placeholder="150000"></div><div class="field-group"><label for="ob-ket">Catatan</label><input type="text" id="ob-ket" placeholder="Opsional"></div></div>'
        + '<div style="display:flex; justify-content:flex-end;"><button type="submit" class="btn btn-primary">Simpan Biaya Operasional</button></div></form></section>'
        + '<div class="table-wrap" style="margin-bottom:28px;"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID Biaya</th><th>Tanggal</th><th>Kategori</th><th>Rincian</th><th>Metode</th><th>Nominal</th>' + (isAdmin() ? "<th>Aksi</th>" : "") + "</tr></thead><tbody>" + expRows + "</tbody></table></div></div>"
        + (isAdmin() ? '<h2>Rekap Gabungan Gaji Karyawan &amp; Operasional</h2>'
          + '<div class="table-wrap" style="margin-top:10px;"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Tanggal</th><th>Jenis</th><th>Rincian</th><th>ID Karyawan</th><th>Nominal</th><th>Status</th></tr></thead><tbody>' + rekapRows + "</tbody></table></div></div>" : "");
    } else if (state.opsTab === "gaji" && isAdmin()) {
      var empOpts = employees.map(function (e) { return '<option value="' + esc(e.id) + '" data-gp="' + e.baseSalary + '">' + esc(e.id) + " - " + esc(e.name) + " (" + esc(e.role) + ")</option>"; }).join("");
      var gajRows = payrolls.map(function (g) {
        var en = empMap[g.employeeId] ? empMap[g.employeeId].name + " (" + empMap[g.employeeId].role + ")" : g.employeeId;
        return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(g.id) + "</td><td class='table-date'>" + esc(g.paymentDate) + "</td><td><strong>" + esc(g.salaryPeriod) + "</strong></td><td>" + esc(en) + "</td><td>" + rp(g.baseSalary) + "</td><td>" + rp(g.allowance) + "</td><td>" + rp(g.deduction) + '</td><td style="font-weight:800;">' + rp(g.totalSalary) + '</td><td><span class="chip chip-mint">' + esc(g.paymentStatus) + '</span></td><td><div class="row-actions">' + (g.paymentStatus === "Diproses" ? '<button type="button" class="btn btn-outline btn-sm" data-pay-gaji="' + esc(g.id) + '">Tandai Lunas</button>' : "") + (g.attendanceMonth && g.paymentStatus === "Lunas" ? "" : '<button type="button" class="btn btn-danger-soft btn-sm" data-del-gaji="' + esc(g.id) + '">Hapus</button>') + '</div></td></tr>';
      }).join("");
      bodyHtml = '<section class="card" style="margin-bottom:24px;"><h2>Input Pembayaran Gaji Karyawan</h2>'
        + '<form class="form-stack" id="form-gaji" style="margin-top:12px;">'
        + '<div class="row-actions"><input type="checkbox" id="gj-from-attendance" checked><label for="gj-from-attendance">Hitung dari absensi</label></div>'
        + '<div class="form-grid-3"><div class="field-group"><label for="gj-tgl">Tanggal Bayar</label><input type="date" id="gj-tgl" value="' + todayIso() + '" required></div><div class="field-group" id="gj-manual-period" hidden><label for="gj-per">Periode Gaji</label><input type="text" id="gj-per" value="' + new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" }) + '"></div><div class="field-group" id="gj-att-period"><label for="gj-month">Bulan Absensi</label><input type="month" id="gj-month" value="' + jakartaDate().slice(0, 7) + '" required></div><div class="field-group"><label for="gj-emp">Pilih Karyawan</label><select id="gj-emp">' + empOpts + "</select></div></div>"
        + '<div class="form-grid-3"><div class="field-group"><label for="gj-pokok">Gaji Pokok (Rp)</label><input type="number" id="gj-pokok" min="0" required></div><div class="field-group"><label for="gj-tunj">Tunjangan Tetap (Rp)</label><input type="number" id="gj-tunj" min="0" value="3000000" required></div><div class="field-group"><label for="gj-pot">Potongan (Rp)</label><input type="number" id="gj-pot" min="0" value="0" required></div></div>'
        + '<div class="form-grid-3"><div class="field-group"><label for="gj-met">Metode Bayar</label><select id="gj-met"><option value="Transfer">Transfer Bank</option><option value="Tunai">Tunai</option></select></div><div class="field-group"><label for="gj-st">Status</label><select id="gj-st" disabled><option value="Diproses">Diproses</option><option value="Lunas">Lunas</option></select></div><div class="field-group"><label for="gj-ket">Keterangan</label><input type="text" id="gj-ket" placeholder="Gaji bulanan"></div></div>'
        + '<div class="row-actions"><button type="button" id="gj-preview" class="btn btn-outline">Cek Rekap Absensi</button><button type="submit" class="btn btn-primary" id="gj-save">Simpan Draf Gaji</button></div>'
        + '<p id="gj-summary" class="page-lead" role="status"></p></form></section>'
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID Gaji</th><th>Tanggal</th><th>Periode</th><th>Karyawan &amp; Role</th><th>Gaji Pokok</th><th>Tunjangan</th><th>Potongan</th><th>Total</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' + gajRows + "</tbody></table></div></div>";
    } else if (state.opsTab === "karyawan" && isAdmin()) {
      var kryRows = employees.map(function (k) {
        return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(k.id) + '</td><td class="mono">' + esc(k.username) + "</td><td><strong>" + esc(k.name) + '</strong></td><td><span class="chip ' + (k.role === "Admin" ? "chip-rose" : "chip-indigo") + '">' + esc(k.role) + "</span></td><td>" + esc(k.positionTitle) + "</td><td>" + rp(k.baseSalary) + '</td><td><span class="chip ' + (k.workStatus === "Aktif" ? "chip-mint" : "chip-amber") + '">' + esc(k.workStatus) + '</span></td><td><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-edit-kry="' + esc(k.id) + '">Edit</button>' + (k.id !== "KRY-001" ? '<button type="button" class="btn btn-danger-soft btn-sm" data-del-kry="' + esc(k.id) + '">Hapus</button>' : "") + "</div></td></tr>";
      }).join("");
      bodyHtml = '<div class="row-actions" style="justify-content:flex-end; margin-bottom:14px;"><button type="button" class="btn btn-primary" id="btn-add-kry">+ Tambah User Karyawan</button></div>'
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Username</th><th>Nama</th><th>Role</th><th>Jabatan</th><th>Gaji Pokok</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' + kryRows + "</tbody></table></div></div>";
    }

    root.innerHTML =
      '<div class="page-head"><div><h1>' + (isAdmin() ? "Karyawan, Gaji &amp; Biaya Operasional" : "Biaya Operasional") + '</h1></div>'
      + (isAdmin() ? '<button type="button" class="btn btn-outline btn-sm" id="btn-csv-ops">Unduh CSV Gaji &amp; Operasional</button>' : "") + "</div>"
      + '<div class="tab-bar"><button type="button" class="tab-link ' + (state.opsTab === "biaya" ? "active" : "") + '" data-ot="biaya">Biaya Operasional</button>'
      + (isAdmin() ? '<button type="button" class="tab-link ' + (state.opsTab === "gaji" ? "active" : "") + '" data-ot="gaji">Penggajian Karyawan</button><button type="button" class="tab-link ' + (state.opsTab === "karyawan" ? "active" : "") + '" data-ot="karyawan">User Karyawan &amp; Role</button>' : "")
      + "</div>" + bodyHtml;

    root.querySelectorAll("[data-ot]").forEach(function (b) { b.addEventListener("click", function () { state.opsTab = b.getAttribute("data-ot"); renderRoute(); }); });
    if (root.querySelector("#btn-csv-ops")) root.querySelector("#btn-csv-ops").addEventListener("click", function () { downloadCsv("operasional"); });

    if (state.opsTab === "biaya") {
      root.querySelector("#form-ops-biaya").addEventListener("submit", async function (e) {
        e.preventDefault();
        try {
          await apiFetch("/api/staff/expenses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              expenseDate: root.querySelector("#ob-tgl").value,
              category: root.querySelector("#ob-kat").value,
              paymentMethod: root.querySelector("#ob-met").value,
              description: root.querySelector("#ob-desc").value,
              amount: Number(root.querySelector("#ob-nom").value),
              notes: root.querySelector("#ob-ket").value
            })
          });
          showAlert("Biaya operasional berhasil dicatat.", "success");
          renderRoute();
        } catch (err) { showAlert(err.message, "error"); }
      });
      root.querySelectorAll("[data-del-ops]").forEach(function (b) {
        b.addEventListener("click", async function () {
          if (!await confirmAction("Hapus biaya operasional ini?", this)) return;
          try { await apiFetch("/api/staff/expenses/" + encodeURIComponent(b.getAttribute("data-del-ops")), { method: "DELETE" }); showAlert("Biaya operasional dihapus.", "success"); renderRoute(); }
          catch (err) { showAlert(err.message, "error"); }
        });
      });
    } else if (state.opsTab === "gaji") {
      var selE = root.querySelector("#gj-emp"), inpGp = root.querySelector("#gj-pokok");
      var syncGp = function () { if (selE.selectedOptions[0]) inpGp.value = selE.selectedOptions[0].getAttribute("data-gp"); };
      selE.addEventListener("change", syncGp);
      syncGp();
      var includeAttendance = root.querySelector("#gj-from-attendance");
      var attendanceMonth = root.querySelector("#gj-month");
      var manualPeriod = root.querySelector("#gj-per");
      var preview = root.querySelector("#gj-preview");
      var summary = root.querySelector("#gj-summary");
      var statusField = root.querySelector("#gj-st");
      var save = root.querySelector("#gj-save");
      function updatePayrollMode() {
        var enabled = includeAttendance.checked;
        root.querySelector("#gj-manual-period").hidden = enabled;
        root.querySelector("#gj-att-period").hidden = !enabled;
        manualPeriod.required = !enabled;
        attendanceMonth.required = enabled;
        statusField.disabled = enabled;
        preview.hidden = !enabled;
        save.textContent = enabled ? "Simpan Draf Gaji" : "Simpan Gaji";
        summary.textContent = "";
      }
      includeAttendance.addEventListener("change", updatePayrollMode);
      updatePayrollMode();
      preview.addEventListener("click", async function () {
        if (!attendanceMonth.reportValidity() || !selE.reportValidity()) return;
        var month = attendanceMonth.value, employee = selE.value;
        preview.disabled = true;
        try {
          var recap = await apiFetch("/api/staff/attendance/summary?" + new URLSearchParams({ employeeId: employee, month: month }));
          if (attendanceMonth.value === month && selE.value === employee && includeAttendance.checked) {
            summary.textContent = recap.attendanceDays + " hari mendapat uang hadir (" + rp(recap.attendanceAmount) + ") + "
              + recap.overtimeDays + " lembur (" + rp(recap.overtimeAmount) + "). "
              + (recap.pendingDays ? recap.pendingDays + " hari perlu ditinjau." : "");
          }
        } catch (error) { showAlert(error.message, "error"); }
        finally { preview.disabled = false; }
      });
      [selE, attendanceMonth].forEach(function (input) {
        input.addEventListener("change", function () { summary.textContent = ""; });
      });
      root.querySelector("#form-gaji").addEventListener("submit", async function (e) {
        e.preventDefault();
        if (save.disabled) return;
        save.disabled = true;
        try {
          await apiFetch("/api/staff/payrolls", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              paymentDate: root.querySelector("#gj-tgl").value,
              salaryPeriod: includeAttendance.checked ? attendanceMonth.value : manualPeriod.value,
              attendanceMonth: includeAttendance.checked ? attendanceMonth.value : null,
              employeeId: selE.value,
              baseSalary: Number(inpGp.value),
              allowance: Number(root.querySelector("#gj-tunj").value),
              deduction: Number(root.querySelector("#gj-pot").value),
              paymentMethod: root.querySelector("#gj-met").value,
              paymentStatus: root.querySelector("#gj-st").value,
              notes: root.querySelector("#gj-ket").value
            })
          });
          showAlert(includeAttendance.checked ? "Draf gaji dari absensi tersimpan." : "Data gaji tersimpan.", "success");
          renderRoute();
        } catch (err) { showAlert(err.message, "error"); }
        finally { save.disabled = false; }
      });
      root.querySelectorAll("[data-pay-gaji]").forEach(function (b) {
        b.addEventListener("click", async function () {
          if (!await confirmAction("Tandai gaji ini sebagai lunas?", this)) return;
          b.disabled = true;
          try {
            await apiFetch("/api/staff/payrolls/" + encodeURIComponent(b.getAttribute("data-pay-gaji")) + "/paid", { method: "PATCH" });
            showAlert("Pembayaran gaji ditandai lunas.", "success");
            renderRoute();
          } catch (err) { showAlert(err.message, "error"); }
          finally { b.disabled = false; }
        });
      });
      root.querySelectorAll("[data-del-gaji]").forEach(function (b) {
        b.addEventListener("click", async function () {
          if (!await confirmAction("Hapus data gaji ini?", this)) return;
          try { await apiFetch("/api/staff/payrolls/" + encodeURIComponent(b.getAttribute("data-del-gaji")), { method: "DELETE" }); showAlert("Data gaji dihapus.", "success"); renderRoute(); }
          catch (err) { showAlert(err.message, "error"); }
        });
      });
    } else if (state.opsTab === "karyawan") {
      var openKryModal = function (emp) {
        openDialog(
          '<span class="chip chip-indigo">USER &amp; ROLE</span>',
          emp ? "Edit Karyawan " + emp.id : "Tambah User Karyawan Baru",
          '<form class="form-stack" id="form-kry-mdl">'
          + '<div class="form-grid-2"><div class="field-group"><label for="mk-nama">Nama Lengkap</label><input type="text" id="mk-nama" required value="' + esc(emp ? emp.name : "") + '"></div><div class="field-group"><label for="mk-user">Username</label><input type="text" id="mk-user" required value="' + esc(emp ? emp.username : "") + '"></div></div>'
          + '<div class="form-grid-2"><div class="field-group"><label for="mk-role">Role</label><select id="mk-role"><option value="Karyawan">Karyawan</option><option value="Admin">Admin</option></select></div><div class="field-group"><label for="mk-jab">Jabatan</label><input type="text" id="mk-jab" required value="' + esc(emp ? emp.positionTitle : "") + '"></div></div>'
          + '<div class="form-grid-2"><div class="field-group"><label for="mk-gaji">Gaji Pokok (Rp)</label><input type="number" id="mk-gaji" min="0" required value="' + (emp ? emp.baseSalary : 3500000) + '"></div><div class="field-group"><label for="mk-pass">Kata Sandi</label><input type="password" id="mk-pass" autocomplete="new-password"' + (emp ? ' placeholder="Kosongkan jika tetap"' : " required") + '></div></div>'
          + '<div class="field-group"><label for="mk-status">Status Kerja</label><select id="mk-status"><option>Aktif</option><option>Nonaktif</option></select></div>'
          + '<div class="modal-foot"><button type="button" class="btn btn-outline" id="mk-bat">Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>',
          function (b) {
            if (emp) {
              b.querySelector("#mk-role").value = emp.role;
              b.querySelector("#mk-status").value = emp.workStatus === "Aktif" ? "Aktif" : "Nonaktif";
              b.querySelector("#mk-role").disabled = emp.id === "KRY-001";
              b.querySelector("#mk-status").disabled = emp.id === "KRY-001";
            }
            b.querySelector("#mk-bat").addEventListener("click", closeDialog);
            b.querySelector("#form-kry-mdl").addEventListener("submit", async function (ev) {
              ev.preventDefault();
              try {
                var payload = {
                  name: b.querySelector("#mk-nama").value,
                  username: b.querySelector("#mk-user").value,
                  role: b.querySelector("#mk-role").value,
                  positionTitle: b.querySelector("#mk-jab").value,
                  baseSalary: Number(b.querySelector("#mk-gaji").value),
                  password: b.querySelector("#mk-pass").value,
                  workStatus: b.querySelector("#mk-status").value,
                  phone: emp ? emp.phone : null
                };
                await apiFetch(emp ? "/api/staff/employees/" + encodeURIComponent(emp.id) : "/api/staff/employees", {
                  method: emp ? "PUT" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload)
                });
                closeDialog();
                showAlert("Data user karyawan berhasil disimpan.", "success");
                renderRoute();
              } catch (err) { showAlert(err.message, "error"); }
            });
          }
        );
      };
      root.querySelector("#btn-add-kry").addEventListener("click", function () { openKryModal(null); });
      root.querySelectorAll("[data-edit-kry]").forEach(function (b) {
        b.addEventListener("click", function () { openKryModal(empMap[b.getAttribute("data-edit-kry")]); });
      });
      root.querySelectorAll("[data-del-kry]").forEach(function (b) {
        b.addEventListener("click", async function () {
          if (!await confirmAction("Hapus data karyawan ini?", this)) return;
          try { await apiFetch("/api/staff/employees/" + encodeURIComponent(b.getAttribute("data-del-kry")), { method: "DELETE" }); showAlert("Karyawan dihapus.", "success"); renderRoute(); }
          catch (err) { showAlert(err.message, "error"); }
        });
      });
    }
  }

  async function downloadCsv(jenis) {
    try {
      var query = new URLSearchParams({ jenis: jenis });
      var dates = state.reportDateFilter;
      if (dates && ["penjualan", "retur", "pembelian"].includes(jenis)) {
        if (dates.from) query.set("startDate", dates.from);
        if (dates.to) query.set("endDate", dates.to);
      }
      var blob = await apiFetch("/api/staff/reports/csv?" + query, { download: true });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "laporan_" + jenis + "_liolio.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    } catch (err) {
      showAlert(err.message, "error");
    }
  }

  async function renderStafLaporan(root, isMaster) {
    if (!isAdmin() && state.reportTab === "penjualan") state.reportTab = "stok";
    var tab = isMaster ? (state.masterTab || "produk") : state.reportTab;
    if (!state.reportDateFilter) state.reportDateFilter = { from: "", to: "" };
    var df = state.reportDateFilter;
    var dates = new URLSearchParams();
    if (df.from) dates.set("startDate", df.from);
    if (df.to) dates.set("endDate", df.to);

    var bodyHtml = "";
    if (tab === "penjualan" && isAdmin()) {
      var rows = await apiFetch("/api/staff/reports/sales?" + dates);
      bodyHtml = '<div class="row-actions" style="justify-content:flex-end; margin-bottom:12px;"><button type="button" class="btn btn-outline btn-sm" id="btn-pdf-rep">Cetak / Unduh PDF</button><button type="button" class="btn btn-soft btn-sm" id="btn-csv-rep">Unduh CSV Penjualan</button></div>'
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>No. Nota</th><th>Tanggal</th><th>Pelanggan</th><th>Produk</th><th>Qty</th><th>Harga Beli</th><th>Harga Jual</th><th>Subtotal</th><th>Untung / Rugi</th><th>Metode</th></tr></thead><tbody>'
        + rows.map(function (r) {
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(r.no_nota) + "</td><td class='table-date'>" + esc(r.tanggal_jual) + "</td><td>" + esc(r.nama_pelanggan) + "</td><td>" + esc(r.nama_produk) + "</td><td>" + r.qty + "</td><td>" + rp(r.harga_beli) + '</td><td style="font-weight:700;">' + rp(r.harga_jual) + '</td><td style="font-weight:700;">' + rp(r.subtotal) + '</td><td style="font-weight:700; color:var(--mint-soft-ink);">' + rp(r.untung_rugi) + "</td><td>" + esc(r.metode_bayar) + "</td></tr>";
        }).join("") + "</tbody></table></div></div>";
    } else if (tab === "retur") {
      var rRows = await apiFetch("/api/staff/reports/returns?" + dates);
      bodyHtml = '<div class="row-actions" style="justify-content:flex-end; margin-bottom:12px;"><button type="button" class="btn btn-outline btn-sm" id="btn-pdf-rep">Cetak / Unduh PDF</button><button type="button" class="btn btn-soft btn-sm" id="btn-csv-rep">Unduh CSV Retur</button></div>'
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID Retur</th><th>Tanggal</th><th>No. Nota</th><th>ID Pelanggan</th><th>ID Produk</th><th>Qty</th><th>Alasan Kendala</th><th>Bukti Foto / Video</th><th>Penyelesaian</th><th>Status</th></tr></thead><tbody>'
        + rRows.map(function (r) {
          var mb = r.bukti_media ? '<button type="button" class="btn btn-outline btn-sm" data-lr-media="' + esc(r.bukti_media) + '" data-lr-type="' + esc(r.tipe_media) + '" data-lr-code="' + esc(r.id_retur) + '">' + (r.tipe_media === "VIDEO" ? "Putar Video" : "Lihat Foto") + "</button>" : '<span style="font-size:0.8rem; color:var(--text-muted);">Tanpa lampiran</span>';
          var ch = r.status_retur === "Selesai" ? "chip-mint" : (r.status_retur === "Ditolak" ? "chip-rose" : "chip-amber");
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(r.id_retur) + "</td><td class='table-date'>" + esc(r.tanggal_retur) + '</td><td class="mono">' + esc(r.no_nota) + '</td><td><span class="mono chip chip-indigo">' + esc(r.id_pelanggan) + '</span></td><td><span class="mono chip chip-sky">' + esc(r.id_produk) + "</span></td><td>" + r.qty_retur + "</td><td>" + esc(r.alasan_retur) + "</td><td>" + mb + "</td><td>" + esc(r.jenis_penyelesaian) + '</td><td><span class="chip ' + ch + '">' + esc(r.status_retur) + "</span></td></tr>";
        }).join("") + "</tbody></table></div></div>";
    } else if (tab === "stok") {
      var stData = await apiFetch("/api/staff/reports/stock?" + dates);
      bodyHtml = '<div class="row-actions" style="justify-content:space-between; margin-bottom:12px;"><h2>Mutasi Stok &amp; Akumulasi Pembelian per Produk</h2><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" id="btn-pdf-stok">Cetak / Unduh PDF</button><button type="button" class="btn btn-soft btn-sm" id="btn-csv-rep">Unduh CSV Stok</button></div></div>'
        + '<div class="table-wrap" id="tbl-stok-wrap" style="margin-bottom:28px;"><div class="table-scroll"><table class="data-table"><thead><tr><th>No.</th><th>Nama Produk</th><th>Kategori</th><th>Platform</th><th>Jml Faktur Beli</th><th>Total Masuk</th><th>Nilai Pembelian</th><th>Total Keluar</th><th>Stok Akhir</th><th>Status</th></tr></thead><tbody>'
        + (stData.stockSummary || []).map(function (r, idx) {
          var low = Number(r.stok_akhir) < 5;
          return '<tr><td style="font-weight:700;">' + (idx + 1) + "</td><td><strong>" + esc(r.nama_produk) + "</strong></td><td>" + esc(r.kategori) + "</td><td>" + esc(r.platform) + "</td><td>" + r.jumlah_faktur_beli + ' faktur</td><td style="font-weight:700; color:var(--mint-soft-ink);">+' + r.total_masuk + '</td><td style="font-weight:700;">' + rp(r.total_nilai_pembelian) + "</td><td>-" + r.total_keluar + "</td><td><strong>" + r.stok_akhir + '</strong></td><td><span class="chip ' + (low ? "chip-rose" : "chip-mint") + '">' + esc(r.status_stok) + "</span></td></tr>";
        }).join("") + "</tbody></table></div></div>"
        + '<div class="row-actions" style="justify-content:space-between; margin-bottom:12px;"><h2>Rincian Laporan Pembelian Stok Masuk (Supplier)</h2><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" id="btn-pdf-beli">Cetak / Unduh PDF</button><button type="button" class="btn btn-soft btn-sm" id="btn-csv-beli">Unduh CSV Pembelian</button></div></div>'
        + '<div class="table-wrap" id="tbl-beli-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>No. Faktur Beli</th><th>Tanggal Beli</th><th>Supplier</th><th>Produk</th><th>Qty Masuk</th><th>Harga Beli Satuan</th><th>Subtotal</th></tr></thead><tbody>'
        + (stData.purchaseDetails || []).map(function (d) {
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(d.no_faktur_beli) + "</td><td class='table-date'>" + esc(d.tanggal_beli) + "</td><td>" + esc(d.nama_supplier) + "</td><td>" + esc(d.nama_produk) + '</td><td><span class="chip chip-mint">+' + d.qty_masuk + "</span></td><td>" + rp(d.harga_beli_satuan) + '</td><td style="font-weight:700;">' + rp(d.subtotal) + "</td></tr>";
        }).join("") + "</tbody></table></div></div>";
    } else if (tab === "produk") {
      var prods = await apiFetch("/api/staff/products");
      bodyHtml = (isAdmin() ? '<div class="row-actions" style="justify-content:flex-end; margin-bottom:14px;"><button type="button" class="btn btn-primary" id="btn-add-prod">+ Tambah Produk</button></div>' : "")
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Nama Produk</th><th>Kategori</th><th>Platform</th><th>Kondisi</th><th>Harga Beli</th><th>Harga Jual</th><th>Stok</th>' + (isAdmin() ? "<th>Aksi</th>" : "") + "</tr></thead><tbody>"
        + prods.map(function (p) {
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(p.id) + "</td><td><strong>" + esc(p.name) + "</strong></td><td>" + esc(p.category) + "</td><td>" + esc(p.platform) + "</td><td>" + esc(p.conditionStatus) + "</td><td>" + rp(p.purchasePrice) + '</td><td style="font-weight:700;">' + rp(p.sellingPrice) + "</td><td><strong>" + p.stock + "</strong></td>" + (isAdmin() ? '<td><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-ep="' + esc(p.id) + '">Edit</button><button type="button" class="btn btn-danger-soft btn-sm" data-dp="' + esc(p.id) + '">Hapus</button></div></td>' : "") + "</tr>";
        }).join("") + "</tbody></table></div></div>";
    } else if (tab === "kategori") {
      var cats = await apiFetch("/api/staff/categories");
      bodyHtml = (isAdmin() ? '<div class="row-actions" style="justify-content:flex-end; margin-bottom:14px;"><button type="button" class="btn btn-primary" id="btn-add-cat">+ Tambah Kategori</button></div>' : "")
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Nama Kategori</th><th>Deskripsi</th>' + (isAdmin() ? "<th>Aksi</th>" : "") + "</tr></thead><tbody>"
        + cats.map(function (c) {
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(c.id) + "</td><td><strong>" + esc(c.name) + "</strong></td><td>" + esc(c.description || "-") + "</td>" + (isAdmin() ? '<td><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-ek="' + esc(c.id) + '">Edit</button><button type="button" class="btn btn-danger-soft btn-sm" data-dk="' + esc(c.id) + '">Hapus</button></div></td>' : "") + "</tr>";
        }).join("") + "</tbody></table></div></div>";
    } else if (tab === "pelanggan") {
      var custs = await apiFetch("/api/staff/customers");
      bodyHtml = (isAdmin() ? '<div class="row-actions" style="justify-content:flex-end; margin-bottom:14px;"><button type="button" class="btn btn-primary" id="btn-add-cust">+ Tambah Pelanggan</button></div>' : "")
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Nama Pelanggan</th><th>No. HP</th><th>Email</th><th>Alamat</th>' + (isAdmin() ? "<th>Aksi</th>" : "") + "</tr></thead><tbody>"
        + custs.map(function (c) {
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(c.id) + "</td><td><strong>" + esc(c.name) + "</strong></td><td>" + esc(c.phone) + "</td><td>" + esc(c.email || "-") + "</td><td>" + esc(c.address) + "</td>" + (isAdmin() ? '<td><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-ec="' + esc(c.id) + '">Edit</button><button type="button" class="btn btn-danger-soft btn-sm" data-dc="' + esc(c.id) + '">Hapus</button></div></td>' : "") + "</tr>";
        }).join("") + "</tbody></table></div></div>";
    } else if (tab === "supplier") {
      var sups = await apiFetch("/api/staff/suppliers");
      bodyHtml = (isAdmin() ? '<div class="row-actions" style="justify-content:flex-end; margin-bottom:14px;"><button type="button" class="btn btn-primary" id="btn-add-sup">+ Tambah Supplier</button></div>' : "")
        + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>ID</th><th>Nama Supplier</th><th>No. Telp</th><th>Email</th><th>Alamat</th>' + (isAdmin() ? "<th>Aksi</th>" : "") + "</tr></thead><tbody>"
        + sups.map(function (s) {
          return '<tr><td class="mono" style="font-weight:700; color:var(--logo-indigo);">' + esc(s.id) + "</td><td><strong>" + esc(s.name) + "</strong></td><td>" + esc(s.phone) + "</td><td>" + esc(s.email || "-") + "</td><td>" + esc(s.address) + "</td>" + (isAdmin() ? '<td><div class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-es="' + esc(s.id) + '">Edit</button><button type="button" class="btn btn-danger-soft btn-sm" data-ds="' + esc(s.id) + '">Hapus</button></div></td>' : "") + "</tr>";
        }).join("") + "</tbody></table></div></div>";
    }

    var showDateFilter = tab === "penjualan" || tab === "retur" || tab === "stok";
    var dateFilterHtml = showDateFilter
      ? '<form class="card" id="form-rep-date" style="margin-bottom:16px; padding:14px 18px;"><div class="row-actions" style="flex-wrap:wrap; align-items:flex-end; gap:12px;">'
      + '<div class="field-group" style="margin:0;"><label for="rep-from">Dari Tanggal</label><input type="date" id="rep-from" value="' + esc(df.from) + '"></div>'
      + '<div class="field-group" style="margin:0;"><label for="rep-to">Sampai Tanggal</label><input type="date" id="rep-to" value="' + esc(df.to) + '"></div>'
      + '<button type="submit" class="btn btn-primary btn-sm">Terapkan Filter</button>'
      + '<button type="button" class="btn btn-outline btn-sm" id="btn-rep-reset">Reset</button>'
      + '</div></form>'
      : "";

    root.innerHTML = isMaster
      ? '<div class="page-head"><div><h1>Data Master Toko</h1></div></div>'
      + '<div class="tab-bar">'
      + '<button type="button" class="tab-link ' + (tab === "produk" ? "active" : "") + '" data-mt="produk">Produk</button>'
      + '<button type="button" class="tab-link ' + (tab === "kategori" ? "active" : "") + '" data-mt="kategori">Kategori</button>'
      + '<button type="button" class="tab-link ' + (tab === "pelanggan" ? "active" : "") + '" data-mt="pelanggan">Pelanggan</button>'
      + '<button type="button" class="tab-link ' + (tab === "supplier" ? "active" : "") + '" data-mt="supplier">Supplier</button>'
      + "</div>" + bodyHtml
      : '<div class="page-head"><div><h1>Laporan Otomatis Toko</h1></div></div>'
      + '<div class="tab-bar">'
      + (isAdmin() ? '<button type="button" class="tab-link ' + (tab === "penjualan" ? "active" : "") + '" data-rt="penjualan">Laporan Penjualan</button>' : "")
      + '<button type="button" class="tab-link ' + (tab === "retur" ? "active" : "") + '" data-rt="retur">Laporan Retur</button>'
      + '<button type="button" class="tab-link ' + (tab === "stok" ? "active" : "") + '" data-rt="stok">Laporan Stok &amp; Pembelian</button>'
      + "</div>" + dateFilterHtml + bodyHtml;

    if (root.querySelector("#form-rep-date")) {
      root.querySelector("#form-rep-date").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var from = root.querySelector("#rep-from").value;
        var to = root.querySelector("#rep-to").value;
        if (from && to && from > to) {
          showAlert("Tanggal mulai harus sebelum atau sama dengan tanggal akhir.", "error");
          return;
        }
        clearAlert();
        state.reportDateFilter = { from: from, to: to };
        renderRoute();
      });
      root.querySelector("#btn-rep-reset").addEventListener("click", function () {
        state.reportDateFilter = { from: "", to: "" };
        renderRoute();
      });
    }

    root.querySelectorAll("[data-rt]").forEach(function (b) { b.addEventListener("click", function () { state.reportTab = b.getAttribute("data-rt"); renderRoute(); }); });
    root.querySelectorAll("[data-mt]").forEach(function (b) { b.addEventListener("click", function () { state.masterTab = b.getAttribute("data-mt"); renderRoute(); }); });
    if (root.querySelector("#btn-csv-rep")) root.querySelector("#btn-csv-rep").addEventListener("click", function () { downloadCsv(tab); });
    function printReportTables(title, selector) {
      var tables = Array.from(root.querySelectorAll(selector)).map(function (el) { return el.outerHTML; }).join("<br>");
      var w = window.open("", "_blank");
      if (!w) return window.print();
      w.document.write("<!doctype html><html><head><title>" + esc(title) + " - LioLio.id</title>"
        + "<style>@page{margin:0}body{font-family:sans-serif;padding:16mm;color:#111}h1{font-size:18px;margin-bottom:4px}p{font-size:12px;color:#555;margin-top:0}table{width:100%;border-collapse:collapse;font-size:11px;margin-top:12px}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}th{background:#f3f4f6}button{display:none}</style>"
        + "</head><body><h1>" + esc(title) + " - LioLio.id</h1>"
        + "<p>Dicetak pada: " + new Date().toLocaleString("id-ID") + "</p>"
        + tables + "</body></html>");
      w.document.close();
      w.focus();
      w.print();
    }
    if (root.querySelector("#btn-pdf-rep")) {
      root.querySelector("#btn-pdf-rep").addEventListener("click", function () {
        printReportTables("Laporan " + tab.toUpperCase(), ".table-wrap");
      });
    }
    if (root.querySelector("#btn-pdf-stok")) {
      root.querySelector("#btn-pdf-stok").addEventListener("click", function () {
        printReportTables("Laporan Mutasi Stok", "#tbl-stok-wrap");
      });
    }
    if (root.querySelector("#btn-pdf-beli")) {
      root.querySelector("#btn-pdf-beli").addEventListener("click", function () {
        printReportTables("Laporan Pembelian Stok Masuk", "#tbl-beli-wrap");
      });
    }
    if (root.querySelector("#btn-csv-beli")) root.querySelector("#btn-csv-beli").addEventListener("click", function () { downloadCsv("pembelian"); });
    root.querySelectorAll("[data-lr-media]").forEach(function (b) {
      b.addEventListener("click", function () { openMediaViewer(b.getAttribute("data-lr-media"), b.getAttribute("data-lr-type"), b.getAttribute("data-lr-code")); });
    });

    if (tab === "produk" && isAdmin()) {
      var openProdModal = async function (p) {
        var version = renderVersion;
        var catList = await apiFetch("/api/categories");
        if (version !== renderVersion || document.getElementById("app-dialog").open) return;
        var catOpts = catList.map(function (c) {
          return '<option value="' + esc(c.name) + '">' + esc(c.name) + "</option>";
        }).join("");
        if (!catOpts) return showAlert("Tambahkan kategori sebelum membuat produk.", "error");
        openDialog("", p ? "Edit Produk " + p.id : "Tambah Produk Baru",
          '<form class="form-stack" id="form-mp"><div class="field-group"><label for="mp-nm">Nama Produk (Ready Stock)</label><input type="text" id="mp-nm" maxlength="100" required value="' + esc(p ? p.name : "") + '"></div>'
          + '<div class="form-grid-2"><div class="field-group"><label for="mp-kt">Kategori</label><select id="mp-kt">' + catOpts + '</select></div><div class="field-group"><label for="mp-pl">Platform</label><select id="mp-pl"><option value="PS5">PS5</option><option value="SWITCH">SWITCH</option><option value="PS4">PS4</option><option value="PS2">PS2</option><option value="PS1">PS1</option><option value="PS Vita">PS Vita</option></select></div></div>'
          + '<div class="form-grid-2"><div class="field-group"><label for="mp-hb">Harga Beli</label><input type="number" id="mp-hb" min="500" required value="' + (p ? p.purchasePrice : 500000) + '"></div><div class="field-group"><label for="mp-hj">Harga Jual</label><input type="number" id="mp-hj" min="1000" required value="' + (p ? p.sellingPrice : 650000) + '"></div></div>'
          + '<div class="form-grid-2"><div class="field-group"><label for="mp-kd">Kondisi</label><select id="mp-kd"><option value="Baru">Baru</option><option value="Bekas">Bekas</option></select></div><div class="field-group"><label for="mp-st">Stok</label><input type="number" id="mp-st" min="0" required value="' + (p ? p.stock : 1) + '"></div></div>'
          + '<div class="field-group"><label for="mp-colors">Pilihan warna (opsional)</label><input type="text" id="mp-colors" maxlength="500" value="'
          + esc(p ? (p.colors || []).join(", ") : "") + '" placeholder="Pisahkan dengan koma, misalnya Hitam, Putih"></div>'
          + '<div class="field-group"><label for="mp-desc">Deskripsi</label><textarea id="mp-desc">' + esc(p ? p.description : "") + '</textarea></div>'
          + '<div class="field-group"><label for="mp-img">Foto Produk (Opsional)</label><input type="file" id="mp-img" accept=".jpg,.jpeg,.png,.webp,.gif"></div>'
          + '<div class="modal-foot"><button type="button" class="btn btn-outline" id="mp-bat">Batal</button><button type="submit" class="btn btn-primary">Simpan Produk</button></div></form>',
          function (b) {
            if (p) { b.querySelector("#mp-kt").value = p.category; b.querySelector("#mp-pl").value = p.platform; b.querySelector("#mp-kd").value = p.conditionStatus; }
            b.querySelector("#mp-bat").addEventListener("click", closeDialog);
            b.querySelector("#form-mp").addEventListener("submit", async function (ev) {
              ev.preventDefault();
              try {
                var saved = await apiFetch(p ? "/api/staff/products/" + encodeURIComponent(p.id) : "/api/staff/products", {
                  method: p ? "PUT" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    name: b.querySelector("#mp-nm").value,
                    category: b.querySelector("#mp-kt").value,
                    platform: b.querySelector("#mp-pl").value,
                    conditionStatus: b.querySelector("#mp-kd").value,
                    purchasePrice: Number(b.querySelector("#mp-hb").value),
                    sellingPrice: Number(b.querySelector("#mp-hj").value),
                    stock: Number(b.querySelector("#mp-st").value),
                    description: b.querySelector("#mp-desc").value,
                    colors: b.querySelector("#mp-colors").value.split(",").map(function (color) { return color.trim(); }).filter(Boolean)
                  })
                });
                p = saved;
                var imgFile = b.querySelector("#mp-img").files[0];
                if (imgFile && saved && saved.id) {
                  var fd = new FormData();
                  fd.append("file", imgFile);
                  await apiFetch("/api/staff/products/" + encodeURIComponent(saved.id) + "/image", {
                    method: "POST",
                    body: fd
                  });
                }
                closeDialog(); showAlert("Data produk disimpan.", "success"); renderRoute();
              } catch (err) { showAlert(err.message, "error"); }
            });
          }
        );
      };
      root.querySelector("#btn-add-prod").addEventListener("click", function () {
        openProdModal(null).catch(function (err) { showAlert(err.message, "error"); });
      });
      root.querySelectorAll("[data-ep]").forEach(function (b) {
        b.addEventListener("click", async function () {
          try {
            await openProdModal(await apiFetch("/api/staff/products/" + encodeURIComponent(b.getAttribute("data-ep"))));
          } catch (err) { showAlert(err.message, "error"); }
        });
      });
      root.querySelectorAll("[data-dp]").forEach(function (b) {
        b.addEventListener("click", async function () {
          var id = b.getAttribute("data-dp");
          if (!await confirmAction("Yakin ingin menghapus produk " + id + "?", b)) return;
          try { await apiFetch("/api/staff/products/" + encodeURIComponent(id), { method: "DELETE" }); showAlert("Produk dihapus.", "success"); renderRoute(); }
          catch (err) { showAlert(err.message, "error"); }
        });
      });
    } else if (tab === "kategori" && isAdmin()) {
      var openCatModal = function (c) {
        openDialog("", c ? "Edit Kategori " + c.id : "Tambah Kategori",
          '<form class="form-stack" id="form-mk"><div class="field-group"><label for="mk-nm">Nama Kategori</label><input type="text" id="mk-nm" required value="' + esc(c ? c.name : "") + '"></div><div class="field-group"><label for="mk-ds">Deskripsi</label><textarea id="mk-ds">' + esc(c ? (c.description || "") : "") + '</textarea></div><div class="modal-foot"><button type="button" class="btn btn-outline" id="mk-bat">Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>',
          function (b) {
            b.querySelector("#mk-bat").addEventListener("click", closeDialog);
            b.querySelector("#form-mk").addEventListener("submit", async function (ev) {
              ev.preventDefault();
              try {
                await apiFetch(c ? "/api/staff/categories/" + encodeURIComponent(c.id) : "/api/staff/categories", {
                  method: c ? "PUT" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: b.querySelector("#mk-nm").value, description: b.querySelector("#mk-ds").value })
                });
                closeDialog(); showAlert("Data kategori disimpan.", "success"); renderRoute();
              } catch (err) { showAlert(err.message, "error"); }
            });
          });
      };
      root.querySelector("#btn-add-cat").addEventListener("click", function () { openCatModal(null); });
      root.querySelectorAll("[data-ek]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-ek");
          var item = cats.find(function (x) { return x.id === id; });
          if (item) openCatModal(item);
        });
      });
      root.querySelectorAll("[data-dk]").forEach(function (b) {
        b.addEventListener("click", async function () {
          var id = b.getAttribute("data-dk");
          if (!await confirmAction("Yakin ingin menghapus kategori " + id + "?", b)) return;
          try { await apiFetch("/api/staff/categories/" + encodeURIComponent(id), { method: "DELETE" }); showAlert("Kategori dihapus.", "success"); renderRoute(); }
          catch (err) { showAlert(err.message, "error"); }
        });
      });
    } else if (tab === "pelanggan" && isAdmin()) {
      var openCustModal = function (c) {
        openDialog('<span class="chip chip-indigo">MASTER PELANGGAN</span>', c ? "Edit Pelanggan " + c.id : "Tambah Pelanggan",
          '<form class="form-stack" id="form-mc"><div class="field-group"><label for="mc-nm">Nama</label><input type="text" id="mc-nm" required value="' + esc(c ? c.name : "") + '"></div><div class="form-grid-2"><div class="field-group"><label for="mc-hp">No. HP</label><input type="text" id="mc-hp" required value="' + esc(c ? c.phone : "") + '"></div><div class="field-group"><label for="mc-em">Email</label><input type="email" id="mc-em" value="' + esc(c ? (c.email || "") : "") + '"></div></div><div class="field-group"><label for="mc-al">Alamat</label><textarea id="mc-al" required>' + esc(c ? c.address : "") + '</textarea></div><div class="modal-foot"><button type="button" class="btn btn-outline" id="mc-bat">Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>',
          function (b) {
            b.querySelector("#mc-bat").addEventListener("click", closeDialog);
            b.querySelector("#form-mc").addEventListener("submit", async function (ev) {
              ev.preventDefault();
              try {
                await apiFetch(c ? "/api/staff/customers/" + encodeURIComponent(c.id) : "/api/staff/customers", {
                  method: c ? "PUT" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: b.querySelector("#mc-nm").value, phone: b.querySelector("#mc-hp").value, email: b.querySelector("#mc-em").value, address: b.querySelector("#mc-al").value })
                });
                closeDialog(); showAlert("Data pelanggan disimpan.", "success"); renderRoute();
              } catch (err) { showAlert(err.message, "error"); }
            });
          });
      };
      root.querySelector("#btn-add-cust").addEventListener("click", function () { openCustModal(null); });
      root.querySelectorAll("[data-ec]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-ec");
          var item = custs.find(function (x) { return x.id === id; });
          if (item) openCustModal(item);
        });
      });
      root.querySelectorAll("[data-dc]").forEach(function (b) {
        b.addEventListener("click", async function () {
          var id = b.getAttribute("data-dc");
          if (!await confirmAction("Yakin ingin menghapus pelanggan " + id + "?", b)) return;
          try { await apiFetch("/api/staff/customers/" + encodeURIComponent(id), { method: "DELETE" }); showAlert("Pelanggan dihapus.", "success"); renderRoute(); }
          catch (err) { showAlert(err.message, "error"); }
        });
      });
    } else if (tab === "supplier" && isAdmin()) {
      var openSupModal = function (s) {
        openDialog('<span class="chip chip-indigo">MASTER SUPPLIER</span>', s ? "Edit Supplier " + s.id : "Tambah Supplier",
          '<form class="form-stack" id="form-ms"><div class="field-group"><label for="ms-nm">Nama Supplier</label><input type="text" id="ms-nm" required value="' + esc(s ? s.name : "") + '"></div><div class="form-grid-2"><div class="field-group"><label for="ms-hp">Telepon</label><input type="text" id="ms-hp" required value="' + esc(s ? s.phone : "") + '"></div><div class="field-group"><label for="ms-em">Email</label><input type="email" id="ms-em" value="' + esc(s ? (s.email || "") : "") + '"></div></div><div class="field-group"><label for="ms-al">Alamat</label><textarea id="ms-al" required>' + esc(s ? s.address : "") + '</textarea></div><div class="modal-foot"><button type="button" class="btn btn-outline" id="ms-bat">Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>',
          function (b) {
            b.querySelector("#ms-bat").addEventListener("click", closeDialog);
            b.querySelector("#form-ms").addEventListener("submit", async function (ev) {
              ev.preventDefault();
              try {
                await apiFetch(s ? "/api/staff/suppliers/" + encodeURIComponent(s.id) : "/api/staff/suppliers", {
                  method: s ? "PUT" : "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: b.querySelector("#ms-nm").value, phone: b.querySelector("#ms-hp").value, email: b.querySelector("#ms-em").value, address: b.querySelector("#ms-al").value })
                });
                closeDialog(); showAlert("Data supplier disimpan.", "success"); renderRoute();
              } catch (err) { showAlert(err.message, "error"); }
            });
          });
      };
      root.querySelector("#btn-add-sup").addEventListener("click", function () { openSupModal(null); });
      root.querySelectorAll("[data-es]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-es");
          var item = sups.find(function (x) { return x.id === id; });
          if (item) openSupModal(item);
        });
      });
      root.querySelectorAll("[data-ds]").forEach(function (b) {
        b.addEventListener("click", async function () {
          var id = b.getAttribute("data-ds");
          if (!await confirmAction("Yakin ingin menghapus supplier " + id + "?", b)) return;
          try { await apiFetch("/api/staff/suppliers/" + encodeURIComponent(id), { method: "DELETE" }); showAlert("Supplier dihapus.", "success"); renderRoute(); }
          catch (err) { showAlert(err.message, "error"); }
        });
      });
    }
  }

  async function renderRoute() {
    if (stopHeroAnimation) {
      stopHeroAnimation();
      stopHeroAnimation = null;
    }
    var claimId = (window.history.state || {}).claimId;
    var version = ++renderVersion;
    var app = document.getElementById("app-view");
    var root = document.createElement("div");
    try {
      var adminOnly = state.route === "staf-master" || state.route === "staf-rekap-absensi";
      if ((adminOnly && !isAdmin()) || (state.route === "staf-slip-gaji" && isAdmin())) {
        navigate("staf-dashboard", true, { replace: true });
        return;
      }
      if (state.route === "katalog") await renderKatalog(root);
      else if (state.route === "keranjang" || state.route === "beli-langsung") await renderKeranjang(root, state.route === "beli-langsung");
      else if (state.route === "pesanan") await renderPesanan(root);
      else if (state.route === "bantuan") await renderBantuan(root);
      else if (state.route === "masuk") renderMasuk(root);
      else if (state.route === "profil") renderProfil(root);
      else if (state.route === "kasir") await renderKasir(root);
      else if (state.route === "kasir-stok") {
        if (!state.kasirStokFilter) state.kasirStokFilter = { category: "SEMUA", platform: "SEMUA" };
        var ksf = state.kasirStokFilter;
        var [prodsK, catsK] = await Promise.all([apiFetch("/api/products"), apiFetch("/api/categories")]);
        var filteredK = prodsK.filter(function (p) {
          if (ksf.category !== "SEMUA" && p.category !== ksf.category) return false;
          if (ksf.platform !== "SEMUA" && p.platform !== ksf.platform) return false;
          return true;
        });
        var catOptsK = '<option value="SEMUA">Semua Kategori</option>' + (catsK || []).map(function (c) {
          return '<option value="' + esc(c.name) + '">' + esc(c.name) + "</option>";
        }).join("");
        root.innerHTML =
          '<div class="page-head"><div><h1>Stok Produk Toko</h1></div></div>'
          + '<form class="filter-bar" id="form-ks-filter" style="margin-bottom:16px;">'
          + '<div class="field-group"><label for="ks-cat">Kategori</label><select id="ks-cat">' + catOptsK + '</select></div>'
          + '<div class="field-group"><label for="ks-plat">Platform</label><select id="ks-plat"><option value="SEMUA">Semua Platform</option><option value="PS5">PS5</option><option value="SWITCH">SWITCH</option><option value="PS4">PS4</option><option value="PS2">PS2</option><option value="PS1">PS1</option><option value="PS Vita">PS Vita</option></select></div>'
          + '<button type="submit" class="btn btn-primary">Terapkan</button>'
          + '<button type="button" class="btn btn-outline" id="btn-ks-reset">Reset</button>'
          + "</form>"
          + '<div class="table-wrap"><div class="table-scroll"><table class="data-table"><thead><tr><th>No.</th><th>Nama Produk</th><th>Kategori</th><th>Platform</th><th>Kondisi</th><th>Harga Jual</th><th>Stok</th></tr></thead><tbody>'
          + filteredK.map(function (p, idx) {
            return '<tr><td style="font-weight:700;">' + (idx + 1) + "</td><td><strong>" + esc(p.name) + "</strong></td><td>" + esc(p.category) + "</td><td>" + esc(p.platform) + "</td><td>" + esc(p.conditionStatus) + '</td><td style="font-weight:700;">' + rp(p.sellingPrice) + "</td><td><strong>" + p.stock + "</strong></td></tr>";
          }).join("") + "</tbody></table></div></div>";
        root.querySelector("#ks-cat").value = ksf.category;
        root.querySelector("#ks-plat").value = ksf.platform;
        root.querySelector("#form-ks-filter").addEventListener("submit", function (ev) {
          ev.preventDefault();
          state.kasirStokFilter = {
            category: root.querySelector("#ks-cat").value,
            platform: root.querySelector("#ks-plat").value
          };
          renderRoute();
        });
        root.querySelector("#btn-ks-reset").addEventListener("click", function () {
          state.kasirStokFilter = { category: "SEMUA", platform: "SEMUA" };
          renderRoute();
        });
      }
      else if (state.route === "staf-login") renderMasuk(root);
      else if (state.route === "staf-dashboard") await renderStafDashboard(root);
      else if (state.route === "staf-absensi") await renderMyAttendance(root);
      else if (state.route === "staf-slip-gaji") await renderMyPayroll(root);
      else if (state.route === "staf-rekap-absensi") await renderAttendanceAdmin(root);
      else if (state.route === "staf-transaksi") await renderStafTransaksi(root);
      else if (state.route === "staf-operasional") await renderStafOperasional(root);
      else if (state.route === "staf-laporan") await renderStafLaporan(root);
      else if (state.route === "staf-master") await renderStafLaporan(root, true);
      else await renderBeranda(root);
      if (version === renderVersion) {
        app.replaceChildren(root);
        if (claimId && state.route === "staf-transaksi") {
          var target = Array.from(root.querySelectorAll("[data-ret-sel]")).find(function (el) {
            return el.dataset.retSel === claimId;
          });
          if (target) {
            target.scrollIntoView({ block: "center" });
            target.focus({ preventScroll: true });
          }
          window.history.replaceState({}, "", window.location.href);
        }
        if (root.querySelector(".hero-intro")) stopHeroAnimation = animateHero(root);
      }
    } catch (err) {
      if (version === renderVersion) {
        app.replaceChildren();
        showAlert(err.message, "error");
      }
    }
  }

  document.addEventListener("DOMContentLoaded", async function () {
    bindConfirmations();
    document.body.addEventListener("click", function (ev) {
      var navEl = ev.target.closest("[data-nav]");
      if (navEl && !(navEl.matches("a") && (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey))) {
        ev.preventDefault();
        navigate(navEl.getAttribute("data-nav"));
      }
    });

    document.getElementById("theme-toggle").addEventListener("click", function () {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });
    var menuBtn = document.getElementById("mobile-menu-btn");
    var menuPanel = document.getElementById("nav-utama-panel");
    menuBtn.addEventListener("click", function () {
      var expanded = menuBtn.getAttribute("aria-expanded") === "true";
      menuBtn.setAttribute("aria-expanded", String(!expanded));
      menuPanel.classList.toggle("is-open", !expanded);
    });

    var dlg = document.getElementById("app-dialog");
    document.getElementById("app-dialog-close").addEventListener("click", closeDialog);
    dlg.addEventListener("click", function (ev) {
      if (ev.target === dlg) closeDialog();
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && menuBtn.getAttribute("aria-expanded") === "true") {
        menuBtn.setAttribute("aria-expanded", "false");
        menuPanel.classList.remove("is-open");
        menuBtn.focus();
      }
    });

    window.addEventListener("hashchange", function () {
      var hashRoute = (window.location.hash || "").replace(/^#/, "") || "beranda";
      if (hashRoute !== "konten-utama" && hashRoute !== state.route) {
        navigate(hashRoute, true, { replace: true, returnTo: (window.history.state || {}).returnTo });
      }
    });

    window.addEventListener("storage", function (e) {
      if (e.key === buyerSessionKey || e.key === staffSessionKey || e.key === null) {
        var buyer = loadJson(buyerSessionKey, null);
        var staff = loadJson(staffSessionKey, null);
        setBuyerSession(buyer);
        setStaffSession(staff);
        navigate(state.route, false, { replace: true, returnTo: (window.history.state || {}).returnTo });
      } else if (e.key === cartKey()) {
        state.buyerCart = loadJson(cartKey(), []);
        renderNav();
        if (state.route === "keranjang") renderRoute();
      }
    });

    // Opt-in local preview, without slowing down normal requests.
    var preview = new URL(window.location.href);
    if (["localhost", "127.0.0.1"].includes(preview.hostname) && preview.searchParams.get("preview") === "loading") {
      preview.searchParams.delete("preview");
      history.replaceState(history.state, "", preview);
      setLoading(true);
      window.setTimeout(function () { setLoading(false); }, 4000);
      await new Promise(function (resolve) { window.setTimeout(resolve, 2500); });
    }
    // Saat tab tertidur, validasi sesi lagi begitu tab kembali aktif.
    var lastDay = jakartaDate();
    function checkWorkday() {
      var today = jakartaDate();
      if (today === lastDay) return;
      lastDay = today;
      if (state.staffSession && !isAdmin()) {
        setStaffSession(null);
        if (staffRoutes.includes(state.route)) {
          navigate("staf-login", false, { replace: true, returnTo: state.route });
          showAlert("Hari sudah berganti. Silakan masuk kembali.", "error");
        }
      }
    }
    window.setInterval(checkWorkday, 15000);
    document.addEventListener("visibilitychange", checkWorkday);
    var sessionChecks = [];
    if (state.staffSession) sessionChecks.push(apiFetch("/api/staff/session", undefined, true));
    if (state.buyerSession) sessionChecks.push(apiFetch("/api/store/session", undefined, true));
    await Promise.allSettled(sessionChecks);
    var initial = window.location.hash.slice(1);
    navigate(initial && initial !== "konten-utama" ? initial : "beranda", false,
      { replace: true, returnTo: (window.history.state || {}).returnTo });
  });
})();
