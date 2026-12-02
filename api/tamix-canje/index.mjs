// Servidor de Canal 1 ante Tamix (Lambda + Function URL).
//
// Rutas:
//   POST /canje        { codigo }        → canjea el acceso (firmado con el secreto) y devuelve el vale
//   POST /pieza        ficha de la nota  → /incrustado/pieza   (cifras y estado del lector)
//   POST /accion       ficha + accion    → /incrustado/accion  (me gusta, recircular, guardar, opinar…)
//   GET  /comentarios?postId=&limit=     → /posts/:id/comments
//
// Las llamadas a Tamix salen de aquí (servidor a servidor) en nombre del dominio de Canal 1 que
// hizo la petición, que tiene que estar en SITIOS. El vale del lector llega en `x-tamix-vale`.
// Variables: TAMIX_API, TAMIX_ALIADO (pub_…), TAMIX_LLAVE (tmx_…), TAMIX_SECRETO (tmxs_…), SITIOS.
// CORS: se configura en la Function URL, no aquí.
import { createHmac } from "node:crypto";

const API = process.env.TAMIX_API || "https://api.tamix.app";
const ALIADO = process.env.TAMIX_ALIADO;
const LLAVE = process.env.TAMIX_LLAVE;
const SECRETO = process.env.TAMIX_SECRETO;
const SITIOS = (process.env.SITIOS || "https://elgranjuego.canal1.com.co").split(",").map((s) => s.trim()).filter(Boolean);

const json = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});

const cuerpoDe = (event) => {
  const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "{}";
  return JSON.parse(raw || "{}");
};

async function aTamix(ruta, { method = "POST", origen, vale, body, firma } = {}) {
  const headers = { "content-type": "application/json" };
  if (origen) headers.origin = origen;
  if (LLAVE && ruta.startsWith("/incrustado/")) headers["x-tamix-llave"] = LLAVE;
  if (vale) headers["x-tamix-vale"] = vale;
  if (firma) headers["x-tamix-firma"] = firma;
  const r = await fetch(API + ruta, { method, headers, body: method === "GET" ? undefined : body });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, d };
}

async function canje(event) {
  if (!ALIADO || !SECRETO) return json(500, { error: "Acceso con Tamix sin configurar" });
  let codigo;
  try { codigo = cuerpoDe(event).codigo; } catch { return json(400, { error: "Cuerpo inválido" }); }
  if (typeof codigo !== "string" || codigo.length < 20 || codigo.length > 200) return json(400, { error: "Código inválido" });

  const cuerpo = JSON.stringify({ aliado: ALIADO, codigo, idEnElMedio: null });
  const firma = createHmac("sha256", SECRETO).update(cuerpo, "utf8").digest("hex");
  const { status, d } = await aTamix("/acceso/canje", { body: cuerpo, firma });
  if (status >= 400) return json(status >= 500 ? 502 : 400, { error: d.error || "No se pudo entrar con Tamix" });
  const l = d.lector || {};
  return json(200, {
    vale: d.vale,
    valeHasta: d.valeHasta,
    nuevoAqui: !!d.nuevoAqui,
    lector: { userId: l.userId, alias: l.alias, nombre: l.nombre, retratoUrl: l.retratoUrl },
  });
}

export const handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod || "GET";
  const path = (event.rawPath || event.path || "/").replace(/\/+$/, "") || "/";
  const h = Object.fromEntries(Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));

  try {
    if (method === "POST" && (path === "/" || path === "/canje")) return await canje(event);

    // Lo que sigue sólo para el sitio de Canal 1.
    const origen = h.origin;
    if (!origen || !SITIOS.includes(origen)) return json(403, { error: "Origen no permitido" });
    const vale = typeof h["x-tamix-vale"] === "string" ? h["x-tamix-vale"].slice(0, 400) : "";

    if (method === "POST" && (path === "/pieza" || path === "/accion")) {
      let body;
      try { body = JSON.stringify(cuerpoDe(event)); } catch { return json(400, { error: "Cuerpo inválido" }); }
      if (body.length > 20000) return json(413, { error: "Demasiado grande" });
      const { status, d } = await aTamix("/incrustado" + path, { origen, vale, body });
      return json(status, d);
    }

    if (method === "GET" && path === "/comentarios") {
      const q = event.queryStringParameters || {};
      const postId = String(q.postId || "");
      if (!/^post_[a-z0-9]+$/i.test(postId)) return json(400, { error: "postId inválido" });
      const limit = Math.min(50, Math.max(1, Number(q.limit) || 20));
      const { status, d } = await aTamix(`/posts/${postId}/comments?limit=${limit}`, { method: "GET" });
      return json(status, d);
    }

    return json(404, { error: "Ruta no encontrada" });
  } catch {
    return json(502, { error: "Tamix no respondió. Inténtalo de nuevo." });
  }
};
