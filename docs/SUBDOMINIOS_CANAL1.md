# Tarea para Claude Code: poner en el aire `elgranjuego.canal1.com.co` y `proteccion.canal1.com.co`

> Copia este archivo completo como mensaje a Claude Code, en una sesión que tenga el repo
> `CristianVerbel/Canal-1` y credenciales de AWS de la **cuenta de Canal 1** (la que tiene la zona
> `canal1.com.co` en Route 53). Para el paso de Tamix hace falta además una sesión de
> **administrador de Tamix** (rutas `/admin/*`).

---

## Objetivo

1. Que **https://elgranjuego.canal1.com.co** sirva Canal 1 Play (app de AWS Amplify `canal1-play`)
   con HTTPS, y que el acceso con Tamix (muro, en vivo, videos de programas, me gusta, recircular,
   guardar, opinar) funcione en producción.
2. Que **https://proteccion.canal1.com.co** sirva Protección Canal 1 (app `canal1-proteccion`): el
   destino de **"Compra tu seguro"**, presente en todas las notas y en la barra superior. Es el
   marketplace de seguros y asistencias operado por **AFFINITY SEGUROS Y ASISTENCIAS S.A.S.**
   (NIT 901.590.301-0); la compra y afiliación se completan en **somosaffinity.com**, con la campaña
   (`utm_*`) y la nota de origen (`utm_content=nota-<id>`).

## Lo que ya está hecho (no repetir)

| Pieza | Estado |
|---|---|
| App Amplify `canal1-play` | `appId d1ak6eo49nx6qu`, región `us-east-1`, rama `main`, sitio en `https://main.d1ak6eo49nx6qu.amplifyapp.com` |
| Dominio en Amplify | Asociación `canal1.com.co` creada con el prefijo `elgranjuego` → `main`. Estado: `PENDING_VERIFICATION` |
| App Amplify `canal1-proteccion` | `appId djn770atmtvpy`, us-east-1, rama `main`, sitio en `https://main.djn770atmtvpy.amplifyapp.com` (carpeta `proteccion/`) |
| Dominio de Protección | Asociación `canal1.com.co` con el prefijo `proteccion` → `main`. Estado: `PENDING_VERIFICATION` |
| "Compra tu seguro" | Tarjeta en cada nota del visor + botón en la barra superior → `proteccion.canal1.com.co` (configurable en `assets/js/config.js` → `seguros`) |
| Reescritura SPA | Regla regex de Amplify: toda ruta sin extensión de archivo → `/index.html` (200). Necesaria para `/nota/<id>` y `/tamix/vuelta` |
| Footer | Igual al de canal1.com.co (app, secciones, programas, redes, pauta, documentos legales, TDT) + "Con tecnología de" y el logo de Catalítico, sutil, enlazado a catalitico.biz |
| Tamix: aliado | **Activo en producción** (2 dic 2026): `@canal1col` (`pub_39b0d85a18994f5195f628`), puertas `acceso` + `incrustado`, vueltas y orígenes de `elgranjuego.canal1.com.co` y `main.d1ak6eo49nx6qu.amplifyapp.com`. Llave pública `tmx_690b03ee0f8aa47732e52ce115eab4ea` |
| Tamix: función de canje | **Desplegada**: Lambda `canal1-play-tamix-canje` (us-east-1), URL `https://xqxh4ufkgk2ufib6dvvm5uhxqm0rxzhs.lambda-url.us-east-1.on.aws/`. El secreto vive solo en sus variables de entorno |
| Cliente Tamix | `assets/js/config.js` ya tiene `llave` y `servidor`. Cifras, acciones y comentarios pasan por `api/tamix-canje` (rutas `/canje`, `/pieza`, `/accion`, `/comentarios`) porque el API Gateway de Tamix sólo admite por CORS su lista fija `origenesPermitidos` (`social-infra/sst.config.ts`) y no los orígenes de aliados |

## Datos fijos

```
APP_ID=d1ak6eo49nx6qu
REGION_AMPLIFY=us-east-1
DOMINIO=canal1.com.co
SUBDOMINIO=elgranjuego.canal1.com.co
SUBDOMINIO_SEGUROS=proteccion.canal1.com.co
APP_ID_SEGUROS=djn770atmtvpy
SITIO=https://elgranjuego.canal1.com.co
VUELTA_TAMIX=https://elgranjuego.canal1.com.co/tamix/vuelta
TAMIX_API=https://api.tamix.app
```

