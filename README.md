# Canal 1 Play

Plataforma web estilo *streaming* para Canal 1 (Colombia): señal en vivo, programas, noticias, videos y parrilla, con el contenido real de [canal1.com.co](https://canal1.com.co).

## Qué incluye

| Sección | Detalle |
|---|---|
| **Inicio** | Carrusel de destacados (noticias + programas), barra "Al aire ahora" con progreso en tiempo real, indicadores económicos y filas de contenido (Última hora, Videos, Programas, Top 10, Lo Sé Todo, Sin Carreta, Trending, Regiones…). |
| **En directo** | Reproductor de la señal en vivo (YouTube del canal) + guía del día que marca lo que está al aire. |
| **Programas** | Catálogo con filtro por categoría y ficha de cada programa (banner, horarios, episodios y notas, "Más como este"). |
| **Noticias** | Nota principal + filtro por sección. Cada nota abre un resumen y enlaza a la publicación original. |
| **Videos** | Emisiones y resúmenes reproducibles dentro de la página. |
| **Programación** | Parrilla del día en hora de Colombia, con lo que está al aire resaltado. |
| **Mi lista** | Seguir programas y "Seguir viendo", guardado en el navegador (sin registro). |

Mejoras frente a un portal de streaming tradicional: sin muro de registro, búsqueda instantánea (tecla `/` o `Ctrl+K`), "al aire ahora" calculado con la parrilla real, compartir nativo, barra de navegación inferior en móvil, navegación por teclado, `prefers-reduced-motion`, instalable como PWA y cero dependencias (HTML + CSS + JS).

## Actualizar el contenido

```bash
python3 scripts/fetch_canal1.py
```

Genera `data/content.js` a partir de los datos públicos de canal1.com.co. Solo guarda metadatos (títulos, entradillas, URLs de imágenes, horarios, IDs de video); el cuerpo de las notas no se copia y cada tarjeta enlaza al original. Puede programarse (cron / GitHub Actions) para mantener el sitio al día.

## Publicación (AWS Amplify)

Sitio publicado en **https://main.d1ak6eo49nx6qu.amplifyapp.com** (app `canal1-play`, región `us-east-1`).

- `scripts/deploy_amplify.sh` empaqueta solo los archivos web y los sube a Amplify.
- `.github/workflows/deploy-amplify.yml` vuelve a traer el contenido de canal1.com.co y publica **cada hora** y en cada push a `main`. Necesita los secretos `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY` en el repositorio.

```bash
AMPLIFY_APP_ID=d1ak6eo49nx6qu bash scripts/deploy_amplify.sh
```

## Ejecutar en local

```bash
python3 -m http.server 8000
```

Luego abre <http://localhost:8000>. Es un sitio estático: se puede publicar tal cual en GitHub Pages, Netlify, Vercel, etc.

## Estructura

```
index.html              # Shell de la app
assets/css/styles.css   # Estilos
assets/js/app.js        # Router, vistas, reproductor, búsqueda, Mi lista
data/content.js         # Contenido generado (no editar a mano)
scripts/fetch_canal1.py # Scraper de canal1.com.co
```
