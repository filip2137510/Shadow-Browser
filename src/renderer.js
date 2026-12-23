const address = document.querySelector("#address");
const addressForm = document.querySelector("#address-form");
const searchForm = document.querySelector("#search-form");
const search = document.querySelector("#search");
const browserView = document.querySelector("#browser-view");
const tabs = document.querySelector("#tabs");
const bookmarkButton = document.querySelector("#bookmark");
const menuButton = document.querySelector("#menu");
const settingsOverlay = document.querySelector("#settings-overlay");
const settingsContent = document.querySelector("#settings-content");
const settingsTitle = document.querySelector("#settings-title");
const browserMenuStrip = document.querySelector("#browser-menu-strip");
const menuDimmer = document.querySelector("#menu-dimmer");
const sidePanel = document.querySelector("#side-panel");
const sidePanelContent = document.querySelector("#side-panel-content");
const ownerButton = document.querySelector("#owner-button");
const updateButton = document.querySelector("#update-button");
const updatePopover = document.querySelector("#update-popover");
const updatePopoverContent = document.querySelector("#update-popover-content");
const updatePopoverDate = document.querySelector("#update-popover-date");
let latestUpdateStatus = null;
let sidePage = "bookmarks";

let activeTabId = 0;
let nextTabId = 1;
const tabStates = new Map();
const startPageTemplate = document.querySelector(".start-page").outerHTML;
const isIncognitoWindow = window.shadow?.isIncognito === true;
let currentZoom = 1;

if (isIncognitoWindow) {
  tabStates.set(0, { incognito: true });
  const initialTab = document.querySelector('.tab[data-tab="0"]');
  initialTab.querySelector(".tab-icon").textContent = "◉";
  initialTab.querySelector(".tab-title").textContent = "Incognito";
}

function startPageMarkup() {
  return startPageTemplate;
}

function getChangelogEntries() {
  try {
    const entries = JSON.parse(localStorage.getItem("shadow-owner-changelog") || "[]");
    return Array.isArray(entries) ? entries : [];
  } catch (_) {
    return [];
  }
}

function refreshUpdateNotification() {
  const entries = getChangelogEntries();
  const latest = entries[0];
  if (!latest || !latest.date) {
    updateButton.hidden = true;
    updatePopover.hidden = true;
    return;
  }

  const seen = localStorage.getItem("shadow-update-seen-date") === latest.date;
  updateButton.hidden = seen;
  updatePopoverDate.textContent = new Date(latest.date).toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
  updatePopoverContent.textContent = latest.summary;
}

updateButton.addEventListener("click", (event) => {
  event.stopPropagation();
  const latest = getChangelogEntries()[0];
  if (!latest) return;

  localStorage.setItem("shadow-update-seen-date", latest.date);
  updateButton.hidden = true;
  updatePopover.hidden = false;
  updatePopover.setAttribute("aria-hidden", "false");
});

document.querySelector("#update-popover-close").addEventListener("click", () => {
  updatePopover.hidden = true;
  updatePopover.setAttribute("aria-hidden", "true");
});

window.addEventListener("storage", (event) => {
  if (event.key === "shadow-owner-changelog") refreshUpdateNotification();
});
refreshUpdateNotification();
setInterval(refreshUpdateNotification, 3000);

function normalizeUrl(value) {
  const input = value.trim();
  if (!input) return null;
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(input)) return input;
  if (/^(localhost|\d{1,3}(?:\.\d{1,3}){3})(:\d+)?([/?#].*)?$/.test(input)) return `http://${input}`;
  if (input.includes(".") && !input.includes(" ")) return `https://${input}`;
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem("shadow-preferences") || "{}"); } catch (_) {}
  const searchUrls = {
    google: "https://www.google.com/search?q=",
    duckduckgo: "https://duckduckgo.com/?q=",
    bing: "https://www.bing.com/search?q=",
    brave: "https://search.brave.com/search?q=",
    yandex: "https://yandex.com/search/?text="
  };
  return `${searchUrls[prefs.search] || searchUrls.google}${encodeURIComponent(input)}`;
}

function openUrl(url) {
  const existing = tabStates.get(activeTabId);
  if (!existing) {
    tabStates.set(activeTabId, { url, title: "Ładowanie…" });
  } else {
    existing.url = url;
  }
  const activeState = tabStates.get(activeTabId);
  const partition = activeState?.incognito ? "shadow-incognito" : "persist:shadow";

  browserView.innerHTML = `
    <webview
      title="Widok strony"
      src="${url}"
      style="width:100%;height:100%;border:0;background:white"
      partition="${partition}"
    ></webview>
  `;
  const webview = browserView.querySelector("webview");
  currentZoom = activeState?.zoom || 1;
  const tabId = activeTabId;
  webview.addEventListener("dom-ready", () => webview.setZoomFactor(tabStates.get(tabId)?.zoom || 1));
  browserView.classList.remove("custom-theme");
  browserView.style.backgroundImage = "";
  themeEditButton.classList.add("hidden");
  themeEditor.classList.remove("open");
  address.value = url;
  if (!activeState?.incognito) addHistory(url);
  bookmarkButton.classList.toggle("active", isBookmarked(url));
  const tab = document.querySelector(`.tab[data-tab="${activeTabId}"]`);
  if (tab) tab.querySelector(".tab-title").textContent = "Ładowanie…";
}

function openOwnerPage() {
  const ownerUrl = new URL("./owner.html", window.location.href).href;
  browserView.innerHTML = `
    <iframe
      title="Strefa właściciela"
      src="${ownerUrl}"
      style="width:100%;height:100%;border:0;background:#0d0d12"
    ></iframe>
  `;
  browserView.classList.remove("custom-theme");
  browserView.style.backgroundImage = "";
  themeEditButton.classList.add("hidden");
  themeEditor.classList.remove("open");
  address.value = "shadow://owner";
  bookmarkButton.classList.remove("active");
  const tab = document.querySelector(`.tab[data-tab="${activeTabId}"]`);
  if (tab) tab.querySelector(".tab-title").textContent = "Strefa właściciela";
}

ownerButton.addEventListener("click", (event) => {
  event.stopPropagation();
  closeAccountPanel();
  openOwnerPage();
});

function resetStartPage() {
  browserView.innerHTML = startPageMarkup();
  address.value = "";
  bookmarkButton.classList.remove("active");
  themeEditButton.classList.remove("hidden");
  document.querySelector("#search-form").addEventListener("submit", submitSearch);
  document.querySelectorAll(".shortcut").forEach((button) => {
    button.addEventListener("click", () => openUrl(button.dataset.url));
  });
  applyStartTheme();
  refreshUpdateNotification();
}

function submitAddress(event) {
  event.preventEvent?.();
  event.preventDefault();
  const url = normalizeUrl(address.value);
  if (url) openUrl(url);
}

function submitSearch(event) {
  event.preventDefault();
  const query = document.querySelector("#search").value;
  const url = normalizeUrl(query);
  if (url) openUrl(url);
}

addressForm.addEventListener("submit", submitAddress);
searchForm.addEventListener("submit", submitSearch);

document.querySelectorAll(".shortcut").forEach((button) => {
  button.addEventListener("click", () => openUrl(button.dataset.url));
});

