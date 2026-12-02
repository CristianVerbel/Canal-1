// Canje del acceso con Tamix (Lambda + Function URL).
// Recibe { codigo } desde el navegador, firma el canje con el secreto de Canal 1
// y devuelve al navegador solo lo necesario: el vale y la identidad pública del lector.
// Variables: TAMIX_API, TAMIX_ALIADO (pub_…), TAMIX_SECRETO (tmxs_…).
// CORS: se configura en la Function URL (orígenes del sitio), no aquí.
import { createHmac } from "node:crypto";

const API = process.env.TAMIX_API || "https://api.tamix.app";
const ALIADO = process.env.TAMIX_ALIADO;
const SECRETO = process.env.TAMIX_SECRETO;

const json = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  if ((event.requestContext?.http?.method || event.httpMethod) !== "POST") return json(405, { error: "Método no permitido" });
  if (!ALIADO || !SECRETO) return json(500, { error: "Acceso con Tamix sin configurar" });

  let codigo;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "{}";
    codigo = JSON.parse(raw).codigo;
  } catch { return json(400, { error: "Cuerpo inválido" }); }
  if (typeof codigo !== "string" || codigo.length < 20 || codigo.length > 200) return json(400, { error: "Código inválido" });

  const cuerpo = JSON.stringify({ aliado: ALIADO, codigo, idEnElMedio: null });
  const firma = createHmac("sha256", SECRETO).update(cuerpo, "utf8").digest("hex");

  try {
    const r = await fetch(`${API}/acceso/canje`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-tamix-firma": firma },
      body: cuerpo,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return json(r.status >= 500 ? 502 : 400, { error: d.error || "No se pudo entrar con Tamix" });
    const l = d.lector || {};
    return json(200, {
      vale: d.vale,
      valeHasta: d.valeHasta,
      nuevoAqui: !!d.nuevoAqui,
      lector: { userId: l.userId, alias: l.alias, nombre: l.nombre, retratoUrl: l.retratoUrl },
    });
  } catch {
    return json(502, { error: "Tamix no respondió. Inténtalo de nuevo." });
  }
};
