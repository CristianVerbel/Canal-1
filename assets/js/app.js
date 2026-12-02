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
  /* Rieles: una tarjeta patrocinada en la 3.ª posición. Cuadrículas: una cada N tarjetas. */
  const conAnuncios = (htmls, extra, repetir = false) => {
    const N = window.Ads?.cadaTarjetas || 5;
    if (!window.Ads || htmls.length < 4) return htmls.join("");
    return htmls.map((h, i) => ((repetir ? (i + 1) % N === 2 : i === 1) ? h + Ads.hueco("feed", extra) : h)).join("");
  };
  const cards = (arr, opts = {}) => opts.sinAnuncios ? (arr || []).map((o) => card(o, opts)).join("") : conAnuncios((arr || []).map((o) => card(o, opts)), { seccion: opts.seccion });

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
              <a class="btn btn-ghost" href="${esc(D.live.page)}" target="_blank" rel="noopener">${icon.ext}Señal en vivo de Canal 1</a>
            </div>
          </div>
        </div>
        ${window.Ads ? Ads.hueco("vivo", { seccion: "en-vivo" }) : ""}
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
        ? `<div class="section-head" style="margin-top:10px"><h2>Episodios y notas</h2><a class="more" href="${esc(s.url)}" target="_blank" rel="noopener">Ver todo ›</a></div><div class="grid">${cards(content, { showSection: false })}</div>`
        : `<div class="empty"><p>Este programa aún no tiene contenido publicado aquí.</p><a class="btn btn-ghost" href="${esc(s.url)}" target="_blank" rel="noopener">${icon.ext}Ver el programa</a></div>`}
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
      <div class="page-head"><h1>Noticias</h1><p>Lo último de Canal 1 Noticias, por secciones. Desliza entre notas y baja para leer.</p></div>
      <div class="lead">
        <div class="main">${first ? card(first).replace("</h3>", `</h3><p class="teaser">${esc(first.teaser)}</p>`) : ""}</div>
        <div class="side">${rest.slice(0, 4).map((p) => card(p)).join("")}</div>
      </div>
      <div class="filters" role="toolbar" aria-label="Filtrar por sección">
        <button class="chip active" data-filter="">Todas</button>
        ${secs.map((c) => `<button class="chip" data-filter="${esc(c)}">${esc(c)}</button>`).join("")}
      </div>
      <div class="grid" id="filterGrid">${conAnuncios(rest.slice(4).map((p) => `<div data-cat="${esc(p.section || "")}">${card(p)}</div>`), {}, true)}</div>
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
  function route(keepScroll) {
    clearInterval(heroTimer);
    const [, name = "inicio", arg] = (location.hash.replace(/^#\/?/, "/") || "/").split("/");
    const view = views[name || "inicio"];
    main.innerHTML = view ? view(decodeURIComponent(arg || "")) : notFound();
    $$("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === (name || "inicio")));
    $$("[data-follow]", main).forEach(updateFollowBtn);
    $$(".rail", main).forEach(updateRailBtns);
    window.Ads?.montar(main);
    if (!view || name === "inicio" || !name) { renderOnAir(); initHero(); }
    if (name === "directo") initLive();
    if (name === "programacion") $("#slotNow")?.scrollIntoView({ block: "center" });
    const titles = { directo: "En directo", programas: "Programas", noticias: "Noticias", videos: "Videos", programacion: "Programación", "mi-lista": "Mi lista", programa: showsBySlug[arg]?.name };
    document.title = titles[name] ? `${titles[name]} · Canal 1 Play` : "Canal 1 Play";
    if (!keepScroll) window.scrollTo(0, 0);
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
      if (!vivoLibre()) return pedirTamix("vivo");
      $("#livePlayer").innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/live_stream?channel=${encodeURIComponent(D.live.youtubeChannel)}&autoplay=1" title="Señal en vivo de Canal 1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    });
  }

  /* ---------- Muro de Tamix ---------- */
  const CFG = window.SITE_CONFIG || { muro: {}, tamix: {} };
  const T = window.Tamix;
  const conAcceso = () => !!T?.conectado();
  const notaLibre = (id) => {
    if (conAcceso()) return true;
    const libre = store.get("libre", null);
    if (!libre) { store.set("libre", id); return true; }
    return libre === id;
  };
  const videoLibre = () => !CFG.muro.videosConCuenta || conAcceso();
  const vivoLibre = () => !CFG.muro.envivoConCuenta || conAcceso();
  const tamixMark = '<img class="tamix-logo" src="assets/img/tamix-blanco.svg" alt="Tamix" width="72" height="20">';

  const modal = $("#modal"), modalBody = $("#modalBody");
  let lastFocus = null;
  function openModal(html) {
    lastFocus = document.activeElement;
    modalBody.innerHTML = html;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    $(".modal-close", modal).focus();
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    modalBody.innerHTML = "";
    if (story.hidden) document.body.style.overflow = "";
    lastFocus?.focus?.();
  }
  const MOTIVOS = {
    leer: ["Sigue leyendo con Tamix", "Tu primera nota es libre. Para seguir leyendo Canal 1 entra con tu cuenta de Tamix."],
    vivo: ["La señal en vivo, con Tamix", "Entra con Tamix para ver Canal 1 en directo."],
    video: ["Los videos de programas, con Tamix", "Entra con Tamix para ver las emisiones y los programas completos."],
    accion: ["Participa con Tamix", "Para comentar, recircular, guardar o dar me gusta, entra con Tamix."],
  };
  function gateHTML(motivo, compact = false) {
    const [titulo, texto] = MOTIVOS[motivo] || MOTIVOS.leer;
    return `<div class="gate${compact ? " compact" : ""}">
      ${tamixMark}
      <h3>${esc(titulo)}</h3>
      <p>${esc(texto)}</p>
      <ul><li>Todas las notas de Canal 1</li><li>Señal en vivo y videos de programas</li><li>Comenta, recircula, guarda y da me gusta</li></ul>
      <button class="btn btn-accent" data-tamix-entrar>Entrar con Tamix</button>
      <small>¿Sin cuenta? Se crea al entrar, solo con tu correo y sin contraseña.</small>
    </div>`;
  }
  function pedirTamix(motivo) { openModal(`<div class="modal-text">${gateHTML(motivo)}</div>`); }
  function entrarConTamix() {
    if (T?.configurado()) return T.entrar(location.href);
    toast("No pudimos abrir Tamix. Inténtalo de nuevo en un momento.");
  }
  function renderCuenta() {
    const el = $("#cuenta"); if (!el) return;
    const s = T?.sesion();
    el.innerHTML = s
      ? `<button class="avatar" data-cuenta title="${esc(s.lector?.nombre || s.lector?.alias || "Tu cuenta")}">${s.lector?.retratoUrl ? `<img src="${esc(s.lector.retratoUrl)}" alt="">` : esc((s.lector?.nombre || s.lector?.alias || "T").slice(0, 1).toUpperCase())}</button>`
      : `<button class="btn-tamix" data-tamix-entrar>Entrar <span>con Tamix</span></button>`;
  }

  /* ---------- Visor de notas tipo historias ---------- */
  const story = $("#story"), track = $("#storyTrack"), bars = $("#storyBars"), counter = $("#storyCount");
  let sList = [], sIdx = 0, sReturn = "/", sScrollT;
  const TIPOS = {
    nota: { label: "Nota", cls: "" },
    video: { label: "Video", cls: "t-video" },
    opinion: { label: "Opinión", cls: "t-opinion" },
    exclusiva: { label: "Exclusiva", cls: "t-alerta" },
    "en-desarrollo": { label: "En desarrollo", cls: "t-alerta" },
    entrevista: { label: "Entrevista", cls: "t-entrevista" },
    galeria: { label: "Galería", cls: "t-video" },
    especial: { label: "Especial", cls: "t-especial" },
    aliado: { label: "Contenido de aliados", cls: "t-aliado" },
  };
  const tipoDe = (o) => o.tipo || (o.youtube ? "video" : "nota");
  const fecha = (iso) => {
    if (!iso) return "";
    const t = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + "-05:00");
    return t.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  };
  const notaUrl = (o) => location.origin + "/nota/" + encodeURIComponent(o.id);
  const seguroUrl = (medio, id) => {
    const u = new URL((CFG.seguros || {}).url || "https://proteccion.canal1.com.co");
    u.searchParams.set("utm_source", "canal1play"); u.searchParams.set("utm_medium", medio); u.searchParams.set("utm_campaign", "compra-tu-seguro");
    if (id) u.searchParams.set("nota", id);
    return u.toString();
  };
  const R = CFG.redes || {};
  const siguenos = () => `<div class="s-follow">
      <a class="fol fol-tamix" href="${esc(R.tamix || CFG.tamix.app)}" target="_blank" rel="noopener"><img src="assets/img/tamix-icono.svg" alt="" width="30" height="30">Síguenos en Tamix</a>
      <a class="fol fol-wa" href="${esc(R.whatsapp)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c.3 2.6 2.4 4.8 5 5.2l1.2-1.3 1.8.8-.4 1.8"/></svg>Síguenos en nuestro canal de WhatsApp</a>
      <a class="fol fol-gn" href="${esc(R.googleNews)}" target="_blank" rel="noopener"><span class="gn" aria-hidden="true"><i></i><i></i><b>G</b></span>Síguenos en Google News</a>
    </div>`;
  const seguroCard = (o) => `<a class="s-seguro" href="${esc(seguroUrl("nota", o.id))}" target="_blank" rel="noopener">
      <span class="s-seguro-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg></span>
      <span><b>${esc((CFG.seguros || {}).texto || "Compra tu seguro")}</b><small>Protección Canal 1 · seguros y asistencias para ti y tu familia</small></span>${icon.right}</a>`;

  function slideShell(o, i) {
    return `<article class="story-slide" data-i="${i}" data-id="${esc(o.id)}" aria-roledescription="nota" aria-label="${i + 1} de ${sList.length}: ${esc(o.title)}"><div class="story-scroll" tabindex="-1"></div></article>`;
  }
  function slideHTML(o, i, active) {
    const tipo = tipoDe(o), meta = TIPOS[tipo] || TIPOS.nota;
    const libre = o.youtube ? videoLibre() : notaLibre(o.id);
    const show = o.section && findShowByName(o.section);
    const nextId = sList.slice(i + 1).find((x) => !esAd(x));
    const next = nextId && items.get(nextId);
    let media;
    if (o.youtube) {
      media = libre && active
        ? `<div class="s-media video"><iframe src="https://www.youtube-nocookie.com/embed/${esc(o.youtube)}?autoplay=1&rel=0" title="${esc(o.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`
        : `<div class="s-media video">${imgTag(o.image, "")}${libre ? `<span class="s-play">${icon.play}</span>` : `<div class="s-lock">${gateHTML("video", true)}</div>`}</div>`;
    } else if (o.gallery?.length) {
      media = `<div class="s-media gallery">${o.gallery.map((g) => imgTag(g, "")).join("")}</div>`;
    } else {
      media = `<figure class="s-media">${imgTag(o.image, o.caption || "", active)}${o.caption ? `<figcaption>${esc(o.caption)}</figcaption>` : ""}</figure>`;
    }
    const cuerpo = o.body
      ? `<div class="s-body">${o.body}</div>`
      : `<div class="s-source"><p>Todos los detalles, en la nota completa.</p><a class="btn btn-ghost" href="${esc(o.url)}" target="_blank" rel="noopener">${icon.ext}Leer la nota completa</a></div>`;
    return `<div class="s-col tipo-${esc(tipo)}">
      ${tipo === "opinion" ? "" : media}
      <header class="s-head">
        <div class="s-tags"><span class="s-tipo ${meta.cls}">${esc(meta.label)}</span>${o.section ? `<span class="s-sec">${esc(o.section)}</span>` : ""}</div>
        <h1 class="s-title">${tipo === "entrevista" || tipo === "opinion" ? '<span class="s-quote" aria-hidden="true">“</span>' : ""}${esc(o.title)}</h1>
        <div class="s-byline">${o.author ? `<span class="s-author">${tipo === "opinion" ? "Columna de " : "Por "}<b>${esc(o.author)}</b></span>` : ""}<time>${esc(fecha(o.date))}</time></div>
      </header>
      ${tipo === "opinion" ? media : ""}
      ${tipo === "aliado" ? '<p class="s-disclaimer">Contenido elaborado con aliados comerciales de Canal 1.</p>' : ""}
      ${libre || o.youtube
        ? `${o.teaser ? `<p class="s-lead">${esc(o.teaser)}</p>` : ""}${o.youtube ? "" : cuerpo}`
        : `<div class="s-locked"><p class="s-lead">${esc(o.teaser || "")}</p><div class="s-fade"></div>${gateHTML("leer")}</div>`}
      ${window.Ads ? Ads.hueco("nota", { seccion: o.section, nota: o.id, evita: "seguro" }) : ""}
      ${seguroCard(o)}
      <div class="s-actions" data-acciones="${esc(o.id)}">
        <button class="s-act" data-act="me-gusta" aria-label="Me gusta"><svg viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l8.9 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8z"/></svg><span data-n="meGusta"></span></button>
        <button class="s-act" data-act="recircular" aria-label="Recircular"><svg viewBox="0 0 24 24"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg><span data-n="recirculada"></span></button>
        <button class="s-act" data-act="guardar" aria-label="Guardar"><svg viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg></button>
        <button class="s-act" data-share="${esc(notaUrl(o))}" data-title="${esc(o.title)}" aria-label="Compartir">${icon.share}</button>
        <button class="s-act principal" data-act="opinar"><svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/></svg>Opinar <span data-n="comentarios"></span></button>
        <span class="s-via">${tamixMark}</span>
      </div>
      ${siguenos()}
      <section class="s-conv" aria-label="Conversación en Tamix">
        <form class="s-compose" data-compose="${esc(o.id)}" hidden>
          <textarea maxlength="500" rows="3" placeholder="¿Qué opinas? Se publica en Tamix con enlace a la nota." aria-label="Tu opinión"></textarea>
          <div><small><span data-left>500</span> caracteres</small><button class="btn btn-accent" type="submit">Publicar</button></div>
        </form>
        <div class="s-comments" data-comments="${esc(o.id)}"></div>
      </section>
      ${show ? `<a class="s-show" href="#/programa/${esc(show.slug)}" data-story-close>${imgTag(show.poster, "")}<span><small>Programa</small><b>${esc(show.name)}</b></span></a>` : ""}
      ${next ? `<button class="s-next" data-story-go="1"><small>Siguiente</small><b>${esc(next.title)}</b>${icon.right}</button>` : `<button class="s-next" data-story-close><small>Fin</small><b>Volver a Canal 1 Play</b>${icon.right}</button>`}
    </div>`;
  }

  function fillSlide(i, active) {
    const el = track.children[i]; if (!el) return;
    if (esAd(sList[i])) {
      const sc = el.firstElementChild;
      if (!sc.dataset.k) { sc.innerHTML = `<div class="s-ad">${Ads.hueco("historia")}<p class="s-ad-hint">Desliza para seguir con las noticias ›</p></div>`; sc.dataset.k = "ad"; }
      if (active) Ads.ahora($(".ad", sc));
      return;
    }
    const o = items.get(sList[i]); if (!o) return;
    const sc = el.firstElementChild;
    const key = (active ? "a" : "p") + (conAcceso() ? 1 : 0);
    if (sc.dataset.k === key) return;
    const top = sc.scrollTop;
    sc.innerHTML = slideHTML(o, i, active);
    sc.dataset.k = key;
    sc.scrollTop = active ? top : 0;
    window.Ads?.montar(sc);
    if (active) cargarTamix(o, el);
  }

  async function cargarTamix(o, el) {
    if (!T?.configurado()) return;
    try {
      const p = await T.pieza(o);
      el.dataset.post = p.postId;
      el.dataset.tamixUrl = T.enTamix(p.slug);
      pintarEnTamix(el);
      $$("[data-n]", el).forEach((n) => { const v = p.cifras?.[n.dataset.n]; n.textContent = v ? String(v) : ""; });
      const tuyo = p.tuyo || {};
      $('[data-act="me-gusta"]', el)?.classList.toggle("on", !!tuyo.meGusta);
      $('[data-act="recircular"]', el)?.classList.toggle("on", !!tuyo.recirculada);
      $('[data-act="guardar"]', el)?.classList.toggle("on", !!tuyo.guardada);
      if (p.cifras?.comentarios) pintarComentarios(el, p.postId);
    } catch { /* sin Tamix no se pintan cifras */ }
  }
  function pintarEnTamix(el, aviso) {
    const url = el.dataset.tamixUrl; if (!url) return;
    let box = $(".s-entamix", el);
    if (!box) { box = document.createElement("div"); box.className = "s-entamix"; $("[data-comments]", el)?.before(box); }
    box.innerHTML = `${aviso ? `<p><b>${esc(aviso)}</b></p>` : ""}<a href="${esc(url)}" target="_blank" rel="noopener">${tamixMark}<span>${aviso ? "Ver tu opinión y seguir la conversación en Tamix" : "Sigue la conversación en Tamix"}</span>${icon.right}</a>`;
  }
  async function pintarComentarios(el, postId) {
    const box = $("[data-comments]", el); if (!box) return;
    try {
      const list = await T.comentarios(postId, 20);
      box.innerHTML = list.length ? `<h4>Conversación en Tamix</h4>` + list.map((c) => `<div class="s-comment"><b>${esc(c.author?.name || "Alguien en Tamix")}</b><time>${esc(timeAgo(c.createdAt))}</time><p>${esc(c.body || "")}</p></div>`).join("") : "";
    } catch { /* */ }
  }
  async function accionTamix(btn) {
    const el = btn.closest(".story-slide"); const o = items.get(el.dataset.id);
    const act = btn.dataset.act;
    if (!T?.conectado()) return pedirTamix("accion");
    if (act === "opinar") { const f = $("[data-compose]", el); f.hidden = !f.hidden; if (!f.hidden) $("textarea", f).focus(); return; }
    btn.disabled = true;
    try {
      const r = await T.accion(o, act);
      btn.classList.toggle("on");
      if (r.enTamix) { el.dataset.tamixUrl = r.enTamix; pintarEnTamix(el); }
      const n = $("[data-n]", btn); if (n && typeof r.cifra === "number") n.textContent = r.cifra || "";
      toast({ "me-gusta": "Te gusta en Tamix", recircular: "Recirculada en tu muro de Tamix", guardar: "Guardada en Tamix" }[act] || "Hecho");
    } catch (e) { toast(e.status === 401 ? "Vuelve a entrar con Tamix" : e.message); }
    btn.disabled = false;
  }
  async function publicarOpinion(form) {
    const el = form.closest(".story-slide"); const o = items.get(el.dataset.id);
    const txt = $("textarea", form).value.trim(); if (!txt) return;
    try {
      const r = await T.accion(o, "opinar", { comentario: txt });
      $("textarea", form).value = ""; form.hidden = true;
      if (r.enTamix) el.dataset.tamixUrl = r.enTamix;
      pintarEnTamix(el, "Tu opinión ya está publicada en Tamix.");
      toast("Publicado. Puedes verlo y seguir la conversación en Tamix");
      if (el.dataset.post) pintarComentarios(el, el.dataset.post);
    } catch (e) { toast(e.message); }
  }

  function renderBars() {
    const n = sList.length;
    bars.innerHTML = n <= 40 ? sList.map((x, i) => `<i class="${i < sIdx ? "done" : i === sIdx ? "on" : ""}${esAd(x) ? " ad" : ""}"></i>`).join("") : `<i class="on" style="flex:none;width:${((sIdx + 1) / n) * 100}%"></i>`;
    counter.textContent = `${sIdx + 1} / ${n}`;
    $("#storyPrev").disabled = sIdx === 0;
    $("#storyNext").disabled = sIdx === n - 1;
  }
  function activate(i) {
    i = Math.max(0, Math.min(sList.length - 1, i));
    const prev = sIdx; sIdx = i;
    const id = sList[i];
    if (esAd(id)) { [i - 1, i, i + 1].forEach((k) => fillSlide(k, k === i)); if (prev !== i && track.children[prev]) fillSlide(prev, false); renderBars(); return; }
    pushHistory(id);
    [i - 1, i, i + 1].forEach((k) => fillSlide(k, k === i));
    if (prev !== i && track.children[prev]) fillSlide(prev, false); // apaga el video de la anterior
    renderBars();
    window.history.replaceState({ story: true }, "", "/nota/" + encodeURIComponent(id));
    const o = items.get(id); document.title = `${o.title} · Canal 1 Play`;
  }
  function goTo(i, smooth = true) {
    i = Math.max(0, Math.min(sList.length - 1, i));
    track.scrollTo({ left: i * track.clientWidth, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
    if (!smooth) activate(i);
  }
  const esAd = (x) => typeof x === "string" && x.startsWith("ad:");
  function openStory(id, list) {
    if (!items.has(id)) return;
    const base = (list && list.length ? list : [id]).filter((x) => items.has(x));
    if (!base.includes(id)) base.unshift(id);
    const N = window.Ads?.cadaNotas || 4;
    sList = [];
    base.forEach((x, k) => { sList.push(x); if (window.Ads && (k + 1) % N === 0 && k < base.length - 1) sList.push("ad:" + k); });
    sReturn = location.pathname.startsWith("/nota/") ? "/" + location.hash : location.pathname + location.search + location.hash;
    lastFocus = document.activeElement;
    track.innerHTML = sList.map((x, i) => esAd(x) ? `<article class="story-slide is-ad" data-i="${i}" aria-roledescription="publicidad" aria-label="Publicidad"><div class="story-scroll" tabindex="-1"></div></article>` : slideShell(items.get(x), i)).join("");
    story.hidden = false;
    document.body.style.overflow = "hidden";
    sIdx = -1;
    requestAnimationFrame(() => { goTo(sList.indexOf(id), false); $("#storyNext").focus(); });
    if (!store.get("hintSwipe", false)) { story.classList.add("hint"); store.set("hintSwipe", true); setTimeout(() => story.classList.remove("hint"), 3200); }
  }
  function closeStory() {
    if (story.hidden) return;
    story.hidden = true; track.innerHTML = "";
    document.body.style.overflow = "";
    window.history.replaceState(null, "", sReturn.startsWith("/nota/") ? "/" : sReturn || "/");
    route(true);
    lastFocus?.focus?.();
  }
  track.addEventListener("scroll", () => {
    clearTimeout(sScrollT);
    sScrollT = setTimeout(() => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== sIdx) activate(i); }, 90);
  }, { passive: true });
  window.addEventListener("resize", () => { if (!story.hidden) goTo(sIdx, false); });
  T?.alCambiar(() => { renderCuenta(); if (!story.hidden) [sIdx - 1, sIdx, sIdx + 1].forEach((k) => fillSlide(k, k === sIdx)); });

  /* Colección: las tarjetas hermanas del mismo riel o cuadrícula. */
  function coleccionDe(el) {
    const box = el.closest(".rail, .grid, .lead, .search-results, .s-col");
    if (box?.classList.contains("lead") || box?.closest(".page")?.querySelector("#filterGrid")) {
      return $$(".page [data-open]").filter((c) => !c.closest("[hidden]")).map((c) => c.dataset.open).filter((v, i, a) => a.indexOf(v) === i);
    }
    return box ? $$("[data-open]", box).map((c) => c.dataset.open).filter((v, i, a) => a.indexOf(v) === i) : [el.dataset.open];
  }
  function openItem(id, list) { if (!modal.hidden) closeModal(); openStory(id, list); }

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
    const t = e.target.closest("[data-open],[data-tamix-entrar],[data-cuenta],[data-act],[data-story-go],[data-story-close],#storyPrev,#storyNext,#storyClose,.s-play,[data-follow],[data-rail],[data-filter],[data-share],[data-close],[data-close-search],[data-q],#jumpNow,.search a");
    if (!t) return;
    if (t.matches("[data-close-search]")) return closeSearch();
    if (t.closest(".search") && t.matches("a")) { closeSearch(); return; }
    if ("tamixEntrar" in t.dataset) return entrarConTamix();
    if ("cuenta" in t.dataset) { const s2 = T?.sesion(); openModal(`<div class="modal-text"><div class="gate">${tamixMark}<h3>${esc(s2?.lector?.nombre || "Tu cuenta")}</h3><p>${s2?.lector?.alias ? "@" + esc(s2.lector.alias) : ""}</p><a class="btn btn-ghost" href="${esc(CFG.tamix.app)}" target="_blank" rel="noopener">${icon.ext}Abrir Tamix</a><button class="linkish" data-salir>Salir de Tamix en Canal 1</button></div></div>`); return; }
    if (t.dataset.act) return accionTamix(t);
    if (t.id === "storyPrev") return goTo(sIdx - 1);
    if (t.id === "storyNext" || t.dataset.storyGo) return goTo(sIdx + 1);
    if (t.id === "storyClose") return closeStory();
    if ("storyClose" in t.dataset) { if (t.tagName === "A") { e.preventDefault(); const h = t.getAttribute("href"); story.hidden = true; track.innerHTML = ""; document.body.style.overflow = ""; window.history.replaceState(null, "", "/" + h); route(); } else closeStory(); return; }
    if (t.classList.contains("s-play")) { if (!videoLibre()) return pedirTamix("video"); const sc = t.closest(".story-scroll"); delete sc.dataset.k; fillSlide(sIdx, true); return; }
    if (t.dataset.open) { e.preventDefault(); const list = coleccionDe(t); if (!search.hidden) closeSearch(); return openItem(t.dataset.open, list); }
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
    if (e.key === "Escape") { if (!search.hidden) closeSearch(); else if (!modal.hidden) closeModal(); else closeStory(); return; }
    if (!story.hidden && modal.hidden && !/input|textarea/i.test(document.activeElement?.tagName)) {
      if (e.key === "ArrowRight") { e.preventDefault(); return goTo(sIdx + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); return goTo(sIdx - 1); }
    }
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
  window.addEventListener("hashchange", () => { closeModal(); closeSearch(); if (!story.hidden) { story.hidden = true; track.innerHTML = ""; document.body.style.overflow = ""; } route(); });
  document.addEventListener("submit", (e) => { const f = e.target.closest("[data-compose]"); if (f) { e.preventDefault(); publicarOpinion(f); } });
  document.addEventListener("input", (e) => { const f = e.target.closest("[data-compose]"); if (f) $("[data-left]", f).textContent = 500 - e.target.value.length; });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-salir]")) { T?.salir(); closeModal(); toast("Saliste de Tamix en Canal 1"); } });

  /* Refresca el "al aire" cada minuto */
  setInterval(() => {
    if ($("#onair")) { const el = $("#onair"); el.outerHTML = '<div id="onair"></div>'; renderOnAir(); }
    const lp = $("#liveProg"); const cur = schedule[onAirIndex()];
    if (lp && cur) lp.style.width = slotProgress(cur) + "%";
  }, 60000);

  const upd = new Date(D.generatedAt);
  $("#updatedAt").textContent = `Contenido actualizado: ${upd.toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}`;

  renderCuenta();
  (async () => {
    const r = await T?.completarVuelta();
    if (r?.error) toast(r.error); else if (r?.ok) toast(`Hola, ${r.lector?.nombre || r.lector?.alias || "bienvenido"}: ya estás en Tamix`);
    const m = location.pathname.match(/^\/nota\/([^/]+)/);
    route();
    if (m) { const id = decodeURIComponent(m[1]); const sec = items.get(id); const list = sec ? [...items.values()].filter((x) => x.section === sec.section && !x.youtube).map((x) => x.id) : []; openStory(id, list); }
  })();
})();
