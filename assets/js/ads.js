/* Publicidad con formatos de redes sociales.
 *
 * Formatos (y tamaños que se piden a la subasta programática):
 *   historia  9:16 a pantalla completa entre notas      [[320,480],[300,600],[300,250],'fluid']
 *   feed      tarjeta nativa dentro de rieles/cuadrículas ['fluid',[300,250]]
 *   nota      nativo dentro de la nota                  ['fluid',[300,250],[336,280]]
 *   vivo      acompañamiento de la señal en vivo        ['fluid',[300,250],[728,90]]
 * Con Google Ad Manager configurado cada espacio se pide al entrar en pantalla (carga diferida)
 * y se mide visibilidad; si la subasta queda vacía, se pinta un anuncio propio.
 */
(() => {
  "use strict";
  const CFG = (window.SITE_CONFIG || {});
  const A = CFG.anuncios || {};
  const GAM = A.gam || {};
  const R = CFG.redes || {};
  const SEG = (CFG.seguros || {}).url || "https://proteccion.canal1.com.co";
  const TAMAÑOS = {
    historia: [[320, 480], [300, 600], [300, 250], "fluid"],
    feed: ["fluid", [300, 250]],
    nota: ["fluid", [300, 250], [336, 280]],
    vivo: ["fluid", [300, 250], [728, 90]],
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const utm = (url, medio) => { const u = new URL(url); u.searchParams.set("utm_source", "canal1play"); u.searchParams.set("utm_medium", "anuncio-" + medio); return u.toString(); };

  /* Anuncios propios: solo productos y canales reales de Canal 1. */
  const PROPIOS = [
    { id: "seguro", marca: "Protección Canal 1", titulo: "Protege a tu familia hoy", texto: "Previsión exequial, bienestar y asistencias con afiliación en línea.", cta: "Compra tu seguro", url: () => utm(SEG, "propio"), fondo: "seguro", icono: "escudo" },
    { id: "tamix", marca: "Canal 1 en Tamix", titulo: "Comenta, recircula y guarda las noticias", texto: "Sigue a Canal 1 en Tamix y entra a la conversación.", cta: "Síguenos en Tamix", url: () => R.tamix || "https://tamix.app", fondo: "tamix", icono: "tamix" },
    { id: "whatsapp", marca: "Canal 1 Noticias", titulo: "Las noticias, primero en tu WhatsApp", texto: "Únete a nuestro canal y recibe lo más importante del día.", cta: "Unirme al canal", url: () => R.whatsapp, fondo: "whatsapp", icono: "whatsapp" },
    { id: "pauta", marca: "Canal 1", titulo: "Tu marca frente a toda Colombia", texto: "Televisión, digital y redes. Habla con nuestro equipo comercial.", cta: "Pauta con nosotros", url: () => "https://wa.me/573144349981?text=Hola%2C%20me%20gustar%C3%ADa%20pautar%20con%20ustedes", fondo: "pauta", icono: "megafono" },
  ];
  const ICONOS = {
    escudo: '<svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    tamix: '<img src="assets/img/tamix-icono.svg" alt="">',
    whatsapp: '<svg viewBox="0 0 24 24"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9c0 3 3 6 6 6"/></svg>',
    megafono: '<svg viewBox="0 0 24 24"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/></svg>',
  };
  let rot = Math.floor(Math.random() * PROPIOS.length);
  const siguientePropio = (evita) => { let p; do { p = PROPIOS[rot++ % PROPIOS.length]; } while (evita && p.id === evita && PROPIOS.length > 1); return p; };

  function propioHTML(formato, p) {
    const href = esc(p.url());
    if (formato === "historia") {
      return `<a class="ad-propio ad-h f-${p.fondo}" href="${href}" target="_blank" rel="noopener sponsored">
        <span class="ad-ico">${ICONOS[p.icono]}</span><small>${esc(p.marca)}</small><b>${esc(p.titulo)}</b><p>${esc(p.texto)}</p><span class="ad-cta">${esc(p.cta)}</span></a>`;
    }
    return `<a class="ad-propio ad-n f-${p.fondo}" href="${href}" target="_blank" rel="noopener sponsored">
      <span class="ad-ico">${ICONOS[p.icono]}</span><span class="ad-txt"><small>${esc(p.marca)}</small><b>${esc(p.titulo)}</b><em>${esc(p.texto)}</em></span><span class="ad-cta">${esc(p.cta)}</span></a>`;
  }

  /* ---- Google Ad Manager (GPT) ---- */
  let gptListo = null, n = 0;
  const conRed = () => !!GAM.red;
  function cargarGPT() {
    if (gptListo) return gptListo;
    gptListo = new Promise((ok) => {
      window.googletag = window.googletag || { cmd: [] };
      const s = document.createElement("script");
      s.async = true; s.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js"; s.crossOrigin = "anonymous";
      s.onerror = () => ok(false);
      document.head.appendChild(s);
      googletag.cmd.push(() => {
        const pa = googletag.pubads();
        pa.enableSingleRequest(); pa.collapseEmptyDivs(true);
        pa.setTargeting("sitio", "canal1play");
        pa.addEventListener("slotRenderEnded", (e) => {
          const el = document.getElementById(e.slot.getSlotElementId());
          if (!el) return;
          const box = el.closest(".ad");
          if (e.isEmpty) { box.classList.remove("ad-cargando"); el.innerHTML = propioHTML(box.dataset.formato, siguientePropio()); }
          else box.classList.remove("ad-cargando");
        });
        googletag.enableServices();
        ok(true);
      });
    });
    return gptListo;
  }
  async function pedirGAM(box) {
    const ok = await cargarGPT();
    const tgt = box.querySelector(".ad-slot");
    if (!ok) { tgt.innerHTML = propioHTML(box.dataset.formato, siguientePropio()); box.classList.remove("ad-cargando"); return; }
    googletag.cmd.push(() => {
      const ruta = `/${GAM.red}/${(GAM.unidades || {})[box.dataset.formato] || "canal1play/" + box.dataset.formato}`;
      const slot = googletag.defineSlot(ruta, TAMAÑOS[box.dataset.formato], tgt.id);
      if (!slot) return;
      slot.addService(googletag.pubads());
      if (box.dataset.seccion) slot.setTargeting("seccion", box.dataset.seccion);
      if (box.dataset.nota) slot.setTargeting("nota", box.dataset.nota);
      googletag.display(tgt.id);
    });
  }

  /* ---- Montaje diferido: solo al acercarse a la pantalla ---- */
  const io = "IntersectionObserver" in window ? new IntersectionObserver((ents) => {
    ents.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); llenar(e.target); } });
  }, { rootMargin: "300px 300px" }) : null;
  function llenar(box) {
    if (box.dataset.lleno) return; box.dataset.lleno = "1";
    if (conRed()) return pedirGAM(box);
    box.querySelector(".ad-slot").innerHTML = propioHTML(box.dataset.formato, siguientePropio(box.dataset.evita));
    box.classList.remove("ad-cargando");
  }

  const Ads = {
    cadaNotas: Math.max(2, A.cadaNotas || 4),
    cadaTarjetas: Math.max(3, A.cadaTarjetas || 5),
    /** Hueco publicitario. `extra`: { seccion, nota, evita }. */
    hueco(formato, extra = {}) {
      const id = "ad-" + formato + "-" + (++n);
      return `<div class="ad ad-${formato} ad-cargando" data-formato="${formato}"${extra.seccion ? ` data-seccion="${esc(extra.seccion)}"` : ""}${extra.nota ? ` data-nota="${esc(extra.nota)}"` : ""}${extra.evita ? ` data-evita="${esc(extra.evita)}"` : ""}>
        <span class="ad-label">Publicidad</span><div class="ad-slot" id="${id}"></div></div>`;
    },
    /** Llama después de pintar HTML con huecos. */
    montar(root = document) {
      root.querySelectorAll(".ad:not([data-obs])").forEach((b) => { b.dataset.obs = "1"; io ? io.observe(b) : llenar(b); });
    },
    /** Para la historia activa: se pide al instante (ya está en pantalla). */
    ahora(box) { if (box) llenar(box); },
  };
  window.Ads = Ads;
})();
