/* Home page showcase: simulated coverage map, walkthrough stepper and sample order tracking.
   Everything here is made-up sample content; nothing is fetched or sent. */
(function () {
  const $ = s => document.querySelector(s);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* calls back with true while the element is on screen and the tab is visible */
  function whileSeen(el, cb) {
    let seen = !window.IntersectionObserver;
    const tell = () => cb(seen && !document.hidden);
    if (window.IntersectionObserver) new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; tell(); }, { threshold: .15 }).observe(el);
    document.addEventListener("visibilitychange", tell);
    tell();
  }

  /* ---------- simulated map ---------- */
  function simulation() {
    const svg = $("#sim"); if (!svg) return;
    const NS = "http://www.w3.org/2000/svg";
    const el = (tag, attrs, parent = svg) => {
      const e = document.createElementNS(NS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      return parent.appendChild(e);
    };
    el("path", { class: "s-water", d: "M620 500C640 430 700 420 720 370C740 330 790 330 800 320V500Z" });
    [[24,22,92,52],[126,22,58,52],[24,84,160,40],[232,20,70,80],[312,20,96,44],[470,24,76,66],[556,24,40,66],[640,20,130,52],
     [24,196,70,60],[104,196,82,34],[232,190,60,40],[470,196,110,44],[668,190,104,60],[24,300,96,50],[132,300,54,86],
     [232,360,120,44],[232,414,70,62],[470,330,60,70],[540,330,56,34],[470,424,130,52],[24,420,150,56],[668,270,80,40]]
      .forEach(([x, y, width, height]) => el("rect", { class: "s-block", x, y, width, height, rx: 4 }));

    const roads = [
      { name: "Sample Road A", d: "M0 150H210", was: "recent" },
      { name: "Sample Road B", d: "M210 150H440", was: "old", fly: true },
      { name: "Sample Road C", d: "M440 150H630Q660 150 690 130L800 110", was: "none", fly: true },
      { name: "Sample Road D", d: "M210 0V150", was: "old" },
      { name: "Sample Road E", d: "M210 150V280Q210 320 250 322H440", was: "none", fly: true },
      { name: "Sample Road F", d: "M440 0V322", was: "recent" },
      { name: "Sample Road G", d: "M440 322V500", was: "none" },
      { name: "Sample Road H", d: "M440 322C520 300 560 270 640 280S740 250 800 240", was: "old" },
      { name: "Sample Road J", d: "M0 280C80 280 120 280 210 280", was: "none" }
    ];
    /* sites are boxes [x, y, w, h]; flown ones get a back-and-forth sweep */
    const sites = [
      { name: "Site 01", box: [262, 188, 140, 96], was: "none", fly: true },
      { name: "Site 02", box: [478, 80, 118, 32], was: "recent" },
      { name: "Site 03", box: [600, 180, 56, 76], was: "old" },
      { name: "Site 04", box: [46, 368, 120, 42], was: "none" },
      { name: "Site 05", box: [480, 372, 120, 40], was: "none", fly: true }
    ];

    roads.forEach(r => el("path", { class: "road", d: r.d }));
    roads.forEach(r => {
      r.base = el("path", { class: "st st-" + r.was, d: r.d });
      if (r.was === "recent") el("path", { class: "swath", d: r.d });
      if (r.fly) { r.swath = el("path", { class: "swath", d: r.d }); r.line = el("path", { class: "st st-recent", d: r.d }); }
    });
    sites.forEach(s => {
      const [x, y, w, h] = s.box;
      s.shape = el("rect", { class: "site-shape " + (s.was === "none" ? "" : s.was), x, y, width: w, height: h, rx: 6 });
      if (s.fly) {
        let d = `M${x + 12} ${y + 12}`;
        for (let row = 0, yy = y + 12; yy <= y + h - 10; row++, yy += 18) d += `${row ? "V" + yy : ""}H${row % 2 ? x + 12 : x + w - 12}`;
        s.line = el("path", { class: "sweep", d, "stroke-width": 16 });
      }
      el("text", { x: x + w / 2, y: y + h + 20, "text-anchor": "middle" }).textContent = s.name;
    });
    [["Sample Road A", 60, 138], ["Sample Road C", 664, 172], ["Sample Road E", 250, 346], ["Sample Road H", 690, 232]]
      .forEach(([t, x, y]) => el("text", { x, y }).textContent = t);

    const ferry = el("line", { class: "ferry" });
    const drone = el("g", {});
    el("circle", { class: "d-ring", r: 30 }, drone);
    el("path", { class: "d-arm", d: "M-10-10L10 10M10-10L-10 10" }, drone);
    [[-11, -11], [11, -11], [-11, 11], [11, 11]].forEach(([cx, cy]) => el("circle", { class: "d-body", cx, cy, r: 5.5 }, drone));
    el("circle", { class: "d-body", r: 5 }, drone);

    /* the flight: ferry to the start of each job, then fly it */
    const jobs = [roads[1], roads[2], sites[0], roads[4], sites[4]];
    jobs.forEach(j => {
      j.len = j.line.getTotalLength();
      [j.line, j.swath].forEach(p => p && (p.style.strokeDasharray = `${j.len} ${j.len + 60}`));
    });
    const legs = [];
    let at = { x: 40, y: 40 };
    jobs.forEach(j => {
      const to = j.line.getPointAtLength(0);
      legs.push({ job: j, ferry: true, from: at, to, t: Math.max(.6, Math.hypot(to.x - at.x, to.y - at.y) / 190) });
      legs.push({ job: j, t: j.len / 95 });
      at = j.line.getPointAtLength(j.len);
    });
    const HOLD = 4, total = legs.reduce((n, l) => n + l.t, 0) + HOLD;

    const feed = $("#feed");
    function say(text, colour) {
      const li = document.createElement("li");
      li.textContent = text;
      if (colour) li.style.setProperty("--c", colour);
      feed.prepend(li);
      while (feed.children.length > 8) feed.lastChild.remove();
    }
    const allLen = roads.reduce((n, r) => n + r.base.getTotalLength(), 0);
    const wasLen = roads.filter(r => r.was === "recent").reduce((n, r) => n + r.base.getTotalLength(), 0);
    $("#k-sites").textContent = sites.length;

    function progress(job, p) {
      const off = job.len * (1 - p);
      [job.line, job.swath].forEach(x => x && (x.style.strokeDashoffset = off, x.style.visibility = p > 0 ? "visible" : "hidden"));
      job.p = p;
      if (job.shape) job.shape.setAttribute("class", "site-shape " + (p >= 1 ? "recent" : ""));
      else job.base.style.visibility = p >= 1 ? "hidden" : "visible";
    }
    function stats() {
      const road = Math.round(100 * (wasLen + roads.filter(r => r.fly).reduce((n, r) => n + r.len * (r.p || 0), 0)) / allLen);
      const done = sites.filter(s => s.was === "recent" || s.p >= 1).length;
      $("#k-road").textContent = road; $("#m-road").style.width = road + "%";
      $("#k-site").textContent = done; $("#m-site").style.width = 100 * done / sites.length + "%";
    }

    let clock = 0, leg = -1;
    function reset() {
      jobs.forEach(j => progress(j, 0));
      feed.textContent = ""; leg = -1;
      say("Sample request received for Site 01", "var(--brand-2)");
      say("SPIM assigned the job to a sample pilot", "var(--brand-2)");
    }
    function enter(i) {
      const l = legs[i], n = l.job.name;
      if (l.ferry) say(`Drone heading to ${n}`);
      else say(`Capturing ${n}`);
    }
    const finish = l => { if (!l.ferry) { progress(l.job, 1); say(`${l.job.name} shown as recent`, "var(--cov)"); } };
    function draw(time) {
      let i = 0, t = time;
      while (i < legs.length && t >= legs[i].t) t -= legs[i++].t;
      // report every leg passed since the last frame, in order
      while (leg < Math.min(i, legs.length - 1)) { if (leg >= 0) finish(legs[leg]); enter(++leg); }
      if (i === legs.length && leg === legs.length - 1) { finish(legs[leg]); leg = legs.length; }
      const l = legs[Math.min(i, legs.length - 1)];
      let pt;
      if (i >= legs.length) pt = l.job.line.getPointAtLength(l.job.len);
      else if (l.ferry) {
        const k = t / l.t;
        pt = { x: l.from.x + (l.to.x - l.from.x) * k, y: l.from.y + (l.to.y - l.from.y) * k };
      } else { progress(l.job, t / l.t); pt = l.job.line.getPointAtLength(l.job.len * t / l.t); }
      const showFerry = i < legs.length && l.ferry;
      ferry.style.visibility = showFerry ? "visible" : "hidden";
      if (showFerry) { ferry.setAttribute("x1", pt.x); ferry.setAttribute("y1", pt.y); ferry.setAttribute("x2", l.to.x); ferry.setAttribute("y2", l.to.y); }
      drone.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
      stats();
    }

    // open on a frame part-way through, so there is something to see before (or without) motion
    reset();
    clock = legs.slice(0, 5).reduce((n, l) => n + l.t, 0) + legs[5].t * .55;
    draw(clock);

    const box = $("#console"), btn = $("#sim-toggle");
    let wanted = !calm.matches, seen = false, frame = 0, last = 0;
    function tick(now) {
      clock += Math.min(.1, (now - last) / 1000); last = now;
      if (clock >= total) { clock = 0; reset(); }
      draw(clock);
      frame = requestAnimationFrame(tick);
    }
    function run() {
      const go = wanted && seen;
      box.classList.toggle("still", !go);
      if (go && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
      if (!go && frame) { cancelAnimationFrame(frame); frame = 0; }
      btn.textContent = wanted ? "Pause" : "Play";
      btn.setAttribute("aria-label", (wanted ? "Pause" : "Play") + " the sample animation");
      btn.removeAttribute("aria-pressed");
    }
    btn.hidden = false;
    btn.addEventListener("click", () => { wanted = !wanted; run(); });
    calm.addEventListener && calm.addEventListener("change", () => { wanted = !calm.matches; run(); });
    whileSeen(box, v => { seen = v; run(); });
  }

  /* ---------- walkthrough ---------- */
  function stepper() {
    const root = $("#stepper"); if (!root) return;
    const tabs = [...root.querySelectorAll('[role="tab"]')], panels = [...root.querySelectorAll(".step-panel")];
    const who = [["builder", "b"], ["builder", "b", "pilot", "p"], ["pilot", "p"], ["builder", "b"], ["builder", "b"]];
    const play = $("#step-play");
    let at = 0, playing = false, seen = false, timer = 0;
    function show(i, focus) {
      at = (i + tabs.length) % tabs.length;
      tabs.forEach((t, n) => { t.setAttribute("aria-selected", n === at); t.tabIndex = n === at ? 0 : -1; });
      panels.forEach((p, n) => p.classList.toggle("on", n === at));
      root.querySelectorAll("[data-node]").forEach(n => n.classList.toggle("on", n.dataset.node === "spim" || who[at].includes(n.dataset.node)));
      root.querySelectorAll("[data-wire]").forEach(w => w.classList.toggle("on", who[at].includes(w.dataset.wire)));
      if (focus) tabs[at].focus();
    }
    function run() {
      clearInterval(timer);
      if (playing && seen) timer = setInterval(() => show(at + 1), 4500);
      play.textContent = playing ? "Pause walkthrough" : "Play walkthrough";
      play.removeAttribute("aria-pressed");
    }
    // anything the visitor does by hand stops the autoplay
    const pick = (i, focus) => { playing = false; run(); show(i, focus); };
    tabs.forEach((t, n) => t.addEventListener("click", () => pick(n)));
    root.querySelector('[role="tablist"]').addEventListener("keydown", e => {
      const i = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (i === undefined) return;
      e.preventDefault(); pick(i, true);
    });
    $("#step-prev").addEventListener("click", () => pick(at - 1));
    $("#step-next").addEventListener("click", () => pick(at + 1));
    play.addEventListener("click", () => { playing = !playing; run(); });
    show(0);
    whileSeen(root.querySelector(".step-stack"), v => { seen = v; run(); });
  }

  /* ---------- order tracking ---------- */
  function tracking() {
    const list = $("#orders-list"), detail = $("#order-detail"); if (!list) return;
    // the same stages the dashboards use
    const STAGES = [
      ["New", "Request sent. SPIM is pricing it."],
      ["Assigned", "SPIM has sent the job to a pilot."],
      ["Accepted", "A pilot has taken the job."],
      ["Shot", "Flown. SPIM is checking the shoot."],
      ["Delivered", "Approved. The tour opens from your account once its link is added."]
    ];
    const orders = [
      ["R-101", "Sample Site 07", "Photos + Video + 360", 3],
      ["R-102", "Sample Road C", "Video", 2],
      ["R-103", "Sample Site 02", "Photos + 360", 4],
      ["R-104", "Sample Site 05", "Ortho", 0]
    ];
    let at = 0;
    const badge = n => `<span class="badge ${n === 4 ? "ok" : n === 0 ? "warn" : ""}">${STAGES[n][0]}</span>`;
    list.innerHTML = orders.map(([id, place, what, n], i) => `<li><button type="button" data-i="${i}" aria-pressed="false"><b>${id} · ${place}</b>${badge(n)}<small>${what}</small><span class="bar" aria-hidden="true">${STAGES.map((_, k) => `<i class="${k <= n ? "on" : ""}"></i>`).join("")}</span></button></li>`).join("");
    function show(i) {
      at = i;
      const [id, place, what, n] = orders[at];
      list.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-pressed", k === at));
      detail.innerHTML = `<span class="eyebrow">Sample order</span><h3>${id} · ${place}</h3><p class="muted">${what}</p><ol class="stages">${STAGES.map(([name, text], k) =>
        `<li class="${k < n || n === 4 ? "done" : k === n ? "now" : ""}"${k === n ? ' aria-current="step"' : ""}><b>${name}</b><span>${k <= n ? text : "Not reached yet"}</span></li>`).join("")}</ol>`;
    }
    list.addEventListener("click", e => { const b = e.target.closest("button"); if (b) show(+b.dataset.i); });
    show(0);
  }

  stepper(); tracking(); simulation();
})();
