/* Configuración pública del sitio. Nada de aquí es secreto.
 *
 * Tamix (acceso + interacciones):
 *  - llave:    llave PÚBLICA de Canal 1 en Tamix (tmx_…).
 *  - servidor: servidor de Canal 1 ante Tamix (api/tamix-canje): canje del acceso, cifras,
 *              acciones y comentarios. El secreto tmxs_… vive SOLO allí, nunca aquí.
 */
window.SITE_CONFIG = {
  dominio: "https://elgranjuego.canal1.com.co",
  tamix: {
    api: "https://api.tamix.app",
    app: "https://tamix.app",
    llave: "tmx_690b03ee0f8aa47732e52ce115eab4ea",
    servidor: "https://xqxh4ufkgk2ufib6dvvm5uhxqm0rxzhs.lambda-url.us-east-1.on.aws",
  },
  seguros: {
    url: "https://proteccion.canal1.com.co",
    texto: "Compra tu seguro",
  },
  redes: {
    tamix: "https://tamix.app/@canal1col",
    whatsapp: "https://whatsapp.com/channel/0029VZzeUDc4CrfayhXkDn2X",
    googleNews: "https://news.google.com/search?q=Canal%201%20Noticias&hl=es-419&gl=CO&ceid=CO%3Aes-419",
  },
  /* Publicidad. Con `gam.red` (código de red de Google Ad Manager) cada espacio se subasta;
   * si queda vacío o no hay red, se muestran anuncios propios de Canal 1. */
  anuncios: {
    gam: {
      red: "",
      unidades: {
        historia: "canal1play/historia",   // 9:16 entre notas del visor
        feed: "canal1play/feed",           // tarjeta nativa en rieles y cuadrículas
        nota: "canal1play/nota",           // nativo dentro de la nota
        vivo: "canal1play/vivo",           // acompañamiento de la señal en vivo
      },
    },
    cadaNotas: 4,      // una historia patrocinada cada N notas
    cadaTarjetas: 5,   // una tarjeta patrocinada cada N tarjetas
  },
  muro: {
    notasLibres: 1,        // la primera nota siempre es libre
    envivoConCuenta: true, // la señal en vivo pide Tamix
    videosConCuenta: true, // los videos de programas piden Tamix
  },
};
