/* Messages on an order, in a drawer. The server decides who may read and write each thread:
   builders and pilots only ever talk to SPIM; the SPIM team sees both threads in two tabs.
   Pages put chatButton(id) on an order card and call startChat(role). */
const chatButton = id => `<button class="btn chat-btn" type="button" data-chat="${id}" aria-haspopup="dialog">Messages<span class="chat-n" data-chat-n="${id}"></span></button>`;

function startChat(role) {
  const admin = role === "admin", EVERY = 4000, BADGES = 15000;
  const d = document.createElement("dialog");
  d.className = "drawer chat"; d.id = "chat"; d.setAttribute("aria-labelledby", "chat-h");
  d.innerHTML = `<div class="dlg-head chat-head"><div><h2 id="chat-h">Messages</h2><p class="chat-sub"></p></div><button class="btn x" type="button" data-close aria-label="Close">${icon("close")}</button></div>
    ${admin ? `<div class="chat-tabs" role="group" aria-label="Who you are writing to"><button type="button" data-tab="builder">Builder<span class="chat-n"></span></button><button type="button" data-tab="pilot">Pilot<span class="chat-n"></span></button></div>` : ""}
    <div class="chat-body"><div class="chat-log" role="log" aria-label="Messages" tabindex="0"></div><button class="chat-jump btn" type="button" hidden>New messages ↓</button></div>
    <p class="chat-problem" role="alert"></p>
    <form class="chat-form">
      <label class="sr-only" for="chat-i">Your message</label>
      <textarea id="chat-i" rows="2" maxlength="1000" placeholder="Write a message" enterkeyhint="send"></textarea>
      <button class="btn primary" type="submit">Send</button>
      <p class="chat-hint"><span>Enter to send · Shift+Enter for a new line</span><span class="chat-left"></span></p>
    </form>`;
  document.body.appendChild(d);
  const log = $(".chat-log", d), box = $("textarea", d), send = $("button[type=submit]", d), form = $("form", d), jump = $(".chat-jump", d), problem = $(".chat-problem", d);
  const drafts = new Map(), sending = new Set(), errors = new Map();
  let order = 0, thread = "builder", turn = 0, timer = 0, data = null, shown = [], gone = false, unread = [];
  const marked = new Map(); // newest message already reported as read, per thread
  const key = () => order + ":" + thread;
  const loggedOut = e => { if (e.status === 401) { location.replace("login.html"); return true; } };

  /* unread badges on the cards and tabs */
  const count = (id, t) => unread.reduce((n, u) => n + (u.request_id === id && (!t || u.thread === t) ? u.n : 0), 0);
  function badge(el, n, about) {
    const text = n ? String(n > 99 ? "99+" : n) : "";
    if (el.textContent !== text) { el.textContent = text; if (n) el.setAttribute("aria-label", `${n} unread${about}`); else el.removeAttribute("aria-label"); }
  }
  function paint() {
    $$("[data-chat-n]").forEach(el => badge(el, count(+el.dataset.chatN), ""));
    $$("[data-tab]", d).forEach(b => badge($(".chat-n", b), count(order, b.dataset.tab), " from the " + b.dataset.tab));
  }
  let asked = 0;
  async function refreshBadges() {
    const mine = ++asked;
    try { const list = await api("messages/unread"); if (mine === asked) { unread = list; paint(); } }
    catch (e) { loggedOut(e); } // the badges keep what they had
  }
  // cards are redrawn by the pages; give each new one its number
  new MutationObserver(paint).observe($("main"), { childList: true, subtree: true });

  /* the thread */
  const when = s => {
    const t = new Date(s.replace(" ", "T") + "Z"), sameDay = t.toDateString() === new Date().toDateString();
    return sameDay ? t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : t.toLocaleString([], { day: "numeric", month: "short", ...(t.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }), hour: "numeric", minute: "2-digit" });
  };
  const bubble = m => `<div class="chat-msg${m.mine ? " mine" : ""}" data-id="${m.id}"><p class="chat-meta"><b>${esc(admin ? m.from : m.mine ? "You" : m.from)}</b> <time datetime="${esc(m.created.replace(" ", "T"))}Z">${esc(when(m.created))}</time></p><p class="chat-text">${esc(m.body)}</p></div>`;
  const note = (title, text, retry) => `<div class="chat-empty"><b>${esc(title)}</b><span>${esc(text)}</span>${retry ? `<button class="btn" type="button" data-retry>Try again</button>` : ""}</div>`;
  const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const toEnd = () => { log.scrollTop = log.scrollHeight; jump.hidden = true; };
  const noPilot = () => admin && thread === "pilot" && data && !data.pilot_id;

  function controls() {
    const busy = sending.has(key());
    box.readOnly = busy;
    box.disabled = gone || noPilot();
    send.disabled = busy || gone || !data || noPilot() || !box.value.trim();
    send.textContent = busy ? "Sending…" : "Send";
    const left = 1000 - box.value.length;
    $(".chat-left", d).textContent = left <= 200 ? `${left} left` : "";
    problem.textContent = errors.get(key()) || "";
  }
  function heading() {
    const sub = !admin ? "Between you and SPIM" : !data ? "" : thread === "builder" ? `With ${data.builder || "the builder"} (builder). The pilot can't see this.`
      : data.pilot ? `With ${data.pilot} (pilot). The builder can't see this.` : "No pilot is on this order.";
    $(".chat-sub", d).textContent = sub;
    $$("[data-tab]", d).forEach(b => b.setAttribute("aria-pressed", b.dataset.tab === thread));
  }
  function draw(next) {
    const first = !data, stick = first || atEnd();
    if (!first && admin && thread === "pilot" && box.value.trim() && data.pilot_id !== next.pilot_id) errors.set(key(), "The pilot on this order has changed. Check your message before sending.");
    data = next; heading();
    const ids = next.messages.map(m => m.id);
    // only add what is new where possible, so a text selection and the reading place stay put
    const grew = !first && shown.length && ids.length >= shown.length && shown.every((id, i) => ids[i] === id);
    if (grew) {
      if (ids.length > shown.length) {
        log.insertAdjacentHTML("beforeend", next.messages.slice(shown.length).map(bubble).join(""));
        log._html = null;
        if (stick) toEnd(); else jump.hidden = false;
      }
    } else if (first || ids.join() !== shown.join() || !ids.length) {
      const from = log.scrollHeight - log.scrollTop;
      const html = ids.length ? (next.more ? `<p class="chat-older">Showing the latest 200 messages</p>` : "") + next.messages.map(bubble).join("")
        : noPilot() ? note("No pilot yet", "You can write here once a pilot is on this order.")
          : note("No messages yet", admin ? "Write the first one." : "Ask SPIM anything about this order.");
      if (log._html !== html) { log._html = html; log.innerHTML = html; if (stick) toEnd(); else log.scrollTop = log.scrollHeight - from; }
    }
    shown = ids;
    if (!ids.length || atEnd()) jump.hidden = true;
    controls(); read();
  }
  // tell the server what has been seen: only when the end of the thread is on screen
  async function read() {
    const last = shown[shown.length - 1], k = key(), id = order, t = thread;
    if (!last || !d.open || document.hidden || !atEnd() || (marked.get(k) || 0) >= last) return;
    marked.set(k, last);
    try {
      await api(`messages/${id}/read`, { thread: t, last });
      await refreshBadges();
      if (typeof drawAlerts === "function") drawAlerts();
    } catch (e) { marked.delete(k); loggedOut(e); }
  }
  async function load() {
    clearTimeout(timer);
    if (!d.open || document.hidden || gone) return;
    const mine = ++turn, id = order, t = thread;
    try {
      const next = await api(`messages/${id}?thread=${t}`);
      if (mine !== turn || !d.open) return;
      $(".chat-hint", d).classList.remove("offline");
      draw(next);
    } catch (e) {
      if (mine !== turn || !d.open || loggedOut(e)) return;
      if (e.status === 404 || e.status === 403) {
        gone = true; data = null; shown = [];
        log.innerHTML = log._html = note("You can't open this conversation", "This order is no longer yours. Close this and check your orders.");
        controls(); return;
      }
      if (!data) { log.innerHTML = log._html = note("Could not load messages", e.message, true); controls(); }
      else $(".chat-hint", d).classList.add("offline"); // keep what is on screen and try again
    }
    if (mine === turn) timer = setTimeout(load, EVERY);
  }
  function show(t) {
    thread = t; data = null; shown = []; gone = false; turn++;
    jump.hidden = true; $(".chat-hint", d).classList.remove("offline");
    log.innerHTML = log._html = `<div class="chat-empty"><span>Loading…</span></div>`;
    box.value = drafts.get(key()) || "";
    heading(); controls(); paint(); load();
  }
  function open(id, title) {
    order = id;
    $("#chat-h", d).textContent = title || "R-" + id;
    if (!d.open) d.showModal();
    show(!admin ? role : !count(id, "builder") && count(id, "pilot") ? "pilot" : "builder");
    if (!box.disabled && matchMedia("(pointer:fine)").matches) box.focus();
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const k = key(), id = order, t = thread, text = box.value.trim();
    if (!text || sending.has(k) || !data || gone || noPilot()) return;
    sending.add(k); errors.delete(k); drafts.set(k, box.value); controls();
    try {
      await api(`messages/${id}`, { thread: t, body: text, ...(admin && t === "pilot" ? { to: data.pilot_id } : {}) });
      drafts.delete(k); sending.delete(k);
      if (key() === k) { box.value = ""; controls(); if (d.open) { toEnd(); await load(); toEnd(); read(); } }
    } catch (x) {
      sending.delete(k);
      if (loggedOut(x)) return;
      errors.set(k, "Not sent. " + x.message);
      if (d.open && key() === k) { controls(); if (x.status === 409 || x.status === 404) load(); }
      else toast(`R-${id}: message not sent. Open Messages to try again.`);
    }
  });
  box.addEventListener("input", () => { drafts.set(key(), box.value); errors.delete(key()); controls(); });
  box.addEventListener("keydown", e => {
    // not while an input method is still composing a word
    if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229) return;
    e.preventDefault(); if (!e.repeat) form.requestSubmit();
  });
  log.addEventListener("scroll", () => { if (atEnd()) { jump.hidden = true; read(); } }, { passive: true });
  jump.addEventListener("click", () => { toEnd(); read(); box.focus(); });
  d.addEventListener("click", e => {
    const tab = e.target.closest("[data-tab]");
    if (tab && tab.dataset.tab !== thread) show(tab.dataset.tab);
    if (e.target.closest("[data-retry]")) show(thread);
  });
  d.addEventListener("close", () => { turn++; clearTimeout(timer); refreshBadges(); });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-chat]"); if (!b) return;
    open(+b.dataset.chat, b.closest(".order")?.querySelector("h3")?.textContent);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return clearTimeout(timer);
    refreshBadges(); if (d.open) load();
  });
  refreshBadges();
  setInterval(() => { if (!document.hidden) refreshBadges(); }, BADGES);
}