document.querySelector("#reload").addEventListener("click", () => {
  const view = browserView.querySelector("webview");
  if (view) view.reload();
  else resetStartPage();
});

document.querySelector("#back").addEventListener("click", () => {
  const view = browserView.querySelector("webview");
  if (view?.canGoBack()) view.goBack();
});

document.querySelector("#forward").addEventListener("click", () => {
  const view = browserView.querySelector("webview");
  if (view?.canGoForward()) view.goForward();
});

function getStoredList(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch (_) {
    return [];
  }
}

function saveStoredList(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getPageTitle(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch (_) {
    return url;
  }
}

function addHistory(url) {
  const history = getStoredList("shadow-history").filter((item) => item.url !== url);
  history.unshift({ url, title: getPageTitle(url), visitedAt: new Date().toISOString() });
  saveStoredList("shadow-history", history.slice(0, 100));
  if (sidePanel.classList.contains("open") && sidePage === "history") renderSidePanel();
}

function isBookmarked(url) {
  return getStoredList("shadow-bookmarks").some((item) => item.url === url);
}

function renderSidePanel() {
  if (sidePage === "downloads") {
    document.querySelectorAll(".side-panel-tabs button").forEach((button) => button.classList.remove("active"));
    sidePanelContent.innerHTML = `
      <div class="side-panel-empty">
        <div>
          <div style="font-size:34px;margin-bottom:8px">↓</div>
          <strong>Brak pobrań</strong>
        </div>
      </div>
    `;
    return;
  }
  const key = sidePage === "bookmarks" ? "shadow-bookmarks" : "shadow-history";
  const items = getStoredList(key);
  document.querySelectorAll(".side-panel-tabs button").forEach((button) => {
    button.classList.toggle("active", button.dataset.sidePage === sidePage);
  });

  if (!items.length) {
    sidePanelContent.innerHTML = `<div class="side-panel-empty">${sidePage === "bookmarks" ? "Brak zapisanych zakładek" : "Historia jest pusta"}</div>`;
    return;
  }

  sidePanelContent.innerHTML = items.map((item, index) => `
    <button class="side-panel-item" data-item-index="${index}" title="${item.url}">
      <span class="side-panel-favicon">${escapeMailText(item.title.charAt(0).toUpperCase())}</span>
      <span class="side-panel-copy">
        <strong>${escapeMailText(item.title)}</strong>
        <small>${escapeMailText(item.url)}</small>
      </span>
      ${sidePage === "bookmarks" ? `<span class="side-panel-remove" data-remove-index="${index}" title="Usuń">×</span>` : `<span></span>`}
    </button>
  `).join("");

  sidePanelContent.querySelectorAll(".side-panel-item").forEach((button) => {
    button.addEventListener("click", (event) => {
      if (event.target.matches("[data-remove-index]")) {
        event.stopPropagation();
        const next = getStoredList(key);
        next.splice(Number(event.target.dataset.removeIndex), 1);
        saveStoredList(key, next);
        renderSidePanel();
        return;
      }
      openUrl(items[Number(button.dataset.itemIndex)].url);
    });
  });
}

function openSidePanel(page) {
  sidePage = page;
  browserMenuStrip.classList.remove("open");
  browserMenuStrip.setAttribute("aria-hidden", "true");
  menuDimmer.classList.remove("open");
  menuDimmer.setAttribute("aria-hidden", "true");
  sidePanel.classList.add("open");
  sidePanel.setAttribute("aria-hidden", "false");
  document.querySelector(".side-panel-header h2").textContent =
    page === "downloads" ? "Pobieranie" : "Twoje miejsce";
  renderSidePanel();
}

bookmarkButton.addEventListener("click", () => {
  const url = address.value.trim();
  if (url) {
    const bookmarks = getStoredList("shadow-bookmarks");
    const existing = bookmarks.findIndex((item) => item.url === url);
    if (existing >= 0) {
      bookmarks.splice(existing, 1);
    } else {
      bookmarks.unshift({ url, title: getPageTitle(url) });
    }
    saveStoredList("shadow-bookmarks", bookmarks);
    bookmarkButton.classList.toggle("active", existing < 0);
  }
  openSidePanel("bookmarks");
});

document.querySelector("#side-panel-close").addEventListener("click", () => {
  sidePanel.classList.remove("open");
  sidePanel.setAttribute("aria-hidden", "true");
});

document.querySelectorAll(".side-panel-tabs button").forEach((button) => {
  button.addEventListener("click", () => {
    sidePage = button.dataset.sidePage;
    renderSidePanel();
  });
});

function createTab({ incognito = false } = {}) {
  const id = nextTabId++;
  const tab = document.createElement("button");
  tab.className = "tab";
  tab.dataset.tab = id;
  tab.innerHTML = `<span class="tab-icon">${incognito ? "◉" : "S"}</span><span class="tab-title">${incognito ? "Incognito" : "Nowa karta"}</span><span class="close-tab" aria-label="Zamknij kartę">×</span>`;
  tabs.insertBefore(tab, document.querySelector("#new-tab"));
  tabStates.set(id, { incognito, zoom: 1 });
  activateTab(tab);
}

document.querySelector("#new-tab").addEventListener("click", () => createTab());

tabs.addEventListener("click", (event) => {
  const tab = event.target.closest(".tab");
  if (!tab) return;

  if (event.target.closest(".close-tab")) {
    event.stopPropagation();
    const id = Number(tab.dataset.tab);
    tabStates.delete(id);
    if (document.querySelectorAll(".tab").length === 1) {
      tab.remove();
      document.querySelector("#new-tab").click();
    } else {
      const replace = tab.nextElementSibling?.classList.contains("tab") ? tab.nextElementSibling : tab.previousElementSibling;
      tab.remove();
      activateTab(replace);
    }
    return;
  }

  activateTab(tab);
});

function activateTab(tab) {
  document.querySelectorAll(".tab").forEach((item) => item.classList.remove("active"));
  tab.classList.add("active");
  activeTabId = Number(tab.dataset.tab);
  const state = tabStates.get(activeTabId);
  currentZoom = state?.zoom || 1;
  updateMenuZoomLabel();
  if (state?.url) openUrl(state.url);
  else resetStartPage();
}

function getAccount() {
  try {
    return JSON.parse(localStorage.getItem("shadow-account")) || null;
  } catch (_) {
    return null;
  }
}

function getSessionEmail() {
  return sessionStorage.getItem("shadow-session");
}

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  return new Uint8Array(hex.match(/.{2}/g).map((byte) => parseInt(byte, 16)));
}

async function derivePassword(password, saltHex) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: hexToBytes(saltHex),
      iterations: 100000,
      hash: "SHA-256"
    },
    key,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function closeAccountPanel() {
  settingsOverlay.classList.remove("open");
  settingsOverlay.setAttribute("aria-hidden", "true");
}

function renderLoggedIn() {
  const account = getAccount();
  if (!account) return renderAccountAuth("register");

  const initial = account.name.trim().charAt(0).toUpperCase() || "S";
  settingsContent.innerHTML = `
    <div class="account-head">
      <div class="account-avatar">${initial}</div>
      <div>
        <div class="account-name"></div>
        <div class="account-email"></div>
      </div>
    </div>
    <button class="account-secondary" id="logout-account">Wyloguj się</button>
  `;
  settingsContent.querySelector(".account-name").textContent = account.name;
  settingsContent.querySelector(".account-email").textContent = account.email;
  settingsContent.querySelector("#logout-account").addEventListener("click", () => {
    sessionStorage.removeItem("shadow-session");
    renderAccountAuth("login");
  });
}

