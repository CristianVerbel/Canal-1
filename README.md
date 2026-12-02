# Canal 1 Play

Plataforma web de Canal 1: señal en vivo, programas, noticias, videos y parrilla. Se publica en **https://elgranjuego.canal1.com.co**.

## Secciones

| Sección | Detalle |
|---|---|
| **Inicio** | Destacados, "Al aire ahora", indicadores económicos y filas por programa y sección. |
| **En directo** | Señal en vivo con la guía del día. Requiere cuenta de Tamix. |
| **Programas** | Catálogo con filtros y ficha por programa. |
| **Noticias** | Nota principal y filtros por sección (`#/noticias/<Sección>`). |
| **Visor de notas** | Navegación tipo historias: al lado cambias de nota, abajo lees, flechas siempre visibles. URL propia por nota: `/nota/<id>`. |
| **Videos** | Emisiones y resúmenes. Los videos de programas requieren Tamix. |
| **Programación** | Parrilla del día en hora de Colombia. |
| **Mi lista** | Programas seguidos y vistos recientemente. |

### Tipologías de nota

`nota`, `video`, `opinion`, `exclusiva`, `en-desarrollo`, `entrevista`, `galeria`, `especial` y `aliado`. Cada una tiene su etiqueta y su plantilla en el visor.

## Publicidad (formatos de redes)

`assets/js/ads.js`: historias patrocinadas 9:16 entre notas, tarjetas nativas en rieles y cuadrículas, unidad nativa dentro de cada nota y acompañamiento del vivo. Con `anuncios.gam.red` en `config.js` se subastan en Google Ad Manager (carga diferida al entrar en pantalla); si no hay red o la subasta queda vacía, se muestran anuncios propios de Canal 1.

## Síguenos

Cada nota cierra con "Síguenos en Tamix", "Síguenos en nuestro canal de WhatsApp" y "Síguenos en Google News" (`config.js` → `redes`). En el footer, Tamix va primero.

## Tamix: acceso e interacciones

- **Muro**: la primera nota es libre; desde la segunda, leer pide entrar con Tamix. La señal en vivo y los videos de programas también.
- **Interacciones** en cada nota: me gusta, recircular, guardar, compartir y opinar (comentarios).
- **Acceso**: `GET {api}/acceso/autorizar` → vuelve a `/tamix/vuelta?codigo=…` → `api/tamix-canje` canjea el código (firmado con el secreto) y devuelve el **vale** del lector.
- Configuración pública en `assets/js/config.js` (`llave`, `servidor`). El secreto vive solo en la función `api/tamix-canje`.

## Contenido

```bash
python3 scripts/sincronizar_contenido.py
```

Genera `data/content.js`. El workflow `.github/workflows/deploy-amplify.yml` lo ejecuta y publica **cada hora** y en cada push a `main` (secretos `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY`).

## Publicación (AWS Amplify)

App `canal1-play` (`d1ak6eo49nx6qu`, us-east-1). Ver `docs/SUBDOMINIOS_CANAL1.md` para el dominio y la activación de Tamix.

```bash
AMPLIFY_APP_ID=d1ak6eo49nx6qu bash scripts/deploy_amplify.sh
```

## En local

```bash
node scripts/servidor_local.js
```

Abre <http://localhost:8080>. (Sirve `index.html` en cualquier ruta, como Amplify, para que funcione `/nota/<id>`.)

## Estructura

```
index.html                      Shell de la app
assets/css/styles.css           Estilos (Sistema de Identidad Canal 1)
assets/js/config.js             Configuración pública (Tamix, muro)
assets/js/tamix.js              Cliente de Tamix (acceso, vale, interacciones)
assets/js/app.js                Router, vistas, visor de notas, muro
data/content.js                 Contenido sincronizado
scripts/sincronizar_contenido.py
scripts/deploy_amplify.sh
api/tamix-canje/                Función de servidor del canje
proteccion/                     Protección Canal 1 (proteccion.canal1.com.co, app djn770atmtvpy)
docs/                           PDF de producto y guía de los subdominios
```

## Protección Canal 1 · Compra tu seguro