---

## Paso 1 · DNS en la cuenta de Canal 1 (Route 53)

La zona `canal1.com.co` **no** está en la cuenta de AWS donde vive Amplify: está en la de Canal 1
(NS `ns-217.awsdns-27.com`, `ns-1356.awsdns-41.org`, `ns-516.awsdns-00.net`,
`ns-2044.awsdns-63.co.uk`). Por eso Amplify no puede crear los registros solo.

1. Confirma los registros vigentes (pueden cambiar si se recrea la asociación). Esto se corre con
   las credenciales de la cuenta **donde está Amplify**:

   ```bash
   aws amplify get-domain-association --region us-east-1 \
     --app-id d1ak6eo49nx6qu --domain-name canal1.com.co \
     --query '[domainAssociation.domainStatus, domainAssociation.certificateVerificationDNSRecord, domainAssociation.subDomains[0].dnsRecord]' \
     --output text
   ```

   Valores al crear la asociación (2 dic 2026):

   | Para qué | Nombre | Tipo | Valor |
   |---|---|---|---|
   | Validar el certificado (ACM) | `_41563670ccc65f0e59110054b49e7f48.canal1.com.co.` | CNAME | `_24663bbb614b91eff4cb9a92315c0199.wzccmgtwzk.acm-validations.aws.` |
   | Canal 1 Play | `elgranjuego.canal1.com.co.` | CNAME | `d18ki1bu7liuhi.cloudfront.net` |
   | Protección Canal 1 | `proteccion.canal1.com.co.` | CNAME | `d4vmtw2l7n891.cloudfront.net` |

   El registro de validación del certificado es el mismo para las dos apps. Confirma el de
   Protección con el mismo comando cambiando `--app-id djn770atmtvpy`.

2. Con las credenciales de la cuenta **de Canal 1**, crea los dos registros. **No toques ningún
   otro registro de la zona** (el apex y `www` sirven el sitio principal):

   ```bash
   ZONA=$(aws route53 list-hosted-zones-by-name --dns-name canal1.com.co \
     --query 'HostedZones[0].Id' --output text | sed 's|/hostedzone/||')

   cat > /tmp/elgranjuego-dns.json <<'JSON'
   {
     "Comment": "Canal 1 Play y Protección Canal 1 (Amplify)",
     "Changes": [
       { "Action": "UPSERT", "ResourceRecordSet": {
           "Name": "_41563670ccc65f0e59110054b49e7f48.canal1.com.co.", "Type": "CNAME", "TTL": 300,
           "ResourceRecords": [{ "Value": "_24663bbb614b91eff4cb9a92315c0199.wzccmgtwzk.acm-validations.aws." }] } },
       { "Action": "UPSERT", "ResourceRecordSet": {
           "Name": "elgranjuego.canal1.com.co.", "Type": "CNAME", "TTL": 300,
           "ResourceRecords": [{ "Value": "d18ki1bu7liuhi.cloudfront.net" }] } },
       { "Action": "UPSERT", "ResourceRecordSet": {
           "Name": "proteccion.canal1.com.co.", "Type": "CNAME", "TTL": 300,
           "ResourceRecords": [{ "Value": "d4vmtw2l7n891.cloudfront.net" }] } }
     ]
   }
   JSON

   # Antes de aplicar: verifica que no existan ya registros elgranjuego/proteccion con otro valor.
   aws route53 list-resource-record-sets --hosted-zone-id "$ZONA" \
     --query "ResourceRecordSets[?starts_with(Name, 'elgranjuego.') || starts_with(Name, 'proteccion.')]"

   aws route53 change-resource-record-sets --hosted-zone-id "$ZONA" \
     --change-batch file:///tmp/elgranjuego-dns.json
   ```

   Si no hay credenciales de la cuenta de Canal 1, **para** y entrega la tabla de arriba a quien
   administre el DNS de Canal 1. No intentes otra vía.

3. Espera a que Amplify valide (de 5 a 30 min) hasta que el estado sea `AVAILABLE`:

   ```bash
   until [ "$(aws amplify get-domain-association --region us-east-1 --app-id d1ak6eo49nx6qu \
     --domain-name canal1.com.co --query domainAssociation.domainStatus --output text)" = "AVAILABLE" ]; do sleep 30; done
   curl -sI https://elgranjuego.canal1.com.co | head -1   # HTTP/2 200
   ```

   Repite la espera con `--app-id djn770atmtvpy` y comprueba `curl -sI https://proteccion.canal1.com.co`.