function renderAccountAuth(mode) {
  const registering = mode === "register";
  settingsContent.innerHTML = `
    <h2>${registering ? "Utwórz konto" : "Zaloguj się"}</h2>
    <p class="account-subtitle">${registering ? "Profil zostanie zapisany na tym urządzeniu." : "Otwórz swój lokalny profil Shadow."}</p>
    <form class="account-form" id="account-form">
      ${registering ? `<label>Imię i nazwisko<input id="account-name" type="text" autocomplete="name" minlength="2" required /></label>` : ""}
      <label>E-mail<input id="account-email" type="email" autocomplete="email" required /></label>
      <label>Hasło<input id="account-password" type="password" autocomplete="${registering ? "new-password" : "current-password"}" minlength="6" required /></label>
      ${registering ? `<label>Powtórz hasło<input id="account-password-repeat" type="password" autocomplete="new-password" minlength="6" required /></label>` : ""}
      <p class="account-error" id="account-error"></p>
      <button class="account-submit" type="submit">${registering ? "Utwórz konto" : "Zaloguj się"}</button>
    </form>
    <div class="account-switch">
      <span>${registering ? "Masz już konto?" : "Nie masz konta?"}</span>
      <button type="button" id="account-switch-mode">${registering ? "Zaloguj się" : "Utwórz konto"}</button>
    </div>
  `;

  settingsContent.querySelector("#account-switch-mode").addEventListener("click", () => {
    renderAccountAuth(registering ? "login" : "register");
  });

  settingsContent.querySelector("#account-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = settingsContent.querySelector("#account-error");
    const email = settingsContent.querySelector("#account-email").value.trim().toLowerCase();
    const password = settingsContent.querySelector("#account-password").value;

    if (registering) {
      const name = settingsContent.querySelector("#account-name").value.trim();
      const repeat = settingsContent.querySelector("#account-password-repeat").value;
      if (password !== repeat) {
        error.textContent = "Hasła nie są takie same.";
        return;
      }

      const saltBytes = crypto.getRandomValues(new Uint8Array(16));
      const salt = bytesToHex(saltBytes);
      const passwordHash = await derivePassword(password, salt);
      localStorage.setItem("shadow-account", JSON.stringify({ name, email, salt, passwordHash }));
      sessionStorage.setItem("shadow-session", email);
      renderLoggedIn();
      return;
    }

    const account = getAccount();
    if (!account || account.email !== email) {
      error.textContent = "Nie znaleziono konta o takim adresie e-mail.";
      return;
    }

    const passwordHash = await derivePassword(password, account.salt);
    if (passwordHash !== account.passwordHash) {
      error.textContent = "Nieprawidłowe hasło.";
      return;
    }

    sessionStorage.setItem("shadow-session", email);
    renderLoggedIn();
  });
}

function getPreferences() {
  try {
    return JSON.parse(localStorage.getItem("shadow-preferences")) || {};
  } catch (_) {
    return {};
  }
}

function savePreferences(patch) {
  localStorage.setItem("shadow-preferences", JSON.stringify({ ...getPreferences(), ...patch }));
}

function bindPreferenceControls() {
  settingsContent.querySelectorAll("[data-preference]").forEach((control) => {
    const key = control.dataset.preference;
    const isCheck = control.type === "checkbox";
    const preferenceDefaults = {
      adjacentTabs: false,
      notifications: true,
      mediaAccess: false,
      safeBrowsing: true,
      javascript: true,
      geolocation: false,
      tracking: true,
      popups: true,
      thirdPartyCookies: false,
      hardwareAcceleration: true,
      autoUpdates: true,
      animations: true
    };
    if (isCheck) {
      const preferences = getPreferences();
      control.checked = preferences[key] == null ? preferenceDefaults[key] === true : preferences[key] === true;
    }
    else if (getPreferences()[key] != null) control.value = getPreferences()[key];

    control.addEventListener("change", () => {
      savePreferences({ [key]: isCheck ? control.checked : control.value });
      if (key === "autoUpdates" && window.shadow?.setAutoUpdates) {
        window.shadow.setAutoUpdates(control.checked);
      }
      if (key === "fontScale") document.documentElement.dataset.fontScale = control.value;
      if (key === "darkMode") document.documentElement.dataset.theme = control.value;
      if (key === "compactTabs") document.body.classList.toggle("compact-tabs", control.checked);
      if (key === "highContrast") document.body.classList.toggle("high-contrast", control.checked);
      if (key === "reduceMotion") document.body.classList.toggle("reduce-motion", control.checked);
      if (key === "largeTargets") document.body.classList.toggle("large-targets", control.checked);
    });
  });
}

let ownerUnlocked = false;

async function hashOwnerPin(pin, salt) {
  const input = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getOwnerStore() {
  try {
    return JSON.parse(localStorage.getItem("shadow-owner-store")) || {};
  } catch (_) {
    return {};
  }
}

function saveOwnerStore(store) {
  localStorage.setItem("shadow-owner-store", JSON.stringify(store));
}

function getOwnerProposals() {
  try {
    return JSON.parse(localStorage.getItem("shadow-owner-proposals")) || [];
  } catch (_) {
    return [];
  }
}

function saveOwnerProposals(proposals) {
  localStorage.setItem("shadow-owner-proposals", JSON.stringify(proposals));
}

function renderOwnerPage() {
  settingsTitle.textContent = "Strefa właściciela";
  const ownerStore = getOwnerStore();

  if (!ownerStore.pinHash) {
    settingsContent.innerHTML = `
      <div class="owner-lock">
        <div class="owner-lock-icon">✦</div>
        <h2>Utwórz PIN Strefy</h2>
        <p>Ta sekcja będzie chroniona osobnym kodem na tym urządzeniu.</p>
        <form class="owner-lock-form" id="owner-pin-form">
          <input id="owner-pin" type="password" inputmode="numeric" minlength="4" maxlength="12" placeholder="Nowy PIN" required />
          <input id="owner-pin-repeat" type="password" inputmode="numeric" minlength="4" maxlength="12" placeholder="Powtórz PIN" required />
          <div class="owner-lock-error" id="owner-lock-error"></div>
          <button class="account-submit" type="submit">Zabezpiecz strefę</button>
        </form>
      </div>
    `;
    settingsContent.querySelector("#owner-pin-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const pin = settingsContent.querySelector("#owner-pin").value;
      const repeat = settingsContent.querySelector("#owner-pin-repeat").value;
      const error = settingsContent.querySelector("#owner-lock-error");
      if (pin !== repeat) {
        error.textContent = "PIN-y nie są takie same.";
        return;
      }
      const saltBytes = crypto.getRandomValues(new Uint8Array(16));
      const salt = Array.from(saltBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      saveOwnerStore({ pinHash: await hashOwnerPin(pin, salt), pinSalt: salt });
      ownerUnlocked = true;
      renderOwnerPage();
    });
    return;
  }

  if (!ownerUnlocked) {
    settingsContent.innerHTML = `
      <div class="owner-lock">
        <div class="owner-lock-icon">✦</div>
        <h2>Odblokuj Strefę właściciela</h2>
        <p>Wpisz PIN, aby zobaczyć propozycje aktualizacji.</p>
        <form class="owner-lock-form" id="owner-unlock-form">
          <input id="owner-unlock-pin" type="password" inputmode="numeric" minlength="4" maxlength="12" placeholder="PIN" required />
          <div class="owner-lock-error" id="owner-lock-error"></div>
          <button class="account-submit" type="submit">Odblokuj</button>
        </form>
      </div>
    `;
    settingsContent.querySelector("#owner-unlock-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const pin = settingsContent.querySelector("#owner-unlock-pin").value;
      const hash = await hashOwnerPin(pin, ownerStore.pinSalt);
      if (hash !== ownerStore.pinHash) {
        settingsContent.querySelector("#owner-lock-error").textContent = "Nieprawidłowy PIN.";
        return;
      }
      ownerUnlocked = true;
      renderOwnerPage();
    });
    return;
  }

  renderOwnerProposals();
}