`proteccion.canal1.com.co` es el destino de "Compra tu seguro" (cada nota y la barra superior). Marketplace de seguros y asistencias operado por AFFINITY SEGUROS Y ASISTENCIAS S.A.S.; la compra se completa en somosaffinity.com conservando `utm_*` y la nota de origen.

```bash
AMPLIFY_APP_ID=djn770atmtvpy SITE_DIR=proteccion bash scripts/deploy_amplify.sh
```

---

## Redes sociales: reels y gestor de publicaciones (L1BRE)

App de generación y publicación de posts de redes sociales, adaptada para
**L1BRE**, de Canal 1 (canal1.com.co).

Parte de dos piezas de Acento Colombia (`CristianVerbel/acentocolombia`),
copiadas aquí y separadas de la marca Acento:

| Carpeta | Qué es | De dónde viene |
|---|---|---|
| `video/` | Generador de reels 1080x1920 (Python + ffmpeg) y kit para CapCut | `scripts/reels/` |
| `marca/l1bre/` | Logos, colores, fuentes y textos de L1BRE | nuevo |
| `supabase/` | Gestor de redes: cola de publicaciones, envío con ritmo a Instagram, Facebook y X, métricas y limpieza | `supabase/functions/publicador-co/` (`redes.ts` y la cola) |

Lo de Acento que **no** se copió: la redacción automática de notas con IA,
los carruseles generados a partir de notas, la pauta de Tamix, la música y los
logos de Acento.

### Flujo

1. Se arma el reel: `python3 video/reel.py guion.json salida/reel.mp4`
   (ver `video/README.md`).
2. Se suben el mp4 y la portada al bucket `redes` de Supabase.
3. Se encola la publicación (una fila por red en `publicaciones_redes`),
   insertando las filas o llamando a la función:
   ```json
   POST /functions/v1/gestor-redes
   { "encolar": { "texto": "…", "imagen_url": ["…/reel.mp4", "…/reel-portada.jpg"],
                  "redes": ["instagram", "facebook"], "destacada": false } }
   ```
4. Cada 15 minutos el gestor envía lo que toca, una pieza por red y por vuelta,
   respetando el hueco mínimo entre posts y el tope diario de cada red. Lo
   destacado sale en la primera vuelta. Lo que no salió en 6 horas caduca.

Una fila de `publicaciones_redes` es:

- **imagen**: una URL en `imagen_url`.
- **carrusel** de Instagram: varias URL, una por línea (Facebook y X usan la primera).
- **reel**: la primera URL es un `.mp4`/`.mov`; la siguiente imagen es la portada.
  `prueba = true` lo publica como reel de prueba (solo para no seguidores).
- **historia** de Instagram: texto que empieza por `[HISTORIA]`.
- `colaboradores`: hasta 3 cuentas de Instagram invitadas a colaborar.

### Puesta en marcha (Supabase)

Va en un proyecto de Supabase propio para Canal 1.

1. Aplicar `supabase/migrations/` (tablas, bucket `redes`, cron).
   Antes de la de cron, guardar en el Vault `url_proyecto`, `clave_anon` y
   `cron_secret` (ver el comentario de la migración).
2. Desplegar la función: `supabase functions deploy gestor-redes --no-verify-jwt`.
3. Secretos de Edge Functions:
   - `CRON_SECRET` (el mismo del Vault).
   - Meta: `META_PAGE_ID`, `META_PAGE_TOKEN` (token de página de larga
     duración), `META_IG_USER_ID`, opcional `META_GRAPH_VERSION`.
   - X: `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`.
   - Opcionales: `HUECO_MIN_*`, `TOPE_DIARIO_*`, `CADUCA_MIN`.
   Cada red se enciende sola cuando tiene sus credenciales.
4. Dar de alta al equipo: `insert into equipo_redes (user_id, rol) values ('<uuid>', 'admin');`

### Pendiente

- Confirmar el dominio de L1BRE (por ahora, canal1.com.co en el cierre y en
  el crédito) y si el logo existe en vector: los PNG de `marca/l1bre/` salen
  de una imagen (`marca/l1bre/original/extraer_logo.py`).
- Confirmar la tipografía: se usa Montserrat, la libre más cercana a la del logo.
- Música propia (opcional) y, si aplica, la pauta de sus anunciantes.
- Cuentas de Meta y X de Canal 1 con acceso a la API.