> **Pasos 2 y 3 ya están hechos.** Solo se repiten para rotar llaves (`POST /admin/aliados/canal1col/llaves`)
> o para añadir un dominio nuevo: se manda la lista completa de `vueltas` y `origenes`.

## Paso 2 · Canal 1 como aliado de Tamix

Con sesión de **administrador de Tamix** (Bearer de un admin). La publicación de Canal 1 en Tamix
debe existir y estar verificada; anota su `handle` (ej. `canal1`).

```bash
TAMIX=https://api.tamix.app
H="authorization: Bearer $TAMIX_ADMIN_TOKEN"

# Alta / contrato: puertas, vuelta del acceso y orígenes desde donde llama el sitio
curl -sS -X PUT "$TAMIX/admin/aliados/canal1col" -H "$H" -H 'content-type: application/json' -d '{
  "nombre": "Canal 1",
  "estado": "activo",
  "puertas": ["acceso", "incrustado"],
  "vueltas": ["https://elgranjuego.canal1.com.co/tamix/vuelta"],
  "origenes": ["https://elgranjuego.canal1.com.co", "https://main.d1ak6eo49nx6qu.amplifyapp.com"]
}'
# Revisa que vueltasRechazadas y origenesRechazados vengan vacíos. Anota publicationId (pub_…).

# Llaves: clavePublica (tmx_…) va al sitio; secreto (tmxs_…) SOLO a la función de canje.
curl -sS -X POST "$TAMIX/admin/aliados/canal1col/llaves" -H "$H" -H 'content-type: application/json' -d '{"que":"ambas"}'
```

El secreto se muestra una sola vez: guárdalo directo en el paso 3, no lo pegues en archivos, chats
ni commits.

## Paso 3 · Desplegar la función de canje (cuenta de Amplify, us-east-1)

```bash
cd api/tamix-canje && zip -q /tmp/tamix-canje.zip index.mjs package.json && cd -

aws iam create-role --role-name canal1-play-tamix-canje \
  --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
aws iam attach-role-policy --role-name canal1-play-tamix-canje \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
sleep 10

ROL=$(aws iam get-role --role-name canal1-play-tamix-canje --query Role.Arn --output text)
aws lambda create-function --region us-east-1 --function-name canal1-play-tamix-canje \
  --runtime nodejs20.x --handler index.handler --role "$ROL" --timeout 10 --memory-size 128 \
  --zip-file fileb:///tmp/tamix-canje.zip \
  --environment "Variables={TAMIX_API=https://api.tamix.app,TAMIX_ALIADO=pub_XXXX,TAMIX_SECRETO=tmxs_XXXX}"

aws lambda create-function-url-config --region us-east-1 --function-name canal1-play-tamix-canje \
  --auth-type NONE \
  --cors '{"AllowOrigins":["https://elgranjuego.canal1.com.co","https://main.d1ak6eo49nx6qu.amplifyapp.com"],"AllowMethods":["POST"],"AllowHeaders":["content-type"],"MaxAge":3600}'
aws lambda add-permission --region us-east-1 --function-name canal1-play-tamix-canje \
  --statement-id url-publica --action lambda:InvokeFunctionUrl --principal '*' --function-url-auth-type NONE

aws lambda get-function-url-config --region us-east-1 --function-name canal1-play-tamix-canje --query FunctionUrl --output text
```

Sustituye `pub_XXXX` y `tmxs_XXXX` con los valores reales del paso 2, sin escribirlos en ningún
archivo del repo.

## Paso 4 · Configurar el sitio y publicar

1. En `assets/js/config.js` pon:
   - `tamix.llave`: la `clavePublica` (`tmx_…`).
   - `tamix.servidor`: la Function URL del paso 3 (sin barra final).
2. Commit en una rama, PR a `main` y merge. El workflow `deploy-amplify.yml` sincroniza el
   contenido y publica; si sus secretos aún no están, publica a mano:

   ```bash
   AMPLIFY_APP_ID=d1ak6eo49nx6qu bash scripts/deploy_amplify.sh
   AMPLIFY_APP_ID=djn770atmtvpy SITE_DIR=proteccion bash scripts/deploy_amplify.sh   # Protección
   ```