function renderOwnerProposals() {
  let proposals = getOwnerProposals();
  if (!proposals.length) {
    proposals = [{
      id: "welcome-owner",
      title: "Strefa właściciela jest gotowa",
      description: "Tutaj Copilot będzie umieszczał propozycje zmian i aktualizacji. Każdą możesz zatwierdzić lub odrzucić.",
      status: "approved",
      createdAt: new Date().toISOString()
    }];
    saveOwnerProposals(proposals);
  }

  const pendingCount = proposals.filter((item) => item.status === "pending").length;
  settingsContent.innerHTML = `
    <div class="owner-toolbar">
      <h2>Aktualizacje i zadania</h2>
      <span class="owner-count">${pendingCount} oczekujących na potwierdzenie</span>
    </div>
    <div id="owner-proposal-list"></div>
  `;

  const list = settingsContent.querySelector("#owner-proposal-list");
  list.innerHTML = proposals.slice().reverse().map((proposal) => `
    <article class="owner-proposal ${proposal.status}">
      <div class="owner-proposal-head">
        <div class="owner-proposal-title">${escapeMailText(proposal.title)}</div>
        <div class="owner-status">${proposal.status === "approved" ? "Zatwierdzono" : proposal.status === "rejected" ? "Odrzucono" : "Oczekuje"}</div>
      </div>
      <p>${escapeMailText(proposal.description)}</p>
      ${proposal.status === "pending" ? `
        <div class="owner-actions">
          <button class="owner-approve" data-owner-action="approve" data-owner-id="${proposal.id}">Zatwierdź</button>
          <button class="owner-reject" data-owner-action="reject" data-owner-id="${proposal.id}">Odrzuć</button>
        </div>
      ` : ""}
    </article>
  `).join("");

  list.querySelectorAll("[data-owner-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const proposalsNow = getOwnerProposals();
      const proposal = proposalsNow.find((item) => item.id === button.dataset.ownerId);
      if (!proposal) return;
      proposal.status = button.dataset.ownerAction === "approve" ? "approved" : "rejected";
      proposal.confirmedAt = new Date().toISOString();
      saveOwnerProposals(proposalsNow);
      renderOwnerProposals();
    });
  });
}

