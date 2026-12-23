const lock = document.querySelector("#lock");
const panel = document.querySelector("#panel");
const lockForm = document.querySelector("#lock-form");
const pin = document.querySelector("#pin");
const pinRepeat = document.querySelector("#pin-repeat");
const lockError = document.querySelector("#lock-error");
let unlocked = false;

function getStore() {
  try { return JSON.parse(localStorage.getItem("shadow-owner-store")) || {}; }
  catch (_) { return {}; }
}

function saveStore(store) {
  localStorage.setItem("shadow-owner-store", JSON.stringify(store));
}

function getProposals() {
  try { return JSON.parse(localStorage.getItem("shadow-owner-proposals")) || []; }
  catch (_) { return []; }
}

function saveProposals(proposals) {
  localStorage.setItem("shadow-owner-proposals", JSON.stringify(proposals));
}

async function hashPin(value, salt) {
  const bytes = new TextEncoder().encode(`${salt}:${value}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function ensureWelcomeProposal() {
  let proposals = getProposals();
  if (!proposals.length) {
    proposals = [{
      id: "welcome-owner",
      title: "Twoja prywatna strona jest gotowa",
      description: "Tę stronę wykorzystamy do aktualizacji i nowych zadań. Będziesz miał możliwość zatwierdzić lub odrzucić każdą propozycję.",
      status: "approved",
      createdAt: new Date().toISOString()
    }];
    saveProposals(proposals);
  }
  return proposals;
}

function renderProposals() {
  const proposals = ensureWelcomeProposal();
  const pending = proposals.filter((item) => item.status === "pending").length;
  document.querySelector("#pending-count").textContent = `${pending} oczekujących`;

  document.querySelector("#proposal-list").innerHTML = proposals.slice().reverse().map((proposal) => `
    <article class="proposal ${proposal.status}">
      <div class="proposal-head">
        <div class="proposal-title">${escapeHtml(proposal.title)}</div>
        <div class="proposal-status">${proposal.status === "approved" ? "Zatwierdzono" : proposal.status === "rejected" ? "Odrzucono" : "Oczekuje"}</div>
      </div>
      <p>${escapeHtml(proposal.description)}</p>
      ${proposal.status === "pending" ? `
        <div class="actions">
          <button class="approve" data-action="approve" data-id="${proposal.id}">Zatwierdź</button>
          <button class="reject" data-action="reject" data-id="${proposal.id}">Odrzuć</button>
        </div>
      ` : ""}
    </article>
  `).join("");

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const proposalsNow = getProposals();
      const proposal = proposalsNow.find((item) => item.id === button.dataset.id);
      if (!proposal || proposal.status !== "pending") return;
      proposal.status = button.dataset.action === "approve" ? "approved" : "rejected";
      proposal.confirmedAt = new Date().toISOString();
      if (proposal.status === "approved") publishApprovedUpdate(proposal);
      saveProposals(proposalsNow);
      renderProposals();
    });
  });
  renderChangelog();
}

function getChangelog() {
  try {
    const entries = JSON.parse(localStorage.getItem("shadow-owner-changelog") || "[]");
    return Array.isArray(entries) ? entries : [];
  }
  catch (_) { return []; }
}

function saveChangelog(entries) {
  localStorage.setItem("shadow-owner-changelog", JSON.stringify(entries));
}

function formatDateTime(iso) {
  const date = new Date(iso);
  return date.toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderChangelog() {
  const entries = getChangelog();
  const list = document.querySelector("#changelog-list");
  const meta = document.querySelector("#changelog-meta");

  if (!entries.length) {
    meta.textContent = "Brak wpisów";
    list.innerHTML = "";
    return;
  }

  meta.textContent = `Ostatnia aktualizacja: ${formatDateTime(entries[0].date)}`;
  list.innerHTML = entries.slice(0, 3).map((entry) => `
    <div class="changelog-entry">
      <time>${formatDateTime(entry.date)}</time>
      <div>${escapeHtml(entry.summary)}</div>
    </div>
  `).join("");
}

function publishApprovedUpdate(proposal) {
  const changelog = getChangelog();
  changelog.unshift({
    date: proposal.confirmedAt,
    summary: [proposal.title, proposal.description].filter(Boolean).join(" — ")
  });
  saveChangelog(changelog.slice(0, 20));
}

window.shadowOwner = {
  addProposal(title, description) {
    const proposals = getProposals();
    proposals.push({
      id: `proposal-${Date.now()}`,
      title: String(title),
      description: String(description),
      status: "pending",
      createdAt: new Date().toISOString()
    });
    saveProposals(proposals);
    renderProposals();
  }
};

function showLockedStore() {
  lock.hidden = false;
  panel.hidden = true;
  const store = getStore();
  if (!store.pinHash) {
    document.querySelector("#lock-title").textContent = "Utwórz PIN";
    document.querySelector("#lock-description").textContent = "Zabezpiecz swoją prywatną stronę aktualizacji.";
    pinRepeat.hidden = false;
    document.querySelector("#lock-submit").textContent = "Zabezpiecz stronę";
  } else {
    document.querySelector("#lock-title").textContent = "Odblokuj stronę";
    document.querySelector("#lock-description").textContent = "Wpisz PIN, aby zobaczyć aktualizacje.";
    pinRepeat.hidden = true;
    document.querySelector("#lock-submit").textContent = "Odblokuj";
  }
}

lockForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const store = getStore();

  if (!store.pinHash) {
    if (pin.value !== pinRepeat.value) {
      lockError.textContent = "PIN-y nie są takie same.";
      return;
    }
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const salt = Array.from(saltBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    saveStore({ pinHash: await hashPin(pin.value, salt), pinSalt: salt });
    unlocked = true;
  } else {
    const hash = await hashPin(pin.value, store.pinSalt);
    if (hash !== store.pinHash) {
      lockError.textContent = "Nieprawidłowy PIN.";
      return;
    }
    unlocked = true;
  }

  lock.hidden = true;
  panel.hidden = false;
  renderProposals();
});

document.querySelector("#release-composer").addEventListener("submit", (event) => {
  event.preventEvent?.();
  event.preventDefault();
  const title = document.querySelector("#release-title").value.trim();
  const added = document.querySelector("#release-added").value.trim();
  const changed = document.querySelector("#release-changed").value.trim();
  const fixed = document.querySelector("#release-fixed").value.trim();
  if (!title) return;

  const sections = [];
  if (added) sections.push(`Dodano: ${added}`);
  if (changed) sections.push(`Zmieniono: ${changed}`);
  if (fixed) sections.push(`Naprawiono: ${fixed}`);
  const description = sections.join("\n");
  const date = new Date().toISOString();

  const proposals = getProposals();
  proposals.push({
    id: `update-${Date.now()}`,
    title,
    description,
    status: "pending",
    createdAt: date
  });
  saveProposals(proposals);

  document.querySelector("#release-composer").reset();
  renderProposals();
});

showLockedStore();