3. Para que la actualización horaria funcione, el repo necesita los secretos de Actions
   `AWS_ACCESS_KEY_ID` y `AWS_SECRET_ACCESS_KEY` de un usuario IAM con permiso **solo** sobre
   Amplify en esa app (`amplify:CreateDeployment`, `amplify:StartDeployment`, `amplify:GetJob`,
   `amplify:GetBranch`, `amplify:CreateBranch`).

## Paso 4b · Publicidad y redes (`assets/js/config.js`)

- `anuncios.gam.red`: código de red de Google Ad Manager de Canal 1. Crea en GAM las unidades
  `canal1play/historia` (320x480, 300x600, 300x250, fluid), `canal1play/feed` (fluid, 300x250),
  `canal1play/nota` (fluid, 300x250, 336x280) y `canal1play/vivo` (fluid, 300x250, 728x90).
  Segmentación enviada: `sitio=canal1play`, `seccion`, `nota`. Sin red o con subasta vacía se
  muestran anuncios propios (Protección, Tamix, WhatsApp, Pauta con nosotros).
- Si se usan otras redes programáticas (Prebid/header bidding), van delante de GAM con esas mismas
  unidades; no hace falta tocar el HTML.
- `redes.tamix`: perfil real de Canal 1 en Tamix (`https://tamix.app/@canal1col`).
- `redes.googleNews`: URL de la publicación de Canal 1 en Google News (`news.google.com/publications/…`).
- Frecuencias: `anuncios.cadaNotas` (historia patrocinada cada N notas en el visor) y
  `anuncios.cadaTarjetas` (cuadrículas). En rieles hay una tarjeta patrocinada en la 3.ª posición.
- Agrega `ads.txt` en la raíz de `elgranjuego.canal1.com.co` con las líneas de los vendedores
  autorizados que entregue el equipo de programática (sin él, la demanda programática cae).

## Paso 5 · Verificación (todo debe pasar)

- [ ] `https://elgranjuego.canal1.com.co` responde 200 con certificado válido.
- [ ] `https://elgranjuego.canal1.com.co/nota/<id>` abre el visor en esa nota (reescritura SPA).
- [ ] Visor: deslizar o usar las flechas cambia de nota; bajar hace scroll en la nota; la barra de
      progreso y el contador `n / total` se actualizan; `Esc` cierra.
- [ ] Muro: en una ventana privada, la primera nota se lee completa; la segunda muestra
      "Sigue leyendo con Tamix"; al volver a la primera sigue libre.
- [ ] En vivo y un video de programa piden Tamix sin sesión.
- [ ] "Entrar con Tamix" lleva a `api.tamix.app/acceso/autorizar`, vuelve a `/tamix/vuelta` y
      deja la sesión (aparece el avatar arriba a la derecha).
- [ ] Con sesión: me gusta, recircular, guardar y opinar responden `hecho: true` y la opinión
      aparece en la conversación de la nota.
- [ ] Footer con todas las secciones de canal1.com.co y "Con tecnología de" + logo de Catalítico → catalitico.biz.
- [ ] `https://proteccion.canal1.com.co` responde 200 con certificado válido.
- [ ] Cada nota del visor y la barra superior muestran "Compra tu seguro" → `proteccion.canal1.com.co`
      con `utm_source=canal1play`, `utm_medium` (`nota`/`barra`) y `nota=<id>`.
- [ ] En Protección, "Ver planes y precios" lleva a `somosaffinity.com/exequial` con los `utm_*` y
      `utm_content=nota-<id>` cuando se llega desde una nota.
- [ ] Cada nota muestra, en este orden: unidad nativa, "Compra tu seguro", acciones de Tamix y los
      botones "Síguenos en Tamix", "Síguenos en nuestro canal de WhatsApp" y "Síguenos en Google News".
- [ ] En el visor aparece una historia patrocinada 9:16 cada 4 notas, marcada como "Publicidad".
- [ ] En el footer, Tamix es la primera red social.
- [ ] Con `anuncios.gam.red` puesto, las unidades llenan con demanda real y los huecos vacíos caen
      en anuncios propios.
- [ ] Ningún texto visible ni comentario del código menciona procedencia, "demo" o "vista previa".

## Reglas

- No modificar otros registros de la zona `canal1.com.co`.
- Ningún secreto (`tmxs_…`, claves AWS, tokens) en el repo, en commits ni en logs.
- No hacer push directo a `main`: rama + PR.
- Si algo falla con 4xx de Tamix, leer el campo `error` y corregir; no reintentar en bucle.