function setSettingsPage(page) {
  document.querySelectorAll(".settings-nav button").forEach((button) => {
    button.classList.toggle("active", button.dataset.settingsPage === page);
  });

  if (page === "account") {
    settingsTitle.textContent = "Konto";
    const account = getAccount();
    if (account && getSessionEmail() === account.email) renderLoggedIn();
    else renderAccountAuth(account ? "login" : "register");
  } else if (page === "general") {
    settingsTitle.textContent = "Ustawienia";
    settingsContent.innerHTML = `
      <div class="settings-card">
        <div class="settings-card-row">
          <div>
            <div class="settings-card-title">Strona startowa</div>
            <div class="settings-card-description">Co otwierać przy uruchomieniu</div>
          </div>
          <select class="settings-select" id="startup-setting">
            <option value="start">Strona startowa Shadow</option>
            <option value="blank">Pusta karta</option>
            <option value="restore">Przywróć poprzednią sesję</option>
          </select>
        </div>
      </div>
      <div class="settings-card">
        <div class="settings-card-row">
          <div>
            <div class="settings-card-title">Wyszukiwarka</div>
            <div class="settings-card-description">Silnik używany z paska adresu</div>
          </div>
          <select class="settings-select" id="search-setting">
            <option value="google">Google</option>
            <option value="duckduckgo">DuckDuckGo</option>
            <option value="bing">Bing</option>
            <option value="brave">Brave Search</option>
            <option value="yandex">Yandex</option>
          </select>
        </div>
      </div>
      <div class="settings-card settings-toggle">
        <div>
          <div class="settings-card-title">Pokaż pełny adres</div>
          <div class="settings-card-description">Wyświetlaj pełny URL zamiast skróconego adresu</div>
        </div>
        <input type="checkbox" data-preference="showFullUrl" />
      </div>
      <div class="settings-card settings-toggle">
        <div>
          <div class="settings-card-title">Nowe karty obok bieżącej</div>
          <div class="settings-card-description">Otwieraj nowe karty obok aktualnie używanej</div>
        </div>
        <input type="checkbox" data-preference="adjacentTabs" />
      </div>
      <div class="settings-card">
        <div class="settings-card-row">
          <div>
            <div class="settings-card-title">Miejsce pobierania</div>
            <div class="settings-card-description">Domyślna lokalizacja nowych plików</div>
          </div>
          <select class="settings-select" data-preference="downloadLocation">
            <option value="downloads">Pobrane</option>
            <option value="desktop">Pulpit</option>
            <option value="ask">Zapytaj za każdym razem</option>
          </select>
        </div>
      </div>
      <div class="settings-card settings-toggle">
        <div>
          <div class="settings-card-title">Powiadomienia stron</div>
          <div class="settings-card-description">Pozwól stronie wysyłać powiadomienia</div>
        </div>
        <input type="checkbox" data-preference="notifications" />
      </div>
      <div class="settings-card settings-toggle">
        <div>
          <div class="settings-card-title">Dostęp do mikrofonu i kamery</div>
          <div class="settings-card-description">Proś o zgodę przed uruchomieniem urządzeń</div>
        </div>
        <input type="checkbox" data-preference="mediaAccess" />
      </div>
      <div class="settings-card settings-toggle">
        <div>
          <div class="settings-card-title">Bezpieczne przeglądanie</div>
          <div class="settings-card-description">Ostrzegaj przed podejrzanym kodem i phishingiem</div>
        </div>
        <input type="checkbox" data-preference="safeBrowsing" />
      </div>
      <div class="settings-card settings-toggle">
        <div>
          <div class="settings-card-title">JavaScript na stronach</div>
          <div class="settings-card-description">Umożliwia działanie aplikacji i interaktywnych stron</div>
        </div>
        <input type="checkbox" data-preference="javascript" />
      </div>
      <div class="settings-card settings-toggle">
        <div>
          <div class="settings-card-title">Geolokalizacja stron</div>
          <div class="settings-card-description">Pozwól stronie odczytać przybliżoną lokalizację</div>
        </div>
        <input type="checkbox" data-preference="geolocation" />
      </div>
      <div class="settings-card settings-toggle">
        <div>
          <div class="settings-card-title">Potwierdzaj zamknięcie wielu kart</div>
          <div class="settings-card-description">Pokaż ostrzeżenie przed zamknięciem okna</div>
        </div>
        <input type="checkbox" data-preference="confirmClose" checked />
      </div>
      <div class="settings-card">
        <div class="settings-card-row">
          <div>
            <div class="settings-card-title">Dane przeglądania</div>
            <div class="settings-card-description">Usuń historię, zakładki i dane witryn z tego urządzenia</div>
          </div>
          <button class="account-secondary" id="clear-browser-data" style="width:auto;padding:0 14px">Wyczyść</button>
        </div>
      </div>
      <div class="settings-card">
        <div class="settings-card-row">
          <div>
            <div class="settings-card-title">Reset ustawień</div>
            <div class="settings-card-description">Przywróć domyślne preferencje tej przeglądarki</div>
          </div>
          <button class="account-secondary" id="reset-settings" style="width:auto;padding:0 14px">Resetuj</button>
        </div>
      </div>
    `;
    const prefs = getPreferences();
    settingsContent.querySelector("#startup-setting").value = prefs.startup || "start";
    settingsContent.querySelector("#search-setting").value = prefs.search || "google";
    settingsContent.querySelector("#startup-setting").dataset.preference = "startup";
    settingsContent.querySelector("#search-setting").dataset.preference = "search";
    bindPreferenceControls();
    settingsContent.querySelector("#confirmClose")?.remove();
    settingsContent.querySelectorAll("input").forEach((control) => {
      if (control.dataset.preference === "confirmClose" && prefs.confirmClose !== false) control.checked = true;
    });
    settingsContent.querySelector("#clear-browser-data").addEventListener("click", async () => {
      if (!window.confirm("Usunąć historię, zakładki, pliki cookie i dane witryn?")) return;
      localStorage.removeItem("shadow-history");
      localStorage.removeItem("shadow-bookmarks");
      await window.shadow.clearBrowsingData(isIncognitoWindow);
      if (sidePanel.classList.contains("open")) renderSidePanel();
    });
    settingsContent.querySelector("#reset-settings").addEventListener("click", () => {
      localStorage.removeItem("shadow-preferences");
      setSettingsPage("general");
    });
  } else if (page === "appearance") {
    settingsTitle.textContent = "Wygląd";
    settingsContent.innerHTML = `
      <div class="settings-card">
        <div class="settings-card-row">
          <div><div class="settings-card-title">Motyw</div><div class="settings-card-description">Kolorystyka okien i elementów</div></div>
          <select class="settings-select" data-preference="darkMode">
            <option value="dark">Ciemny</option>
            <option value="darker">Bardzo ciemny</option>
            <option value="system">Systemowy</option>
          </select>
        </div>
      </div>
      <div class="settings-card">
        <div class="settings-card-row">
          <div><div class="settings-card-title">Rozmiar interfejsu</div><div class="settings-card-description">Skala tekstu i kontrolek</div></div>
          <select class="settings-select" data-preference="fontScale">
            <option value="90">Mała — 90%</option>
            <option value="100">Domyślna — 100%</option>
            <option value="110">Duża — 110%</option>
            <option value="125">Bardzo duża — 125%</option>
          </select>
        </div>
      </div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Pokaż pasek zakładek</div><div class="settings-card-description">Wyświetlaj zapisane strony pod paskiem kart</div></div><input type="checkbox" data-preference="showBookmarksBar" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Kompaktowe karty</div><div class="settings-card-description">Zmniejsza odstępy i wysokość kart</div></div><input type="checkbox" data-preference="compactTabs" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Animacje interfejsu</div><div class="settings-card-description">Płynne przejścia paneli i okien</div></div><input type="checkbox" data-preference="animations" /></div>
    `;
    bindPreferenceControls();
  } else if (page === "privacy") {
    settingsTitle.textContent = "Prywatność";
    settingsContent.innerHTML = `
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Blokuj śledzenie</div><div class="settings-card-description">Ogranicza skrypty i identyfikatory reklamowe</div></div><input type="checkbox" data-preference="tracking" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Blokuj wyskakujące okna</div><div class="settings-card-description">Nie pozwalaj stronom otwierać nowych okien bez zgody</div></div><input type="checkbox" data-preference="popups" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Nie zapisuj historii</div><div class="settings-card-description">Historia nie zostanie zapisana na tym urządzeniu</div></div><input type="checkbox" data-preference="privateHistory" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Usuwaj dane przy zamknięciu</div><div class="settings-card-description">Czyść pliki cookies i dane sesji po zamknięciu</div></div><input type="checkbox" data-preference="clearOnExit" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Zezwalaj na cookies stron trzecich</div><div class="settings-card-description">Może być wymagane przez strony logowania</div></div><input type="checkbox" data-preference="thirdPartyCookies" /></div>
    `;
    bindPreferenceControls();
  } else if (page === "accessibility") {
    settingsTitle.textContent = "Dostępność";
    settingsContent.innerHTML = `
      <div class="settings-card">
        <div class="settings-card-row"><div><div class="settings-card-title">Rozmiar czcionki stron</div><div class="settings-card-description">Domyślny rozmiar tekstu w przeglądanych stronach</div></div><select class="settings-select" data-preference="pageFontSize"><option value="standard">Standardowy</option><option value="large">Duży</option><option value="very-large">Bardzo duży</option></select></div>
      </div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Zwiększony kontrast</div><div class="settings-card-description">Silniejsze obramowania i wyraźniejsze teksty</div></div><input type="checkbox" data-preference="highContrast" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Wymuszaj większy obszar przycisków</div><div class="settings-card-description">Zwiększa łatwość klikania elementów</div></div><input type="checkbox" data-preference="largeTargets" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Redukuj animacje</div><div class="settings-card-description">Wyłącza ruchome efekty interfejsu</div></div><input type="checkbox" data-preference="reduceMotion" /></div>
    `;
    bindPreferenceControls();
  } else if (page === "system") {
    settingsTitle.textContent = "System";
    settingsContent.innerHTML = `
      <div class="settings-card">
        <div class="settings-card-row"><div><div class="settings-card-title">Język</div><div class="settings-card-description">Język interfejsu przeglądarki</div></div><select class="settings-select" data-preference="language"><option value="pl">Polski</option><option value="en">English</option><option value="de">Deutsch</option><option value="uk">Українська</option></select></div>
      </div>
      <div class="settings-card">
        <div class="settings-card-row"><div><div class="settings-card-title">Region</div><div class="settings-card-description">Formaty i sugestie lokalne</div></div><select class="settings-select" data-preference="region"><option value="pl">Polska</option><option value="eu">Europa</option><option value="us">United States</option></select></div>
      </div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Uruchamiaj przy starcie systemu</div><div class="settings-card-description">Otwórz Shadow po zalogowaniu do Windows</div></div><input type="checkbox" data-preference="startupApp" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Akceleracja sprzętowa</div><div class="settings-card-description">Użyj GPU do renderowania stron i interfejsu</div></div><input type="checkbox" data-preference="hardwareAcceleration" /></div>
      <div class="settings-card settings-toggle"><div><div class="settings-card-title">Automatyczne aktualizacje</div><div class="settings-card-description">Pobieraj nowe wersje w tle; instalacja nastąpi po zamknięciu przeglądarki</div></div><input type="checkbox" data-preference="autoUpdates" /></div>
      <div class="settings-card">
        <div class="settings-card-title">Źródło aktualizacji</div>
        <div class="settings-card-description">Wymaga publicznego serwera HTTPS z plikiem latest.yml i paczką nowej wersji. Wpisy zatwierdzane w Strefie właściciela zmieniają tylko listę „Co nowego”, nie pliki programu.</div>
        <form class="update-source-form" id="update-source-form">
          <input id="update-source-url" type="url" placeholder="https://twoj-serwer/updates/" required />
          <button class="account-submit" type="submit">Zapisz i sprawdź</button>
        </form>
        <p class="update-source-status" id="update-source-status">Nie skonfigurowano serwera aktualizacji.</p>
        <button class="account-secondary" id="update-check-now">Sprawdź teraz</button>
      </div>
    `;
    bindPreferenceControls();
    const updateSource = localStorage.getItem("shadow-update-feed") || "";
    const updateSourceInput = settingsContent.querySelector("#update-source-url");
    const updateSourceStatus = settingsContent.querySelector("#update-source-status");
    updateSourceInput.value = updateSource;
    window.shadow.getUpdateSettings().then((config) => {
      if (!updateSourceInput.isConnected) return;
      if (config.url) {
        updateSourceInput.value = config.url;
        localStorage.setItem("shadow-update-feed", config.url);
      }
      if (latestUpdateStatus) {
        updateSourceStatus.textContent = latestUpdateStatus.message;
      } else if (config.embedded) {
        updateSourceStatus.textContent = "GitHub Releases jest skonfigurowany dla tej wersji aplikacji.";
      } else if (config.configured) {
        updateSourceStatus.textContent = config.enabled
          ? "Serwer aktualizacji jest skonfigurowany."
          : "Serwer jest skonfigurowany, ale automatyczne aktualizacje są wyłączone.";
      } else {
        updateSourceStatus.textContent = "Nie skonfigurowano serwera aktualizacji. Wpisy w Strefie właściciela nie aktualizują programu.";
      }
    }, (error) => {
      if (updateSourceStatus.isConnected) updateSourceStatus.textContent = `Nie udało się odczytać ustawień aktualizacji: ${error.message}`;
    });
    settingsContent.querySelector("#update-source-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const url = settingsContent.querySelector("#update-source-url").value.trim();
      const status = settingsContent.querySelector("#update-source-status");
      status.textContent = "Konfiguruję automatyczne aktualizacje…";
      const result = await window.shadow.setUpdateFeed(url);
      if (!result.success) {
        status.textContent = result.message;
        return;
      }
      localStorage.setItem("shadow-update-feed", url);
      status.textContent = "Serwer zapisany. Nowe wersje będą pobierane automatycznie.";
    });
    settingsContent.querySelector("#update-check-now").addEventListener("click", () => {
      window.shadow.checkForUpdates();
      const status = settingsContent.querySelector("#update-source-status");
      status.textContent = "Sprawdzam dostępność aktualizacji…";
    });
  } else if (page === "owner") {
    closeAccountPanel();
    openOwnerPage();
  } else if (page === "extensions") {
    settingsTitle.textContent = "Rozszerzenia";
    renderExtensions();
  }
}

