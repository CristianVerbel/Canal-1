/* Canal 1 Play — app sin dependencias */
(() => {
  "use strict";

  const D = window.CANAL1_DATA;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const main = $("#main");

  if (!D) {
    main.innerHTML = `<div class="page empty"><h1>No hay datos</h1><p>Ejecuta <code>python3 scripts/fetch_canal1.py</code> para descargar el contenido.</p></div>`;
    return;
  }

  /* ---------- Utilidades ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
  };

  const store = {
    get(k, d) { try { const v = localStorage.getItem("c1p:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("c1p:" + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
  };

  const showsBySlug = Object.fromEntries(D.shows.map((s) => [s.slug, s]));
  const findShowByName = (name) => {
    const n = norm(name);
    return D.shows.find((s) => norm(s.name) === n) || D.shows.find((s) => n.startsWith(norm(s.name)));
  };
  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }

  const timeAgo = (iso) => {
    if (!iso) return "";
    const t = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "-05:00").getTime();
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "Ahora";
    if (m < 60) return `Hace ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `Hace ${h} h`;
    const d = Math.round(h / 24);
    if (d < 7) return `Hace ${d} d`;
    return new Date(t).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
  };

  /* Todos los ítems indexados por id para abrirlos desde cualquier lugar */
  const items = new Map();
  const reg = (arr, type) => (arr || []).forEach((o) => { if (!items.has(o.id)) items.set(o.id, { ...o, type: o.youtube ? "video" : type }); });
  reg(D.videos, "video"); reg(D.resumen, "video");
  ["featured", "latest", "news", "regiones", "personajes", "opinion", "especiales", "aliados"].forEach((k) => reg(D[k], "news"));
  Object.values(D.rows).forEach((r) => reg(r, "news"));
  D.shows.forEach((s) => { reg(s.latest, "news"); reg(s.chapters, "video"); });
  D.sections = D.sections || [];
  D.sections.forEach((sec) => { sec.posts.forEach((p) => { p.section = p.section || sec.name; }); reg(sec.posts, "news"); });
  const secBy = (slug) => D.sections.find((x) => x.slug === slug)?.posts || [];

  /* ---------- Hora de Bogotá y parrilla ---------- */
  const bogotaNow = () => {
    const n = new Date();
    return new Date(n.getTime() + n.getTimezoneOffset() * 60000 - 5 * 3600000);
  };
  const toMin = (h) => {
    const m = /(\d{1,2}):(\d{2})\s*(am|pm)/i.exec(h || "");
    if (!m) return 0;
    let hh = +m[1] % 12; if (m[3].toLowerCase() === "pm") hh += 12;
    return hh * 60 + +m[2];
  };
  const fmtMin = (min) => {
    const h = Math.floor(min / 60) % 24, m = min % 60;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
  };
  const schedule = D.schedule.map((s, i, a) => {
    const start = toMin(s.hour);
    const end = i + 1 < a.length ? toMin(a[i + 1].hour) : 24 * 60;
    return { ...s, start, end: end > start ? end : 24 * 60, show: showsBySlug[s.slug] || findShowByName(s.name) };
  });
  const nowMin = () => { const b = bogotaNow(); return b.getHours() * 60 + b.getMinutes(); };
  const onAirIndex = () => {
    const n = nowMin();
    const i = schedule.findIndex((s) => n >= s.start && n < s.end);
    return i === -1 ? schedule.findIndex((s) => s.start > n) : i;
  };
  const slotState = (s) => { const n = nowMin(); return n >= s.end ? "past" : n >= s.start ? "now" : "next"; };
  const slotProgress = (s) => Math.min(100, Math.max(0, ((nowMin() - s.start) / (s.end - s.start)) * 100));

  /* ---------- Mi lista y seguir viendo ---------- */
  const myList = () => store.get("list", []);
  const inList = (slug) => myList().includes(slug);
  const toggleList = (slug) => {
    const l = myList();
    const on = !l.includes(slug);
    store.set("list", on ? [slug, ...l] : l.filter((x) => x !== slug));
    toast(on ? "Añadido a Mi lista" : "Quitado de Mi lista");
    $$(`[data-follow="${slug}"]`).forEach(updateFollowBtn);
    return on;
  };
  const updateFollowBtn = (b) => {
    const on = inList(b.dataset.follow);
    b.classList.toggle("on", on);
    b.innerHTML = `${on ? icon.check : icon.plus}<span>${on ? "En Mi lista" : "Mi lista"}</span>`;
    b.setAttribute("aria-pressed", on);
  };
  const history = () => store.get("history", []);
  const pushHistory = (id) => store.set("history", [id, ...history().filter((x) => x !== id)].slice(0, 20));

  /* ---------- Plantillas ---------- */
  const imgTag = (src, alt = "", eager = false) =>
    src ? `<img src="${esc(src)}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onerror="this.style.visibility='hidden'">` : "";

  const card = (o, { showSection = true, resume = false } = {}) => {
    const isVideo = !!o.youtube;
    const kicker = o.kicker || (showSection ? o.section : "");
    return `<button class="card" data-open="${esc(o.id)}" aria-label="${esc(o.title)}">
      <div class="card-media">${imgTag(o.image, "")}
        ${isVideo ? `<span class="badge chip">Video</span><span class="play">${icon.play}</span>` : ""}
        ${resume ? '<span class="resume"><i style="width:35%"></i></span>' : ""}
      </div>
      <div class="card-body">
        ${kicker ? `<div class="card-kicker"${kickerColor(kicker)}>${esc(kicker)}</div>` : ""}
        <h3 class="card-title">${esc(o.title)}</h3>
        <div class="card-meta">${esc(timeAgo(o.date))}</div>
      </div></button>`;
  };

  /* Colores secundarios por género (manual de marca): Economía, Deportes, Última hora */
  const kickerColor = (k) => {
    const n = norm(k);
    const c = /econom|mercad|negocio/.test(n) ? "var(--verde-valor)" : /deporte|futbol/.test(n) ? "var(--naranja-accion)" : /ultima hora|exclusiv|urgente/.test(n) ? "var(--rojo-alerta)" : "";
    return c ? ` data-kc style="--kc:${c}"` : "";
  };

  const poster = (s, rank) => `<a class="card poster" href="#/programa/${esc(s.slug)}">
      ${rank ? `<span class="rank" aria-hidden="true">${rank}</span>` : ""}
      <div class="card-media">${imgTag(s.poster, s.name)}</div>
      <div class="card-body"><h3 class="card-title">${esc(s.name)}</h3>
      <div class="card-meta">${esc(scheduleText(s) || s.category || "")}</div></div></a>`;

  const scheduleText = (s) => {
    if (!s.schedule?.length) return "";
    const days = s.schedule.map((x) => x.day);
    const hours = [...new Set(s.schedule.map((x) => x.hour))];
    const lv = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];
    const d = lv.every((x) => days.includes(x)) && days.length === 5 ? "Lun a Vie" : days.map((x) => x.slice(0, 3)).join(", ");
    return `${d} · ${hours.join(" / ")}`;
  };

  const row = (title, inner, { more, cls = "", logo } = {}) => {
    if (!inner) return "";
    return `<section class="section">
      <div class="section-head"><h2>${logo ? `<img src="${esc(logo)}" alt="" onerror="this.remove()">` : ""}${esc(title)}</h2>${more ? `<a class="more" href="${more}">Ver todo ›</a>` : ""}</div>
      <div class="row">
        <button class="rail-btn prev" aria-label="Anterior" data-rail="-1">${icon.left}</button>
        <div class="rail ${cls}">${inner}</div>
        <button class="rail-btn next" aria-label="Siguiente" data-rail="1">${icon.right}</button>
      </div></section>`;
  };
  const cards = (arr, opts) => (arr || []).map((o) => card(o, opts)).join("");

  const marketsBar = () => D.markets?.length
    ? `<div class="markets" aria-label="Indicadores económicos">${D.markets.map((m) => `<span class="${esc(m.trend)}">${esc(m.name)}<b>${esc(m.value)}</b></span>`).join("")}</div>` : "";

  /* ---------- Vistas ---------- */
  const views = {};

  views.inicio = () => {
    const heroShows = ["noticentro-1", "sin-carreta", "lo-se-todo-colombia", "trending", "acento", "mesa-central-el-colombiano-canal-1"]
      .map((s) => showsBySlug[s]).filter((s) => s?.hero);
    const slides = [
      ...D.featured.slice(0, 2).map((p) => ({ kind: "news", img: p.image, eyebrow: p.section || "Noticias", title: p.title, text: p.teaser, id: p.id, date: p.date })),
      ...heroShows.map((s) => ({ kind: "show", img: s.hero, eyebrow: s.category || "Programa", title: s.name, text: s.description, slug: s.slug, sched: scheduleText(s) })),
    ];
    const hist = history().map((id) => items.get(id)).filter(Boolean);
    const latestVideos = D.videos.slice(0, 12);
    const top = D.shows.filter((s) => s.latest.length || s.schedule.length).slice(0, 10);

    return `<div class="page flush">
      <section class="hero" id="hero" aria-roledescription="carrusel" aria-label="Destacados">
        ${slides.map((s, i) => `<article class="hero-slide${i === 0 ? " active" : ""}" aria-roledescription="diapositiva" aria-label="${i + 1} de ${slides.length}">
          ${imgTag(s.img, "", i === 0)}
          <div class="hero-content">
            <span class="eyebrow">${esc(s.eyebrow)}</span>
            <h1>${esc(s.title)}</h1>
            <p>${esc(s.text)}</p>
            <div class="hero-meta">${s.sched ? `<span class="chip">${esc(s.sched)}</span>` : ""}${s.date ? `<span class="chip">${esc(timeAgo(s.date))}</span>` : ""}</div>
            <div class="actions">
              ${s.kind === "show"
                ? `<a class="btn btn-primary" href="#/programa/${esc(s.slug)}">${icon.play}Ver programa</a><button class="btn btn-ghost" data-follow="${esc(s.slug)}"></button>`
                : `<button class="btn btn-primary" data-open="${esc(s.id)}">${icon.info}Leer resumen</button><a class="btn btn-ghost" href="#/directo">${icon.play}Ver en directo</a>`}
            </div>
          </div></article>`).join("")}
        <div class="hero-dots" role="tablist" aria-label="Elegir destacado">${slides.map((_, i) => `<button role="tab" aria-label="Destacado ${i + 1}" class="${i === 0 ? "active" : ""}" data-slide="${i}"></button>`).join("")}</div>
      </section>
      <div id="onair"></div>
      ${marketsBar()}
      ${hist.length ? row("Seguir viendo", cards(hist, { resume: true })) : ""}
      ${row("Última hora", cards(D.latest), { more: "#/noticias" })}
      ${row("Videos recientes", cards(latestVideos, { showSection: false }), { more: "#/videos", cls: "wide" })}
      ${row("Programas de Canal 1", D.shows.map((s) => poster(s)).join(""), { more: "#/programas", cls: "posters" })}
      ${row("Canal 1 Noticias", cards(D.rows["noticentro-1"], { showSection: false }), { more: "#/programa/noticentro-1", logo: "https://images.canal1.com.co/site/images/shows/logo_canal1_noticias_horizontal_negativo.webp" })}
      ${row("Top 10 en Canal 1", top.map((s, i) => poster(s, i + 1)).join(""), { cls: "ranked" })}
      ${row("Lo Sé Todo", cards(D.rows["lo-se-todo-colombia"], { showSection: false }), { more: "#/programa/lo-se-todo-colombia" })}
      ${row("Sin Carreta", cards(D.rows["sin-carreta"], { showSection: false }), { more: "#/programa/sin-carreta" })}
      ${row("Resúmenes de noticias", cards(D.resumen, { showSection: false }), { more: "#/videos" })}
      ${row("Trending", cards(D.rows.trending, { showSection: false }), { more: "#/programa/trending" })}
      ${row("Política", cards(secBy("politica"), { showSection: false }), { more: "#/noticias/Política" })}
      ${row("Economía", cards(secBy("economia")), { more: "#/noticias/Economía" })}
      ${row("Deportes", cards(secBy("deportes")), { more: "#/noticias/Deportes" })}
      ${row("Mundo", cards(secBy("internacional"), { showSection: false }), { more: "#/noticias/Mundo" })}
      ${row("Bogotá", cards(secBy("bogota"), { showSection: false }), { more: "#/noticias/Bogotá" })}
      ${row("Entretenimiento", cards(secBy("entretenimiento")), { more: "#/noticias/Entretenimiento" })}
      ${row("Regiones", cards(D.regiones))}
      ${row("Personajes y opinión", cards([...D.personajes, ...D.opinion]))}
      ${row("Aliados 1", cards(D.aliados))}
    </div>`;
  };

  views.directo = () => {
    const i = onAirIndex();
    const cur = schedule[i];
    const thumb = cur?.show?.hero || cur?.image || D.featured[0]?.image;
    return `<div class="page">
      <div class="page-head"><span class="chip live">EN DIRECTO</span></div>
      <div class="live-layout">
        <div>
          <div class="player" id="livePlayer">
            <button class="player-poster" id="livePoster" aria-label="Reproducir señal en vivo">
              ${imgTag(thumb, "", true)}<span class="bigplay">${icon.play}</span>
            </button>
          </div>
          <div class="live-info">
            <span class="eyebrow">Ahora en Canal 1 · ${esc(cur ? fmtMin(cur.start) : "")}</span>
            <h1>${esc(cur?.name || "Canal 1")}</h1>
            <p>${esc(cur?.show?.description || cur?.description || "")}</p>
            <div class="progress" style="max-width:420px"><i id="liveProg" style="width:${cur ? slotProgress(cur) : 0}%"></i></div>
            <div class="actions">
              ${cur?.show ? `<a class="btn btn-ghost" href="#/programa/${esc(cur.show.slug)}">${icon.info}Ficha del programa</a>` : ""}
              <a class="btn btn-ghost" href="${esc(D.live.page)}" target="_blank" rel="noopener">${icon.ext}Señal en canal1.com.co</a>
            </div>
          </div>
        </div>
        <aside class="epg" aria-label="Guía de hoy">
          <h2>Hoy en Canal 1 <a class="more small muted" href="#/programacion">Ver parrilla ›</a></h2>
          <ol>${schedule.map((s) => `<li class="${slotState(s)}"${slotState(s) === "now" ? ' aria-current="true"' : ""}><time>${esc(fmtMin(s.start))}</time><div><strong>${esc(s.name)}</strong><span>${esc(s.category || "")}${s.cc ? " · CC" : ""}</span></div></li>`).join("")}</ol>
        </aside>
      </div>
      ${marketsBar()}
      ${row("Mientras tanto: videos recientes", cards(D.videos.slice(0, 12), { showSection: false }), { more: "#/videos" })}
    </div>`;
  };

  views.programas = () => {
    const cats = [...new Set(D.shows.map((s) => s.category).filter(Boolean))];
    return `<div class="page">
      <div class="page-head"><h1>Programas</h1><p>Todo el catálogo de Canal 1: noticias, opinión, entretenimiento y series.</p></div>
      <div class="filters" role="toolbar" aria-label="Filtrar por categoría">
        <button class="chip active" data-filter="">Todos</button>
        ${cats.map((c) => `<button class="chip" data-filter="${esc(c)}">${esc(c)}</button>`).join("")}
      </div>
      <div class="grid posters" id="filterGrid">${D.shows.map((s) => `<div data-cat="${esc(s.category || "")}">${poster(s)}</div>`).join("")}</div>
    </div>`;
  };

  views.programa = (slug) => {
    const s = showsBySlug[slug];
    if (!s) return notFound();
    const content = [...s.chapters, ...s.latest];
    const next = schedule.find((x) => x.show?.slug === slug && slotState(x) !== "past");
    const live = next && slotState(next) === "now";
    const others = D.shows.filter((x) => x.slug !== slug && x.category === s.category);
    return `<div class="page flush">
      <section class="show-hero">
        ${imgTag(s.hero || s.poster, "", true)}
        <div class="hero-content">
          <span class="eyebrow">${esc(s.category || "Programa")}</span>
          <h1>${esc(s.name)}</h1>
          <p>${esc(s.description)}</p>
          <div class="schedule-pills">
            ${live ? '<span class="chip live">AL AIRE AHORA</span>' : next ? `<span class="chip">Hoy ${esc(fmtMin(next.start))}</span>` : ""}
            ${s.schedule.map((x) => `<span class="chip">${esc(x.day.slice(0, 3))} ${esc(x.hour)}</span>`).join("")}
          </div>
          <div class="actions">
            ${live ? `<a class="btn btn-accent" href="#/directo">${icon.play}Ver en directo</a>` : content[0] ? `<button class="btn btn-primary" data-open="${esc(content[0].id)}">${icon.play}Lo más reciente</button>` : ""}
            <button class="btn btn-ghost" data-follow="${esc(s.slug)}"></button>
            <button class="btn btn-ghost" data-share="${esc(s.url)}" data-title="${esc(s.name)}">${icon.share}<span>Compartir</span></button>
          </div>
        </div>
      </section>
      ${content.length
        ? `<div class="section-head" style="margin-top:10px"><h2>Episodios y notas</h2><a class="more" href="${esc(s.url)}" target="_blank" rel="noopener">En canal1.com.co ›</a></div><div class="grid">${cards(content, { showSection: false })}</div>`
        : `<div class="empty"><p>Este programa aún no tiene contenido publicado aquí.</p><a class="btn btn-ghost" href="${esc(s.url)}" target="_blank" rel="noopener">${icon.ext}Ver en canal1.com.co</a></div>`}
      ${row("Más como este", others.map((x) => poster(x)).join(""), { cls: "posters" })}
    </div>`;
  };

  views.noticias = (pre) => {
    const all = [...new Map([...D.featured, ...D.latest, ...D.news, ...D.sections.flatMap((x) => x.posts), ...D.regiones, ...Object.values(D.rows).flat(), ...D.personajes, ...D.opinion].map((p) => [p.id, p])).values()]
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const counts = {}; all.forEach((p) => { if (p.section) counts[p.section] = (counts[p.section] || 0) + 1; });
    const secs = [...new Set([...D.sections.map((x) => x.name), ...Object.keys(counts).sort((a, b) => counts[b] - counts[a])])].filter((x) => counts[x]).slice(0, 14);
    setTimeout(() => { if (pre) $(`.filters [data-filter="${CSS.escape(pre)}"]`)?.click(); });
    const [first, ...rest] = all;
    return `<div class="page">
      <div class="page-head"><h1>Noticias</h1><p>Lo último de Canal 1 Noticias. Abre cualquier nota para ver el resumen y leerla completa en canal1.com.co.</p></div>
      <div class="lead">
        <div class="main">${first ? card(first).replace("</h3>", `</h3><p class="teaser">${esc(first.teaser)}</p>`) : ""}</div>
        <div class="side">${rest.slice(0, 4).map((p) => card(p)).join("")}</div>
      </div>
      <div class="filters" role="toolbar" aria-label="Filtrar por sección">
        <button class="chip active" data-filter="">Todas</button>
        ${secs.map((c) => `<button class="chip" data-filter="${esc(c)}">${esc(c)}</button>`).join("")}
      </div>
      <div class="grid" id="filterGrid">${rest.slice(4).map((p) => `<div data-cat="${esc(p.section || "")}">${card(p)}</div>`).join("")}</div>
    </div>`;
  };

  views.videos = () => `<div class="page">
      <div class="page-head"><h1>Videos</h1><p>Emisiones, resúmenes y clips de Canal 1, listos para ver aquí mismo.</p></div>
      <div class="grid">${cards([...D.videos, ...D.resumen.filter((r) => !D.videos.some((v) => v.id === r.id))], { showSection: false })}</div>
    </div>`;

  views.programacion = () => {
    const b = bogotaNow();
    const day = b.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
    return `<div class="page">
      <div class="page-head"><h1>Programación</h1><p>Parrilla de hoy, ${esc(day)} · hora de Colombia.</p></div>
      <div class="filters"><button class="chip" id="jumpNow">Ir a lo que está al aire</button></div>
      <div class="timeline">${schedule.map((s) => {
        const st = slotState(s);
        const tag = s.show ? "a" : "div";
        return `<${tag} class="slot ${st}" ${s.show ? `href="#/programa/${esc(s.show.slug)}"` : ""} ${st === "now" ? 'id="slotNow" aria-current="true"' : ""}>
          <time>${esc(fmtMin(s.start).replace(/ (a|p)\. m\./, ""))}<small>${s.start < 720 ? "a. m." : "p. m."}</small></time>
          <div class="thumb">${imgTag(s.show?.hero || s.image, "")}</div>
          <div><h3>${esc(s.name)}</h3><p>${esc(s.description || s.category || "")}</p>${st === "now" ? `<div class="progress"><i style="width:${slotProgress(s)}%"></i></div>` : ""}</div>
          ${st === "now" ? '<span class="chip live">AHORA</span>' : s.cc ? '<span class="chip">CC</span>' : ""}
        </${tag}>`;
      }).join("")}</div>
    </div>`;
  };

  views["mi-lista"] = () => {
    const list = myList().map((s) => showsBySlug[s]).filter(Boolean);
    const hist = history().map((id) => items.get(id)).filter(Boolean);
    return `<div class="page">
      <div class="page-head"><h1>Mi lista</h1><p>Tus programas guardados y lo último que abriste. Se guarda solo en este navegador, sin registro.</p></div>
      ${list.length ? `<div class="grid posters">${list.map((s) => poster(s)).join("")}</div>`
        : `<div class="empty"><p>Aún no sigues ningún programa. Pulsa “Mi lista” en cualquier programa para guardarlo aquí.</p><a class="btn btn-ghost" href="#/programas">Explorar programas</a></div>`}
      ${row("Vistos recientemente", cards(hist))}
    </div>`;
  };

  const notFound = () => `<div class="page empty"><h1>No encontramos esta página</h1><a class="btn btn-ghost" href="#/">Volver al inicio</a></div>`;

  /* ---------- Router ---------- */
  let heroTimer = null;
  function route() {
    clearInterval(heroTimer);
    const [, name = "inicio", arg] = (location.hash.replace(/^#\/?/, "/") || "/").split("/");
    const view = views[name || "inicio"];
    main.innerHTML = view ? view(decodeURIComponent(arg || "")) : notFound();
    $$("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === (name || "inicio")));
    $$("[data-follow]", main).forEach(updateFollowBtn);
    $$(".rail", main).forEach(updateRailBtns);
    if (!view || name === "inicio" || !name) { renderOnAir(); initHero(); }
    if (name === "directo") initLive();
    if (name === "programacion") $("#slotNow")?.scrollIntoView({ block: "center" });
    const titles = { directo: "En directo", programas: "Programas", noticias: "Noticias", videos: "Videos", programacion: "Programación", "mi-lista": "Mi lista", programa: showsBySlug[arg]?.name };
    document.title = titles[name] ? `${titles[name]} · Canal 1 Play` : "Canal 1 Play";
    window.scrollTo(0, 0);
    onScroll();
  }

  function renderOnAir() {
    const el = $("#onair");
    if (!el) return;
    const i = onAirIndex();
    const cur = schedule[i];
    if (!cur) { el.remove(); return; }
    const nxt = schedule[i + 1];
    el.outerHTML = `<a class="onair" id="onair" href="#/directo" aria-label="Ver en directo: ${esc(cur.name)}">
      <div class="onair-thumb">${imgTag(cur.show?.hero || cur.image, "")}<span class="chip live">EN VIVO</span></div>
      <div>
        <h2>${esc(cur.name)}</h2>
        <div class="next">${slotState(cur) === "now" ? `${esc(fmtMin(cur.start))} – ${esc(fmtMin(cur.end))}` : `Empieza a las ${esc(fmtMin(cur.start))}`}${nxt ? ` · Después: ${esc(nxt.name)} (${esc(fmtMin(nxt.start))})` : ""}</div>
        <div class="progress"><i style="width:${slotProgress(cur)}%"></i></div>
      </div>
      <span class="btn btn-accent">${icon.play}<span>Ver</span></span></a>`;
  }

  function initHero() {
    const hero = $("#hero");
    if (!hero) return;
    const slides = $$(".hero-slide", hero), dots = $$(".hero-dots button", hero);
    const MS = 7000;
    hero.style.setProperty("--hero-ms", MS + "ms");
    let idx = 0;
    const go = (n) => {
      idx = (n + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle("active", i === idx));
      dots.forEach((d, i) => { d.classList.toggle("active", i === idx); d.setAttribute("aria-selected", i === idx); });
    };
    const start = () => { clearInterval(heroTimer); heroTimer = setInterval(() => go(idx + 1), MS); };
    dots.forEach((d) => d.addEventListener("click", () => { go(+d.dataset.slide); start(); }));
    hero.addEventListener("mouseenter", () => { clearInterval(heroTimer); hero.classList.add("paused"); });
    hero.addEventListener("mouseleave", () => { hero.classList.remove("paused"); start(); });
    let x0 = null;
    hero.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    hero.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { go(idx + (dx < 0 ? 1 : -1)); start(); }
      x0 = null;
    });
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) start();
  }

  function initLive() {
    const now = $(".epg li.now"), list = $(".epg ol");
    if (now && list) list.scrollTop = now.offsetTop - list.offsetTop - 60;
    $("#livePoster")?.addEventListener("click", () => {
      $("#livePlayer").innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/live_stream?channel=${encodeURIComponent(D.live.youtubeChannel)}&autoplay=1" title="Señal en vivo de Canal 1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    });
  }

  /* ---------- Modal (reproductor / resumen) ---------- */
  const modal = $("#modal"), modalBody = $("#modalBody");
  let lastFocus = null;
  function openItem(id) {
    const o = items.get(id);
    if (!o) return;
    pushHistory(id);
    lastFocus = document.activeElement;
    const show = o.section && findShowByName(o.section);
    const related = (show ? [...show.chapters, ...show.latest] : o.youtube ? D.videos : D.latest).filter((x) => x.id !== id).slice(0, 10);
    const media = o.youtube
      ? `<div class="modal-media"><iframe src="https://www.youtube-nocookie.com/embed/${esc(o.youtube)}?autoplay=1&rel=0" title="${esc(o.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`
      : o.dailymotion
        ? `<div class="modal-media"><iframe src="https://geo.dailymotion.com/player.html?video=${esc(o.dailymotion)}" title="${esc(o.title)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>`
        : `<div class="modal-media fade">${imgTag(o.image, "")}</div>`;
    modalBody.innerHTML = `${media}
      <div class="modal-text">
        ${o.section ? `<span class="eyebrow">${esc(o.section)}</span>` : ""}
        <h2 id="modalTitle">${esc(o.title)}</h2>
        ${o.teaser ? `<p>${esc(o.teaser)}</p>` : ""}
        <div class="actions">
          ${o.url ? `<a class="btn btn-accent" href="${esc(o.url)}" target="_blank" rel="noopener">${icon.ext}${o.youtube ? "Ver en canal1.com.co" : "Leer nota completa"}</a>` : ""}
          ${show ? `<a class="btn btn-ghost" href="#/programa/${esc(show.slug)}" data-close>${icon.info}${esc(show.name)}</a>` : ""}
          ${o.url ? `<button class="btn btn-ghost" data-share="${esc(o.url)}" data-title="${esc(o.title)}">${icon.share}<span>Compartir</span></button>` : ""}
        </div>
        <div class="source">${esc(timeAgo(o.date))} · Fuente: Canal 1</div>
      </div>
      ${related.length ? `<div class="related">${row("Te puede interesar", cards(related, { showSection: false }))}</div>` : ""}`;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    $$(".rail", modal).forEach(updateRailBtns);
    $(".modal-close", modal).focus();
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    modalBody.innerHTML = "";
    document.body.style.overflow = "";
    lastFocus?.focus?.();
  }

  /* ---------- Búsqueda ---------- */
  const search = $("#search"), sInput = $("#searchInput"), sResults = $("#searchResults");
  const openSearch = () => { search.hidden = false; document.body.style.overflow = "hidden"; sInput.value = ""; renderSearch(""); setTimeout(() => sInput.focus(), 10); };
  const closeSearch = () => { search.hidden = true; document.body.style.overflow = ""; };
  const hl = (text, q) => {
    if (!q) return esc(text);
    const t = String(text), n = norm(t), i = n.indexOf(q);
    return i < 0 ? esc(t) : esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + q.length)) + "</mark>" + esc(t.slice(i + q.length));
  };
  function renderSearch(raw) {
    const q = norm(raw);
    if (!q) {
      sResults.innerHTML = `<h3>Sugerencias</h3><div class="filters" style="padding:0">${["Noticias", "Sin Carreta", "Lo Sé Todo", "Bogotá", "Congreso", "Trending"].map((t) => `<button class="chip" data-q="${esc(t)}">${esc(t)}</button>`).join("")}</div>
        <h3>Programas</h3><div class="grid posters">${D.shows.slice(0, 6).map((s) => poster(s)).join("")}</div>`;
      return;
    }
    const shows = D.shows.filter((s) => norm(s.name + " " + s.description).includes(q));
    const found = [...items.values()].filter((o) => norm(o.title + " " + (o.teaser || "") + " " + (o.section || "")).includes(q)).slice(0, 24);
    sResults.innerHTML = (!shows.length && !found.length)
      ? `<p class="muted">Sin resultados para “${esc(raw)}”.</p>`
      : `${shows.length ? `<h3>Programas</h3><div class="grid posters">${shows.map((s) => poster(s)).join("")}</div>` : ""}
         ${found.length ? `<h3>Noticias y videos (${found.length})</h3><div class="grid">${found.map((o) => card(o).replace(esc(o.title) + "</h3>", hl(o.title, q) + "</h3>")).join("")}</div>` : ""}`;
  }
  let sT;
  sInput.addEventListener("input", () => { clearTimeout(sT); sT = setTimeout(() => renderSearch(sInput.value), 120); });
  $("#searchBtn").addEventListener("click", openSearch);

  /* ---------- Rieles ---------- */
  function updateRailBtns(rail) {
    const row = rail.parentElement;
    const p = $(".rail-btn.prev", row), n = $(".rail-btn.next", row);
    if (!p) return;
    p.disabled = rail.scrollLeft < 8;
    n.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 8;
  }
  document.addEventListener("scroll", (e) => { if (e.target.classList?.contains("rail")) updateRailBtns(e.target); }, true);

  /* ---------- Compartir y avisos ---------- */
  function toast(msg) {
    $(".toast")?.remove();
    const t = document.createElement("div");
    t.className = "toast"; t.role = "status"; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }
  async function share(url, title) {
    try {
      if (navigator.share) { await navigator.share({ url, title }); return; }
      await navigator.clipboard.writeText(url);
      toast("Enlace copiado");
    } catch { /* cancelado */ }
  }

  /* ---------- Eventos globales ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-open],[data-follow],[data-rail],[data-filter],[data-share],[data-close],[data-close-search],[data-q],#jumpNow,.search a");
    if (!t) return;
    if (t.matches("[data-close-search]")) return closeSearch();
    if (t.closest(".search") && t.matches("a")) { closeSearch(); return; }
    if (t.dataset.open) { e.preventDefault(); if (!search.hidden) closeSearch(); return openItem(t.dataset.open); }
    if (t.dataset.follow) return toggleList(t.dataset.follow);
    if (t.dataset.share) return share(t.dataset.share, t.dataset.title);
    if (t.dataset.q) { sInput.value = t.dataset.q; renderSearch(t.dataset.q); return; }
    if (t.id === "jumpNow") return $("#slotNow")?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (t.dataset.rail) {
      const rail = $(".rail", t.parentElement);
      rail.scrollBy({ left: +t.dataset.rail * rail.clientWidth * 0.85, behavior: "smooth" });
      return;
    }
    if ("filter" in t.dataset) {
      $$("[data-filter]", t.parentElement).forEach((c) => c.classList.toggle("active", c === t));
      $$("#filterGrid > [data-cat]").forEach((el) => { el.hidden = !!t.dataset.filter && el.dataset.cat !== t.dataset.filter; });
      return;
    }
    if ("close" in t.dataset) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (!search.hidden) closeSearch(); else closeModal(); return; }
    const typing = /input|textarea|select/i.test(document.activeElement?.tagName);
    if (!typing && (e.key === "/" || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)))) { e.preventDefault(); openSearch(); }
    if (e.key === "Tab" && !modal.hidden) {
      const f = $$('a[href],button:not([disabled]),iframe', modal.querySelector(".modal-panel"));
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  });

  const topbar = $("#topbar");
  function onScroll() { topbar.classList.toggle("solid", window.scrollY > 40 || !$(".page.flush")); }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("hashchange", () => { closeModal(); closeSearch(); route(); });

  /* Refresca el "al aire" cada minuto */
  setInterval(() => {
    if ($("#onair")) { const el = $("#onair"); el.outerHTML = '<div id="onair"></div>'; renderOnAir(); }
    const lp = $("#liveProg"); const cur = schedule[onAirIndex()];
    if (lp && cur) lp.style.width = slotProgress(cur) + "%";
  }, 60000);

  const upd = new Date(D.generatedAt);
  $("#updatedAt").textContent = `Contenido actualizado: ${upd.toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}`;

  route();
})();
