/* Cliente de Tamix para Canal 1 Play.
 *
 * Acceso de medios aliados de Tamix:
 *   1. Entrar:  GET  {api}/acceso/autorizar?clave=&vuelta=&state=   (pantalla de Tamix)
 *   2. Vuelta:  {vuelta}?codigo=…&state=…  →  POST {servidor}/canje {codigo}  →  { lector, vale, valeHasta }
 *   3. Botones: POST {servidor}/pieza | /accion, GET {servidor}/comentarios — el servidor de Canal 1
 *      (api/tamix-canje) habla con Tamix en nombre del sitio; el vale viaja en x-tamix-vale.
 * El vale sólo sirve para las acciones de este medio: no es la sesión de Tamix del lector.
 */
(() => {
  "use strict";
  const C = (window.SITE_CONFIG || {}).tamix || {};
  const K = { vale: "tamix.vale", hasta: "tamix.valeHasta", lector: "tamix.lector", state: "tamix.state", volver: "tamix.volver" };
  const ls = {
    get(k) { try { return localStorage.getItem(k) || ""; } catch { return ""; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* modo privado */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* */ } },
  };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => { try { fn(Tamix.sesion()); } catch { /* */ } });

  const Tamix = {
    configurado: () => !!(C.llave && C.servidor),
    base: () => String(C.servidor || "").replace(/\/+$/, ""),
    vuelta: () => location.origin + "/tamix/vuelta",

    sesion() {
      const vale = ls.get(K.vale);
      const hasta = Date.parse(ls.get(K.hasta) || "") || 0;
      if (!vale || (hasta && hasta < Date.now())) return null;
      let lector = null;
      try { lector = JSON.parse(ls.get(K.lector) || "null"); } catch { /* */ }
      return { vale, hasta, lector };
    },
    conectado() { return !!Tamix.sesion(); },
    alCambiar(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** Lleva a la pantalla de acceso de Tamix y vuelve a donde estaba. */
    entrar(volverA = location.href) {
      const state = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)) ;
      ls.set(K.state, state);
      ls.set(K.volver, volverA);
      const u = new URL(C.api + "/acceso/autorizar");
      u.searchParams.set("clave", C.llave || "");
      u.searchParams.set("vuelta", Tamix.vuelta());
      u.searchParams.set("state", state);
      location.assign(u.toString());
    },

    salir() { [K.vale, K.hasta, K.lector].forEach(ls.del); emit(); },

    /** Llamar al cargar: si venimos de Tamix con ?codigo=, lo canjea. */
    async completarVuelta() {
      if (location.pathname !== "/tamix/vuelta") return null;
      const q = new URLSearchParams(location.search);
      const codigo = q.get("codigo"), state = q.get("state");
      const volver = ls.get(K.volver) || "/";
      const esperado = ls.get(K.state);
      ls.del(K.state); ls.del(K.volver);
      const ir = (u) => history.replaceState(null, "", new URL(u, location.origin).pathname === "/tamix/vuelta" ? "/" : u);
      if (!codigo || !esperado || state !== esperado) { ir(volver); return { error: "La vuelta de Tamix no es válida. Vuelve a intentarlo." }; }
      try {
        const r = await fetch(Tamix.base() + "/canje", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ codigo }) });
        const d = await r.json();
        if (!r.ok || !d.vale) throw new Error(d.error || "No se pudo entrar");
        ls.set(K.vale, d.vale);
        ls.set(K.hasta, d.valeHasta || "");
        ls.set(K.lector, JSON.stringify(d.lector || null));
        ir(volver); emit();
        return { ok: true, lector: d.lector };
      } catch (e) { ir(volver); return { error: e.message }; }
    },

    async pedir(ruta, cuerpo) {
      const h = { "content-type": "application/json" };
      const s = Tamix.sesion(); if (s) h["x-tamix-vale"] = s.vale;
      const r = await fetch(Tamix.base() + ruta, { method: "POST", headers: h, body: JSON.stringify(cuerpo) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { Tamix.salir(); }
      if (!r.ok) throw Object.assign(new Error(d.error || "No se pudo"), { status: r.status });
      return d;
    },
    /** Ficha que Tamix espeja: la URL es la de la nota en ESTE sitio (mismo origen). */
    ficha(n) {
      return { url: location.origin + "/nota/" + encodeURIComponent(n.id), titulo: n.title, resumen: n.teaser || "", portadaUrl: n.image || "", autor: n.author || "", publicadoEn: n.date ? new Date(/Z|[+-]\d\d:?\d\d$/.test(n.date) ? n.date : n.date + "-05:00").toISOString() : "" };
    },
    pieza(n) { return Tamix.pedir("/pieza", Tamix.ficha(n)); },
    accion(n, accion, extra = {}) { return Tamix.pedir("/accion", { ...Tamix.ficha(n), accion, ...extra }); },
    enTamix(slug) { return slug ? `${C.app || "https://tamix.app"}/post/${encodeURIComponent(slug)}` : ""; },
    async comentarios(postId, limit = 20) {
      const r = await fetch(`${Tamix.base()}/comentarios?postId=${encodeURIComponent(postId)}&limit=${limit}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "No se pudo");
      return Array.isArray(d.items) ? d.items : [];
    },
  };
  window.Tamix = Tamix;
})();