function getExtensions() {
  try {
    return JSON.parse(localStorage.getItem("shadow-extensions")) || [];
  } catch (_) {
    return [];
  }
}

function saveExtensions(extensions) {
  localStorage.setItem("shadow-extensions", JSON.stringify(extensions));
}

function renderExtensions() {
  const extensions = getExtensions();
  const adBlockEnabled = localStorage.getItem("shadow-adblock") !== "disabled";
  settingsContent.innerHTML = `
    <div class="settings-card">
      <div class="settings-card-row">
        <div>
          <div class="settings-card-title">Shadow AdBlock</div>
          <div class="settings-card-description">${adBlockEnabled ? "Blokuje reklamy i popularne skrypty śledzące" : "Rozszerzenie jest wyłączone"}</div>
        </div>
        <button class="account-secondary" id="adblock-toggle" style="width:auto;padding:0 14px">${adBlockEnabled ? "Wyłącz" : "Włącz"}</button>
      </div>
    </div>
    <div class="settings-card">
      <div class="settings-card-title">Zarządzanie rozszerzeniami</div>
      <div class="settings-card-description">Dodaj własne rozszerzenie lokalne do przeglądarki.</div>
      <form class="account-form" id="extension-form" style="margin-top:14px">
        <label>Nazwa rozszerzenia<input id="extension-name" type="text" required /></label>
        <button class="account-submit" type="submit">Dodaj rozszerzenie</button>
      </form>
    </div>
    <div id="extension-list"></div>
  `;

  const extensionList = settingsContent.querySelector("#extension-list");
  settingsContent.querySelector("#adblock-toggle").addEventListener("click", async (event) => {
    const enabled = localStorage.getItem("shadow-adblock") === "disabled";
    localStorage.setItem("shadow-adblock", enabled ? "enabled" : "disabled");
    if (window.shadow?.setAdBlocker) {
      await window.shadow.setAdBlocker(enabled);
    }
    renderExtensions();
  });
  if (!extensions.length) {
    extensionList.innerHTML = `<div class="settings-card"><div class="settings-card-description">Brak zainstalowanych rozszerzeń.</div></div>`;
  } else {
    extensionList.innerHTML = extensions.map((extension) => `
      <div class="settings-card">
        <div class="settings-card-row">
          <div><div class="settings-card-title">${extension.name}</div><div class="settings-card-description">${extension.enabled ? "Aktywne" : "Wyłączone"}</div></div>
          <button class="account-secondary extension-toggle" data-extension-id="${extension.id}" style="width:auto;padding:0 14px">${extension.enabled ? "Wyłącz" : "Włącz"}</button>
        </div>
      </div>
    `).join("");

    extensionList.querySelectorAll(".extension-toggle").forEach((button) => {
      button.addEventListener("click", () => {
        const next = getExtensions().map((extension) =>
          extension.id === button.dataset.extensionId ? { ...extension, enabled: !extension.enabled } : extension
        );
        saveExtensions(next);
        renderExtensions();
      });
    });
  }

  settingsContent.querySelector("#extension-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = settingsContent.querySelector("#extension-name").value.trim();
    if (!name) return;
    const next = [...getExtensions(), { id: crypto.randomUUID(), name, enabled: true }];
    saveExtensions(next);
    renderExtensions();
  });
}

function closeBrowserMenu() {
  browserMenuStrip.classList.remove("open");
  browserMenuStrip.setAttribute("aria-hidden", "true");
  menuDimmer.classList.remove("open");
  menuDimmer.setAttribute("aria-hidden", "true");
}

function updateMenuAccount() {
  const account = getAccount();
  const signedIn = account && getSessionEmail() === account.email;
  document.querySelector("#menu-account-avatar").textContent = signedIn
    ? account.name.trim().charAt(0).toUpperCase()
    : "S";
  document.querySelector("#menu-account-name").textContent = signedIn ? account.name : "Konto lokalne";
  document.querySelector("#menu-account-status").textContent = signedIn
    ? account.email
    : "Zarządzaj profilem Shadow";
}

function updateMenuZoomLabel() {
  const label = document.querySelector("#menu-zoom-value");
  if (label) label.textContent = `${Math.round(currentZoom * 100)}%`;
}

function changeZoom(amount) {
  currentZoom = Math.min(2, Math.max(0.5, Math.round((currentZoom + amount) * 100) / 100));
  const state = tabStates.get(activeTabId);
  if (state) state.zoom = currentZoom;
  const webview = browserView.querySelector("webview");
  if (webview) webview.setZoomFactor(currentZoom);
  updateMenuZoomLabel();
}

menuButton.addEventListener("click", (event) => {
  event.stopPropagation();
  const shouldOpen = !browserMenuStrip.classList.contains("open");
  browserMenuStrip.classList.toggle("open", shouldOpen);
  browserMenuStrip.setAttribute("aria-hidden", String(!shouldOpen));
  menuDimmer.classList.toggle("open", shouldOpen);
  menuDimmer.setAttribute("aria-hidden", String(!shouldOpen));
  if (shouldOpen) {
    updateMenuAccount();
    updateMenuZoomLabel();
  }
  closeAccountPanel();
});

browserMenuStrip.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-menu-action]");
  if (!button) return;
  event.stopPropagation();
  const action = button.dataset.menuAction;
  closeBrowserMenu();

  if (action === "new-tab") {
    createTab({ incognito: isIncognitoWindow });
  } else if (action === "new-window") {
    await window.shadow.openWindow(false);
  } else if (action === "incognito") {
    if (isIncognitoWindow) createTab({ incognito: true });
    else await window.shadow.openWindow(true);
  } else if (action === "account") {
    settingsOverlay.classList.add("open");
    settingsOverlay.setAttribute("aria-hidden", "false");
    setSettingsPage("account");
  } else if (action === "history" || action === "downloads" || action === "bookmarks") {
    openSidePanel(action);
  } else if (action === "passwords") {
    settingsOverlay.classList.add("open");
    settingsOverlay.setAttribute("aria-hidden", "false");
    setSettingsPage("privacy");
  } else if (action === "extensions") {
    settingsOverlay.classList.add("open");
    settingsOverlay.setAttribute("aria-hidden", "false");
    setSettingsPage("extensions");
  } else if (action === "clear-data") {
    if (window.confirm("Usunąć historię, zakładki, pliki cookie i dane witryn?")) {
      localStorage.removeItem("shadow-history");
      localStorage.removeItem("shadow-bookmarks");
      await window.shadow.clearBrowsingData(isIncognitoWindow);
    }
  } else if (action === "print") {
    const webview = browserView.querySelector("webview");
    if (webview) webview.print();
  } else if (action === "find") {
    const webview = browserView.querySelector("webview");
    const query = window.prompt("Znajdź na stronie:");
    if (webview && query) webview.findInPage(query);
  } else if (action === "copy-link") {
    if (address.value.trim()) await window.shadow.copyText(address.value.trim());
  } else if (action === "owner") {
    openOwnerPage();
  } else if (action === "settings") {
    settingsOverlay.classList.add("open");
    settingsOverlay.setAttribute("aria-hidden", "false");
    setSettingsPage("general");
  } else if (action === "quit") {
    window.shadow.quit();
  }
});

document.addEventListener("click", (event) => {
  if (!browserMenuStrip.contains(event.target) && event.target !== menuButton) {
    closeBrowserMenu();
  }
});
document.querySelector("#browser-menu-close").addEventListener("click", (event) => {
  event.stopPropagation();
  closeBrowserMenu();
});
menuDimmer.addEventListener("click", closeBrowserMenu);
document.querySelector("#menu-zoom-out").addEventListener("click", () => changeZoom(-0.1));
document.querySelector("#menu-zoom-in").addEventListener("click", () => changeZoom(0.1));
document.querySelector("#menu-fullscreen").addEventListener("click", async () => {
  const fullscreen = await window.shadow.toggleFullscreen();
  document.querySelector("#menu-fullscreen").title = fullscreen ? "Wyjdź z pełnego ekranu" : "Pełny ekran";
});

/*
  Open the full settings window directly when an item is selected.
*/
settingsOverlay.addEventListener("click", (event) => {
  if (event.target === settingsOverlay) closeAccountPanel();
});

document.querySelector("#settings-close").addEventListener("click", closeAccountPanel);
settingsOverlay.querySelectorAll(".settings-nav button").forEach((button) => {
  button.addEventListener("click", () => setSettingsPage(button.dataset.settingsPage));
});

const mailButton = document.querySelector("#mail-button");
const mailPanel = document.querySelector("#mail-panel");
const mailContent = document.querySelector("#mail-content");
const mailTitle = document.querySelector("#mail-title");
const mailAddress = document.querySelector("#mail-address");
let mailFolder = "inbox";

function slugifyMailName(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^[.]+|[.]+$/g, "")
    .slice(0, 32) || "uzytkownik";
}

function getMailAddress() {
  return localStorage.getItem("shadow-mail-address");
}

function ensureMailAddress() {
  return getMailAddress();
}

function getMailMessages(folder) {
  try {
    return JSON.parse(localStorage.getItem(`shadow-mail-${folder}`)) || [];
  } catch (_) {
    return [];
  }
}

function saveMailMessage(folder, message) {
  const messages = getMailMessages(folder);
  messages.unshift(message);
  localStorage.setItem(`shadow-mail-${folder}`, JSON.stringify(messages));
}

function escapeMailText(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function closeMailPanel() {
  mailPanel.classList.remove("open");
  mailPanel.setAttribute("aria-hidden", "true");
}

function normalizeMailLocalPart(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 32);
}

function renderMailAddressControl() {
  const address = getMailAddress();
  if (address) {
    mailAddress.innerHTML = `
      <div>Twój adres:</div>
      <strong>${escapeMailText(address)}</strong>
      <button type="button" id="mail-change-address" style="display:block;margin-top:7px;border:0;background:transparent;color:#ad99ee;padding:0;cursor:pointer">Zmień adres</button>
    `;
    document.querySelector("#mail-change-address").addEventListener("click", renderMailAddressSetup);
    return;
  }

  renderMailAddressSetup();
}

function renderMailAddressSetup() {
  mailAddress.innerHTML = `
    <form class="mail-address-form" id="mail-address-form">
      <input id="mail-local-part" type="text" maxlength="32" placeholder="Twój adres" autocomplete="off" required />
      <select id="mail-domain" aria-label="Domena">
        <option value="@shadow.local">@shadow.local</option>
        <option value="@shadowmail.local">@shadowmail.local</option>
      </select>
      <button type="submit">Utwórz adres</button>
    </form>
  `;

  document.querySelector("#mail-address-form").addEventListener("submit", (event) => {
    event.preventEvent?.();
    event.preventDefault();
    const localPart = normalizeMailLocalPart(document.querySelector("#mail-local-part").value);
    if (!localPart) {
      document.querySelector("#mail-local-part").setCustomValidity("Użyj liter, cyfr, kropek, _ lub -.");
      document.querySelector("#mail-local-part").reportValidity();
      return;
    }
    document.querySelector("#mail-local-part").setCustomValidity("");
    const domain = document.querySelector("#mail-domain").value;
    localStorage.setItem("shadow-mail-address", `${localPart}${domain}`);
    renderMailAddressControl();
  });
}

function renderMailInbox() {
  const messages = getMailMessages(mailFolder);
  mailTitle.textContent = mailFolder === "sent" ? "Wysłane" : "Odebrane";

  document.querySelectorAll(".mail-nav button").forEach((button) => {
    button.classList.toggle("active", button.dataset.mailFolder === mailFolder);
  });

  if (!messages.length) {
    mailContent.innerHTML = `
      <div class="mail-empty">
        <div>
          <div style="font-size:34px;margin-bottom:8px">✉</div>
          <strong>${mailFolder === "sent" ? "Brak wysłanych wiadomości" : "Skrzynka jest pusta"}</strong>
        </div>
      </div>
    `;
    return;
  }

  mailContent.innerHTML = messages.map((message) => `
    <article class="mail-item">
      <div class="mail-item-head">
        <strong>${escapeMailText(mailFolder === "sent" ? message.to : message.from)}</strong>
        <time>${escapeMailText(message.date)}</time>
      </div>
      <div class="mail-item-subject">${escapeMailText(message.subject)}</div>
      <div class="mail-item-body">${escapeMailText(message.body)}</div>
    </article>
  `).join("");
}

function renderMailCompose() {
  mailTitle.textContent = "Nowa wiadomość";
  const address = getMailAddress();
  if (!address) {
    mailContent.innerHTML = `
      <div class="mail-empty">
        <div>
          <strong>Najpierw utwórz swój adres e-mail</strong>
        </div>
      </div>
    `;
    renderMailAddressSetup();
    return;
  }

  mailContent.innerHTML = `
    <form class="mail-form" id="mail-form">
      <input id="mail-to" type="text" placeholder="Adresat" required />
      <input id="mail-subject" type="text" placeholder="Temat" required />
      <textarea id="mail-body" placeholder="Treść wiadomości" required></textarea>
      <button class="mail-send" type="submit">Wyślij</button>
    </form>
  `;

  document.querySelector("#mail-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const message = {
      from: ensureMailAddress(),
      to: document.querySelector("#mail-to").value.trim(),
      subject: document.querySelector("#mail-subject").value.trim(),
      body: document.querySelector("#mail-body").value.trim(),
      date: new Date().toLocaleString("pl-PL")
    };
    saveMailMessage("sent", message);
    mailFolder = "sent";
    renderMailInbox();
  });
}

mailButton.addEventListener("click", (event) => {
  event.stopPropagation();
  renderMailAddressControl();
  mailPanel.classList.add("open");
  mailPanel.setAttribute("aria-hidden", "false");
  closeAccountPanel();
  renderMailInbox();
});

const initialPreferences = getPreferences();
if (initialPreferences.fontScale) document.documentElement.dataset.fontScale = initialPreferences.fontScale;
if (initialPreferences.darkMode) document.documentElement.dataset.theme = initialPreferences.darkMode;
document.body.classList.toggle("compact-tabs", initialPreferences.compactTabs === true);
document.body.classList.toggle("high-contrast", initialPreferences.highContrast === true);
document.body.classList.toggle("large-targets", initialPreferences.largeTargets === true);
document.body.classList.toggle("reduce-motion", initialPreferences.reduceMotion === true);

if (window.shadow?.setAdBlocker) {
  window.shadow.setAdBlocker(localStorage.getItem("shadow-adblock") !== "disabled");
}
if (window.shadow?.onUpdateStatus) {
  window.shadow.onUpdateStatus((status) => {
    latestUpdateStatus = status;
    const statusText = document.querySelector("#update-source-status");
    if (statusText) statusText.textContent = status.message;
  });
}

document.querySelector("#mail-close").addEventListener("click", closeMailPanel);
document.querySelector("#mail-compose").addEventListener("click", renderMailCompose);
document.querySelectorAll(".mail-nav button").forEach((button) => {
  button.addEventListener("click", () => {
    mailFolder = button.dataset.mailFolder;
    renderMailInbox();
  });
});

const themeEditButton = document.querySelector("#theme-edit-button");
const themeEditor = document.querySelector("#theme-editor");
const themeUpload = document.querySelector("#theme-upload");
const themeBlur = document.querySelector("#theme-blur");
const themeDarkness = document.querySelector("#theme-darkness");
const themeBlurValue = document.querySelector("#theme-blur-value");
const themeDarknessValue = document.querySelector("#theme-darkness-value");

function getThemePreferences() {
  try {
    return JSON.parse(localStorage.getItem("shadow-start-theme")) || {};
  } catch (_) {
    return {};
  }
}

function applyStartTheme() {
  const theme = getThemePreferences();
  if (theme.image) {
    browserView.classList.add("custom-theme");
    browserView.style.backgroundImage = `url("${theme.image}")`;
  } else {
    browserView.classList.remove("custom-theme");
    browserView.style.backgroundImage = "";
  }
  browserView.style.setProperty("--theme-blur", `${theme.blur || 0}px`);
  browserView.style.setProperty("--theme-darkness", (theme.darkness ?? 20) / 100);
}

function saveThemePreferences(patch) {
  const theme = { ...getThemePreferences(), ...patch };
  localStorage.setItem("shadow-start-theme", JSON.stringify(theme));
  applyStartTheme();
}

function resizeThemeImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        const maxWidth = 1920;
        const scale = Math.min(1, maxWidth / image.width);
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      image.onerror = reject;
      image.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

themeEditButton.addEventListener("click", (event) => {
  event.stopPropagation();
  const theme = getThemePreferences();
  themeBlur.value = theme.blur || 0;
  themeDarkness.value = theme.darkness ?? 20;
  themeBlurValue.textContent = `${themeBlur.value} px`;
  themeDarknessValue.textContent = `${themeDarkness.value}%`;
  themeEditor.classList.toggle("open");
  themeEditor.setAttribute("aria-hidden", String(!themeEditor.classList.contains("open")));
});

document.querySelector("#theme-editor-close").addEventListener("click", () => {
  themeEditor.classList.remove("open");
  themeEditor.setAttribute("aria-hidden", "true");
});

themeUpload.addEventListener("change", async () => {
  const file = themeUpload.files[0];
  if (!file) return;
  try {
    const image = await resizeThemeImage(file);
    saveThemePreferences({ image });
  } catch (_) {
    themeUpload.value = "";
  }
});

themeBlur.addEventListener("input", () => {
  themeBlurValue.textContent = `${themeBlur.value} px`;
  saveThemePreferences({ blur: Number(themeBlur.value) });
});

themeDarkness.addEventListener("input", () => {
  themeDarknessValue.textContent = `${themeDarkness.value}%`;
  saveThemePreferences({ darkness: Number(themeDarkness.value) });
});

document.querySelector("#theme-reset").addEventListener("click", () => {
  localStorage.removeItem("shadow-start-theme");
  themeBlur.value = 0;
  themeDarkness.value = 20;
  themeBlurValue.textContent = "0 px";
  themeDarknessValue.textContent = "20%";
  applyStartTheme();
});

applyStartTheme();
