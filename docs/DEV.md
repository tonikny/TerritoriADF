# Guia de Desenvolupament Local

Aquesta guia cobreix **desenvolupament local**. Per a altres entorns i temes específics, consulta el mapa de documentació.

## Mapa de documentació

| Document                         | Contingut                                                                                                        | Quan usar-lo                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `README.md`                      | Visió general, característiques, stack i resum OSM                                                               | Presentació ràpida del projecte                  |
| `docs/DEV.md`                    | **Aquest fitxer**: setup local, execució, variables, MQTT dev, Telegram dev, OSM quickref, API i troubleshooting | Desenvolupar en local                            |
| `docs/ARCHITECTURE.md`           | Estructura de fitxers, motors MapLibre/Leaflet, contracte del mapa, controls i tests                             | Entendre el codi o afegir funcionalitats de mapa |
| `local-doc/ops/deploy.md`        | Deploy producció amb Docker, backups, Telegram prod i MQTT prod resum                                            | Pujar a servidor                                 |
| `docs/OSM_SYNC.md`               | Sincronització bidireccional OSM completa (fluxos, UI, conflictes, validació, API)                               | Treballar amb OSM a fons                         |
| `local-doc/ops/mqtt.md`          | MQTT producció: TLS, certs, Dynamic Security, `init-dynsec.py`, permisos `mosquitto/data`                        | Configurar Mosquitto en prod                     |
| `local-doc/ops/migration.md`     | Migrar una instància: identitat de la pila i canvi de domini, amb rollback                                       | Canviar de servidor o d'instància                |
| `local-doc/ops/backups.md`       | Backups automàtics: scripts, cron, rotació, restauració i verificació                                            | Configurar o recuperar còpies                    |
| `local-doc/ops/domain-change.md` | Canviar domini, ubicació o nom; renombrar backups i canvis de MQTT/estat                                         | Moure o renombrar el desplegament                |
| `AGENTS.md`                      | Arquitectura, model ADF-centric, rols/permisos i convencions per agents                                          | Context ràpid per a IA/col·laboradors            |
| `back/.env.example`              | Referència canònica de totes les variables d'entorn del backend                                                  | Consultar valors per defecte                     |

> Els fitxers de `local-doc/` — desplegament, migració, domini, MQTT de producció, backups i auditories — viuen al repositori privat `TerritoriADF-doc`, niat com a repositori independent; no es versionen aquí. `AGENTS.md` de l'arrel és un enllaç a `local-doc/AGENTS.md`.

---

## 1. Requisits

- **Node.js 26.15.0** i **npm**. La versió té una sola font: `.nvmrc` (i `engines: >=26` a `package.json`). `.npmrc` porta `engine-strict=true`, així que `npm install`/`npm ci` **fallen amb `EBADENGINE`** si el Node del shell no compleix el mínim, en lloc d'instal·lar en silenci amb una versió no verificada (`better-sqlite3` és natiu). Comprova-ho amb `node -v` i canvia amb `nvm use` / `fnm use`, que llegeixen `.nvmrc`. El CI (`.github/workflows/ci.yml`, `node-version-file: .nvmrc`) i les imatges Docker (`node:26.15-alpine`) fan servir exactament aquesta versió.
- **Docker** i **Docker Compose** (per `mqtt:up` i `docker:up`)
- **Python 3** (per `scripts/init-dynsec.py` → `mqtt:sync-dynsec` / `mqtt:regen-dynsec`)
- **Git**

---

## 2. Instal·lació ràpida

```bash
cp back/.env.example back/.env
npm run mosquitto:render -- --dev   # conf local en clar (mai a producció)
npm ci                 # instal·la els workspaces front + back des del lock de l'arrel
npm run db:setup       # db:reset + db:seed + db:import-osm + update:boundaries
npm run mqtt:sync-dynsec
```

**Nota `npm ci` i `packages/contracts`:** el paquet compartit té `postinstall: npm run build`, així que qualsevol `npm ci`/`npm install` de l'arrel el compila abans de res. És deliberat: els tests i el `tsc` de `front/` i `back/` resolen `@territoriadf/contracts` des de `dist/`, i així `npm ci && npm test -w front` funciona sense passos previs. Els scripts de l'arrel (`dev`, `build`, `typecheck`) el tornen a compilar explícitament, de manera que un `dist/` veloç no amaga errors: si el paquet no compila, el seu `build` falla. Les imatges Docker i `scripts/deploy/update.sh` no en depenen (`npm ci --ignore-scripts`).

**Nota `@vitest/coverage-v8` i l'arrel:** `@vitest/coverage-v8` ha de quedar instal·lat a `node_modules/`, al costat de `vitest`, i qui ho garanteix és la declaració a les `devDependencies` de l'arrel. Els workspaces `front/` i `back/` també el declaren (és el seu proveïdor de cobertura), però Vitest carrega el proveïdor **relatiu a la seva pròpia instal·lació**, no a la del workspace que executa el test: si npm l'anida a `front/node_modules/` o `back/node_modules/` mentre `vitest` queda a l'arrel, `npm run test:coverage -w front` i `npm run test:coverage -w back` fallen abans d'executar cap test amb `Cannot find package '@vitest/coverage-v8'` (`ERR_MODULE_NOT_FOUND`), i els jobs de cobertura del CI es posen vermells. És el que va passar amb el salt de Vitest 5.1.1 → 5.1.2: el lock regenerat per Dependabot va deixar el paquet anidat a cada workspace. Comprovació: al `package-lock.json` hi ha d'haver l'entrada `node_modules/@vitest/coverage-v8` i cap còpia sota `front/node_modules/` ni `back/node_modules/`; si no hi és, un `npm install` de l'arrel la torna a generar (l'arrel la declara) i `npm ci` la instal·la. Ara mateix les tres declaracions resolen a la mateixa 5.1.2 (`front/` i `back/` demanen `^5.1.1`, l'arrel `^5.1.2`) i al lock hi ha una sola còpia; si cal pujar Vitest, puja alhora la declaració de l'arrel i les dels workspaces, perquè és la de l'arrel la que impedeix que el paquet torni a anar anidat.

**Nota `mqtt:sync-dynsec`:** genera `mosquitto/data/dynamic-security.json` llegint les contrasenyes MQTT de `back/.env` (`MQTT_ADMIN_PASSWORD`, `MQTT_BACKEND_PASSWORD` i opcionals `MQTT_ADMIN_USERNAME`/`MQTT_BACKEND_USERNAME`, per defecte `admin`/`backend`). Cal executar-ho **abans** de `npm run mqtt:up`. El plugin Dynamic Security llegeix aquest JSON en arrencar; sense ell Mosquitto no autoritza `backend`. Detall producció i format exacte del JSON: `local-doc/ops/mqtt.md#4`.

---

## 3. Variables d'entorn

Tant `front/` com `back/` requereixen `.env`. La referència canònica és `back/.env.example`.

### 3.1 Backend (`back/.env`)

| Variable                | Obligatòria      | Per defecte                                                      | Descripció                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------- | ---------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `JWT_SECRET`            | sí               | —                                                                | Clau per signar JWT (`auth_token` httpOnly, 30 dies). Mínim 32 caràcters i **sense valor per defecte**: el backend no arrenca si falta. Genera amb `openssl rand -base64 64`                                                                                                                                                                                                                                                   |
| `ENCRYPTION_SECRET`     | sí               | —                                                                | Clau per xifrar `mqtt_users.mqtt_password_enc` i `telegramBots.token_enc`. Mínim 32 caràcters, sense valor per defecte                                                                                                                                                                                                                                                                                                         |
| `PORT`                  | no               | `3033`                                                           | Port del backend Fastify                                                                                                                                                                                                                                                                                                                                                                                                       |
| `TRUST_PROXY`           | no               | `false`                                                          | `true` si el backend va darrere d'un proxy invers (nginx/Caddy): `request.ip` surt de `X-Forwarded-For` i funcionen els límits de login per IP (vegeu §10.9). No activar si està exposat directament                                                                                                                                                                                                                           |
| `OPENAPI_ENABLED`       | no               | `true` fora de producció                                         | Exposa `/api/docs` (Swagger) i `/api/openapi.json`; `false` els tanca sempre i `true` els força en producció. Vegeu §10                                                                                                                                                                                                                                                                                                        |
| `MQTT_BROKER_URL`       | no               | `mqtt://localhost:1883` (dev) / `mqtt://mosquitto:1883` (Docker) | URL broker. **Dev fora Docker:** `mqtt://localhost:1883`. **Dins Docker:** `mqtt://mosquitto:1883`                                                                                                                                                                                                                                                                                                                             |
| `MQTT_ADMIN_PASSWORD`   | dev/prod         | —                                                                | Password admin Dynamic Security                                                                                                                                                                                                                                                                                                                                                                                                |
| `MQTT_BACKEND_PASSWORD` | dev/prod         | —                                                                | Password client `backend` Dynamic Security                                                                                                                                                                                                                                                                                                                                                                                     |
| `MQTT_ADMIN_USERNAME`   | no               | `admin`                                                          | Username admin DynSec                                                                                                                                                                                                                                                                                                                                                                                                          |
| `MQTT_BACKEND_USERNAME` | no               | `backend`                                                        | Username backend DynSec                                                                                                                                                                                                                                                                                                                                                                                                        |
| `MQTT_TOPIC_PREFIX`     | no               | `owntracks/territoriadf`                                         | Prefix OwnTracks; backend escolta `${MQTT_TOPIC_PREFIX}/#`                                                                                                                                                                                                                                                                                                                                                                     |
| `BASE_DOMAIN_URL`       | no               | `localhost`                                                      | Domini públic sense `https://`. És l'única font per a nginx (`npm run nginx:render`) i per als certificats de Mosquitto; també és el host per defecte del `.otrc`                                                                                                                                                                                                                                                              |
| `OTRC_HOST`             | no               | `BASE_DOMAIN_URL`                                                | Només per al `.otrc` d'OwnTracks quan el broker és en un host diferent de `BASE_DOMAIN_URL`. No és obligatòria                                                                                                                                                                                                                                                                                                                 |
| `OTRC_PORT`             | no               | `51823`                                                          | Port públic MQTT                                                                                                                                                                                                                                                                                                                                                                                                               |
| `OTRC_TLS`              | no               | `true` (prod)                                                    | `true` amb TLS (prod) / `false` pla (dev)                                                                                                                                                                                                                                                                                                                                                                                      |
| `WEBHOOK_PUBLIC_URL`    | dev sí / prod no | —                                                                | URL https pública on Telegram arriba a `/api/telegram/webhook/:secret`. En dev cal túnel (vegeu §8). En prod es deriva de `BASE_DOMAIN_URL`; el `Host` només s'accepta si hi coincideix                                                                                                                                                                                                                                        |
| `OVERPASS_URL`          | no               | `https://overpass-api.de/api/interpreter`                        | Overpass per pull sync                                                                                                                                                                                                                                                                                                                                                                                                         |
| `OVERPASS_CONTACT`      | recomanat        | — (només `TerritoriADF/1.0`)                                     | Correu o URL que s'envia al `User-Agent` d'Overpass; la seva política d'ús en demana un de vàlid                                                                                                                                                                                                                                                                                                                               |
| `OSM_ACCESS_TOKEN`      | només push       | —                                                                | Token OAuth 2.0 OSM `write_api` (registrar a https://www.openstreetmap.org/oauth2/applications, no expira)                                                                                                                                                                                                                                                                                                                     |
| `OSM_API_URL`           | no               | `https://api.openstreetmap.org/api/0.6`                          | API OSM per push                                                                                                                                                                                                                                                                                                                                                                                                               |
| `TELEGRAM_BOT_TOKEN`    | no               | —                                                                | Bot global admin (backups/notificacions sistema)                                                                                                                                                                                                                                                                                                                                                                               |
| `TELEGRAM_CHAT_ID`      | no               | —                                                                | Chat global admin                                                                                                                                                                                                                                                                                                                                                                                                              |
| `TELEGRAM_API_URL`      | no               | `https://api.telegram.org`                                       | Base de l'API de Telegram. Només es canvia per apuntar els tests de navegador al servidor local de proves; en producció no es toca                                                                                                                                                                                                                                                                                             |
| `MONITOR_STATE_DIR`     | no               | `/var/lib/territoriadf-monitor`                                  | Carpeta on `capacity-sample.sh` deixa la sèrie de capacitat. Al contenidor hi arriba per un muntatge de només lectura; el backend en llegeix el cru dels vuit dies (set complets i avui) per a la tendència del disc; sense sèrie o amb l'última mostra de fa més de 15 min, les regles del host no s'avaluen i el panell ho diu; si la darrera mostra té més de 6 h (o no n'hi ha cap en 24 h), el motor d'alertes avisa (P2) |
| `GRAPHHOPPER_API_KEY`   | no               | —                                                                | Per `/api/route`                                                                                                                                                                                                                                                                                                                                                                                                               |
| `FASTIFY_LOGLEVEL`      | no               | `info`                                                           | `fatal`/`error`/`warn`/`info`/`debug`/`trace`. Els secrets es redacten sempre, a qualsevol nivell (vegeu §10.11)                                                                                                                                                                                                                                                                                                               |

**`NODE_ENV` no es configura a `back/.env`.** Sense la variable, el codi ja es comporta com en desenvolupament: `openApiDocsEnabled()` deixa `/api/docs` obert (§10) i la cookie no es marca `secure`. Cada entorn hi posa el seu valor fora del fitxer: la imatge Docker fixa `NODE_ENV=production` (`back/Dockerfile`) i la suite fixa `test` (`back/tests/env.ts`). No hi va ni en local perquè `docker-compose.yml` carrega `back/.env` amb `env_file` i l'entorn del contenidor mana sobre l'`ENV` de la imatge: un `NODE_ENV=development` aquí obriria la documentació en producció. L'interruptor explícit de la documentació és `OPENAPI_ENABLED`, que sí que va en aquest fitxer.

### 3.2 Frontend (`front/.env`)

| Variable       | Descripció                                           |
| -------------- | ---------------------------------------------------- |
| `VITE_API_URL` | URL base API, per defecte `/api` (proxiat per Nginx) |

---

## 4. Execució

### 4.1 Frontend + backend local (Vite + tsx)

```bash
npm run mqtt:up   # docker compose up -d mosquitto (només broker)
npm run dev       # concurrently: back (tsx watch) + front (Vite)
```

**Espera d'arrencada.** El front no arrenca fins que el backend contesta `GET /readyz` (BD oberta i migracions aplicades): `scripts/wait-for-back.mjs` el consulta cada 250 ms i, si no respon en 60 s, atura el `npm run dev` amb un missatge clar en lloc d'endevinar un temps fix amb `sleep`. Si el backend escolta en un altre port, passa'l amb `BACKEND_URL=http://127.0.0.1:<port>/readyz`; el límit es canvia amb `WAIT_FOR_BACK_TIMEOUT_MS`.

### 4.2 Tot amb Docker

```bash
npm run docker:up    # docker compose up -d (backend + frontend + mosquitto)
npm run docker:logs  # docker compose logs -f
npm run docker:down  # atura contenidors
```

### 4.3 URLs

| Servei                     | URL                                                                   |
| -------------------------- | --------------------------------------------------------------------- |
| Frontend local (Vite)      | `http://localhost:3003`                                               |
| Backend local              | `http://localhost:3033`                                               |
| Frontend Docker (Nginx)    | `http://localhost:8080`                                               |
| Backend Docker             | `http://localhost:3034` (mapejat a 3033 intern)                       |
| Mosquitto intern/dev       | `mqtt://localhost:1883`                                               |
| Mosquitto OwnTracks públic | `mqtt://<BASE_DOMAIN_URL>:51823` (`OTRC_TLS=true` prod / `false` dev) |

Si el mapa falla amb «error loading dynamically imported module» en passar al motor Leaflet, és l'optimitzador de dependències de Vite. Els dos motors es declaren a `optimizeDeps.include` de `front/vite.config.ts` perquè arribin pre-bundlats des de l'arrencada; si tot i així surt, atura `npm run dev`, esborra `front/node_modules/.vite` i torna a arrencar.

### 4.4 Tests de navegador

```bash
npx playwright install chromium   # una vegada per màquina
npm run test:e2e                  # suite sencera (arrenca els seus servidors)
npm run test:e2e:ui               # mode interactiu

npx playwright test --project=chromium-maplibre   # motor per defecte
npx playwright test --project=mobile-chrome       # bottomsheet mòbil
npm run test:e2e:prod             # build + service worker + offline real
```

La suite té tres projectes: Leaflet a escriptori, MapLibre amb els recorreguts
crítics i Pixel 7 per al bottomsheet. Playwright no fa servir el `npm run dev`
de dalt: arrenca el backend a `127.0.0.1:3105` i el front a `127.0.0.1:3103`
amb una BD pròpia a `.e2e/`, recreada a cada execució. `test:e2e:prod` és un
config a part: construeix el front i el serveix amb `vite preview` al 3107 per
provar el precache i la recàrrega sense xarxa. Playwright també engega dos servidors locals que fan d'API de tercers: Telegram (`e2e/telegramStub.ts`, al 3106, amb `TELEGRAM_API_URL`) i OSM (`e2e/osmStub.ts`, al 3108, amb `OSM_API_URL` i un token fals). Així l'estat, els enviaments i els webhooks de Telegram, i el push d'OSM, es proven de debò sense sortir a la xarxa; l'OSM de proves triga 2 s per node (`OSM_STUB_DELAY_MS`), perquè el progrés es puga veure mentre dura. El proxy `/api` de Vite apunta al backend de proves
amb `VITE_API_PROXY_TARGET`, que Playwright fixa al procés (no cal posar-lo a
`front/.env`). Detall dels recorreguts, del seed i del que no es prova:
`docs/TESTING.md`.

En desenvolupament, Vite proxya `/tiles/osm`, `/tiles/opentopo`, `/tiles/ign-*` i `/tiles/icgc-terrain`; en producció ho fa el Nginx del host, que a més cacheja les tessel·les. La configuració del relleu ICGC és a `local-doc/ops/deploy.md` §8.1.

---

## 5. Scripts (npm)

Font canònica: `package.json:5` i `back/package.json`. Agrupats per tema.

| Script                                | Descripció                                                                                                                                                                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                         | Frontend + backend simultanis (Vite + tsx); el front espera que `/readyz` respongui (§4.1)                                                                                                                                                                |
| `npm run build`                       | Build front + back                                                                                                                                                                                                                                        |
| `npm run start`                       | Arrenca backend compilat (`back/dist`)                                                                                                                                                                                                                    |
| `npm run lint` / `lint:fix`           | ESLint a `front`, `back` i `e2e` (vegeu §11)                                                                                                                                                                                                              |
| `npm run knip`                        | Fitxers, dependències, exports i tipus sense ús; configuració a `knip.jsonc` (vegeu §11)                                                                                                                                                                  |
| `npm run typecheck`                   | `tsc --noEmit` a `front`, `back` i `e2e`                                                                                                                                                                                                                  |
| `npm run typecheck:e2e`               | `tsc --noEmit` de `e2e/` i `playwright.config.ts`                                                                                                                                                                                                         |
| `npm run test:e2e`                    | Playwright: tres projectes (Leaflet, MapLibre i mòbil) amb servidors i BD propis (§4.4)                                                                                                                                                                   |
| `npm run test:e2e:prod`               | Playwright sobre el build de producció: precache, recàrrega offline i neteja de cachés en logout (§4.4)                                                                                                                                                   |
| `npm test -w front`                   | Vitest del frontend (tests al costat del codi, a `front/src/**/*.test.ts(x)`)                                                                                                                                                                             |
| `npm run format` / `format:check`     | Prettier                                                                                                                                                                                                                                                  |
| `npm run mqtt:up`                     | `docker compose up -d mosquitto`                                                                                                                                                                                                                          |
| `npm run mqtt:cleanup`                | Neteja identitats MQTT obsoletes: alinea `mqtt_users.mqtt_username` amb username actual i esborra clients DynSec `owntracks-device` orfes. **Dry-run** per defecte; aplica amb `npm run mqtt:cleanup -- --apply` (`back/src/scripts/cleanupMqtt.ts`)      |
| `npm run mqtt:sync-dynsec`            | `python3 scripts/init-dynsec.py sync` — no destructiu, conserva clients usuaris                                                                                                                                                                           |
| `npm run mqtt:regen-dynsec`           | `python3 scripts/init-dynsec.py regen` — **destructiu**, esborra clients usuaris, demana confirmació                                                                                                                                                      |
| `npm run docker:up`                   | `docker compose up -d`                                                                                                                                                                                                                                    |
| `npm run docker:down`                 | `docker compose down`                                                                                                                                                                                                                                     |
| `npm run docker:build`                | `docker compose build`                                                                                                                                                                                                                                    |
| `npm run docker:logs`                 | `docker compose logs -f`                                                                                                                                                                                                                                  |
| `npm run docker:clean`                | `docker image prune -f`                                                                                                                                                                                                                                   |
| `npm run nginx:render`                | Genera `config/site-docker.nginx` a partir de la plantilla i de `BASE_DOMAIN_URL` (`back/.env`). No el cridis a prod sense revisar el resultat                                                                                                            |
| `npm run mosquitto:render`            | Genera `mosquitto/config/mosquitto.conf` de prod (TLS). Amb `-- --dev`, la de dev en clar (només local)                                                                                                                                                   |
| `npm run docker:deploy`               | Actualització en producció: executa `scripts/deploy/update.sh` (còpia prèvia de la BD, `git pull --ff-only`, `npm ci`, `docker compose build` + `up -d`, healthchecks i `update:boundaries` best-effort). Detall i opcions a `local-doc/ops/deploy.md` §7 |
| `npm run db:reset`                    | Buida BD (`back/data/territoriadf.db`; els adjunts dels comunicats viuen a `back/data/attachments/`, ADR 0041)                                                                                                                                            |
| `npm run db:seed`                     | Crea ADFs i usuaris inicials (admin global + coordinador per ADF); la contrasenya inicial és aleatòria i es mostra un sol cop al log                                                                                                                      |
| `npm run db:import-osm`               | Pull sync OSM via Overpass (requereix `osm_relations` a `adfs`)                                                                                                                                                                                           |
| `npm run db:export-osm`               | Push sync OSM (requereix `OSM_ACCESS_TOKEN`)                                                                                                                                                                                                              |
| `npm run db:reset-hidrants`           | Neteja només hidrants i re-importa OSM                                                                                                                                                                                                                    |
| `npm run db:setup`                    | `db:reset && db:seed && db:import-osm && update:boundaries`                                                                                                                                                                                               |
| `npm run update:boundaries`           | Actualitza `adfs.bbox`/`center`/`boundary_geojson` des d'Overpass                                                                                                                                                                                         |
| `npm run create:user -w back`         | `npm run create:user -w back -- <usuari> <contrasenya> [rol] [adf_id]` — crea usuari directe a BD (`admin`/`coordinador`/`voluntari`)                                                                                                                     |
| `npm run monitoring:selftest -w back` | Self-test del motor d'alertes del monitoratge sense xarxa                                                                                                                                                                                                 |
| `npm run telegram:selftest -w back`   | Self-test lògica vinculació Telegram sense xarxa                                                                                                                                                                                                          |
| `npm run prepare`                     | Husky hooks (`prepare: husky`)                                                                                                                                                                                                                            |

Per paquet: `front/` (`dev`, `build`, `preview`, `test`, `lint`, `typecheck`), `back/` (`db:migrate`, `db:generate`, `dev`, `build`, `lint`, `typecheck`, `mqtt:cleanup`). `create:user`, `telegram:selftest`, `monitoring:selftest` i `db:*` només existeixen a `back/`: des de l'arrel, `npm run <script> -w back -- ...`.

Les migracions de `back/drizzle/` deixen **totes** les taules en `STRICT` (la `0019_strict_tables` les reconstrueix: CREATE + còpia + DROP + RENAME, amb `foreign_key_check` abans i després). La `0020_check_constraints` fa el mateix per posar les claus `CHECK` (enumeracions, coordenades i comptadors), perquè SQLite no les pot afegir a una taula existent; la `0024_useful_marten_broadcloak` crea `jobs` ja amb les seves (`kind` i `status`), la `0025_cool_archangel` hi afegeix `heartbeat_at` (senyal de vida del worker), la `0026_clumsy_rockslide` reconstrueix `incidencies` per renombrar l'estat `OBERT` a `CREAT` (també les files velles i els esdeveniments de canvi d'estat), la `0027_wonderful_rattler` crea `agenda_events`, la `0028_awesome_bloodscream` hi afegeix els recordatoris (reconstrueix la taula per la clau `CHECK`), la `0030_needy_bloodscream` crea les taules de federacions, afegeix `adfs.federation_id` (reconstrueix `adfs` perquè la FK tingui `ON DELETE SET NULL`) i amplia les entitats d'auditoria (reconstrueix `audit_log`), la `0031_federation_announcement_adf` afegeix `federation_announcements.adf_id` (reconstrueix la taula perquè la FK a `adfs` tingui `ON DELETE CASCADE`), i la `0032_federation_agenda_events` afegeix `agenda_events.federation_id` (reconstrueix la taula per la FK a `federations` amb `ON DELETE CASCADE` i el `CHECK` de la visibilitat `FEDERACIO`), la `0033_agenda_tasks` crea `agenda_tasks` (tasques de l'agenda), i la `0034_even_wallflower` crea `federation_announcement_reads` (qui ha llegit cada comunicat) i `federation_announcement_attachments` (l'adjunt opcional, PDF o imatge, amb `CHECK` de tipus i mida), la `0035_soft_pyro` converteix `federation_announcements.adf_id` en la taula `federation_announcement_adfs` (diverses ADFs destinatàries per comunicat, amb còpia de les dades existents) la `0036_known_madame_web` afegeix `federation_announcements.all_adfs` (cert vol dir totes les ADFs de la federació) la `0037_attachment_files` esborra els adjunts existents i la columna `data` BLOB de `federation_announcement_attachments` (el contingut passa a fitxers a `back/data/attachments/`, ADR 0041) i la `0038_agenda_task_assignees` crea `agenda_task_assignees` (diversos membres assignats per tasca, PK composta i FKs `ON DELETE CASCADE`) i afegeix `agenda_tasks.feta_at` (instant en UTC en què es va marcar feta), la `0039_agenda_event_attendees` crea `agenda_event_attendees` (assistents als esdeveniments, PK composta i FKs `ON DELETE CASCADE`) i la `0040_punts_interes` crea `punts_interes` i amplia les entitats d'auditoria (reconstrueix `audit_log`). `npm run db:check -w back` compta les files que incomplirien qualsevol d'aquestes regles, les de la `0020` i les de `jobs`, abans de migrar. `npm run db:migrate -w back` és idempotent i aplica el que falti; en producció les migracions les aplica l'arrencada del contenidor, no calen a mà.

> **Atenció en generar una migració que reconstrueix taules.** `drizzle-kit generate` escriu cada `CREATE TABLE` nou **sense `STRICT`** i hi posa `PRAGMA foreign_keys=OFF`/`ON` al mig, que dins la transacció del migrador no té cap efecte. Cal arreglar-ho a mà: afegir `STRICT` a cada taula nova i canviar els pragmas per `PRAGMA foreign_key_check` abans i després, com fan la `0019`, la `0020` i la `0024`. Ho ha fet tothom que ha tocat l'esquema des de la `0019`, i `database.test.ts` falla si una taula es queda sense `STRICT`.

---

## 6. Arquitectura (resum)

- **Stack:** React 19 + MapLibre GL JS 6 (motor per defecte) / Leaflet 1.9 + React-Leaflet 5 (fallback) + Vitest (front), Fastify 5 + TypeScript + Drizzle ORM + SQLite + Zod (back), Mosquitto 2 (MQTT).
- **Motors de mapa:** contracte neutral a `front/src/map/core/types.ts`; adaptadors aïllats a `front/src/map/engines/{maplibre,leaflet}`; selecció per URL, fallback de sessió, WebGL2 i Leaflet (MapLibre per defecte; el selector només surt amb `choose_map_engine`). Detall a [`docs/ARCHITECTURE.md`](ARCHITECTURE.md#3-motors-de-mapa).
- **Estructura de fitxers:** arbre complet del repositori, responsabilitats de `front/src/map` i convencions per afegir funcionalitats a [`docs/ARCHITECTURE.md`](ARCHITECTURE.md#2-estructura-del-repositori).
- **Model ADF-centric:** `adfs` és la unitat principal (no municipis). Una ADF agrupa `osm_relations`; `bbox`, `center` i `boundary_geojson` es desen a `adfs`. `users.adf_id` vincula usuari a ADF; admin `adf_id = null`.
- **SPA:** Un domini, canvi ADF via `AdfContext` i selector. Flux dades: `GET /api/adf?adf=ID`, `GET /api/adf/boundary?adf=ID` (GeoJSON), `GET /api/hidrants?adf=ID` (GeoJSON).
- **Rols i permisos:** `admin` (tot) / `coordinador` (ADF pròpia) / `voluntari` (edició camp); la vista pública (`public`, sense sessió) és només de lectura. Manual d'ús únic amb seccions per rol: [`docs/manuals/manual.md`](manuals/manual.md). Matriu central `packages/contracts/src/permissions.ts: rol → capacitats` (el paquet compartit; `back/src/permissions.ts` la re-exporta) (`create_hydrant`, `delete_hydrant`, `sync_osm`, `create_incidencia`, `export_list_pdf`, `view_all_positions`, `manage_telegram`, `manage_users`, `manage_all_users`, `manage_adfs`, `view_agenda`, `manage_agenda`, `manage_federations`, `manage_federation_announcements`, `manage_federation_agenda`, `view_punts_interes`, `create_punt_interes`, `edit_punt_interes`, `delete_punt_interes`, `delete_any_punt_interes`, `publish_punt_interes`, etc.). Els rols de federació (`FEDERATION_ROLES`/`FEDERATION_ROLE_PERMISSIONS`; de moment només `federacio`, que afegeix `manage_federation_announcements` i `manage_federation_agenda`) són **additius** al rol propi: `effectivePermissions(role, federation_role)` suma les dues matrius i és el que apliquen els guards i el que retorna `/api/auth/me`; l'admin rep `manage_federations`, `manage_federation_announcements` i `manage_federation_agenda` via `ALL`. `SessionUser` inclou `federation_id`, `federation_nom` i `federation_role`, resolts a cada petició per `services/federationContext.ts` (la federació del rol si l'ADF hi pertany; si no, la de l'ADF); en «veure com», `federation_id` surt de l'ADF efectiva i `federation_role` es conserva si l'ADF efectiva és de la mateixa federació (si no, queda nul). Els guards de `back/src/plugins/authorize.ts` (`requirePermission`, `requireAnyPermission`, `requireAdfScope` —amb `{ required: true }` allà on l'ADF és obligatòria; un valor no numèric sempre és 400—, `requireFederationAdfScope`, `requireFederationScope`, `requireTargetUserScope`, `requireUsernameAdfScope`, `requireBodyRolePermission`, `requireComputedPermission`) validen capacitat, abast ADF o federació i regles sobre les dades, declarats al `preHandler` de cada ruta; cap handler comprova rols. El rol i l'ADF es **rellegeixen de la BD** a cada petició (el JWT només identifica l'usuari, així un canvi de rol o un usuari esborrat té efecte immediat); `permissionsFor()` avisa al log si el rol no és a la matriu. `POST /api/auth/login` i `GET /api/auth/me` retornen el `user` amb `permissions[]` efectius, `federation_id`, `federation_role` i `mqtt_enabled`; `GET /api/config` publica `role_permissions` (matriu rol → permisos) perquè el front no la dupliqui (vista "veure com"), i `min_password_length` per al `minLength` dels formularis de contrasenya. Username no-admin: `XXX/YYY` o `XXX/GI/YYY`, amb l'esquema i el patró a `back/src/utils/identifiers.ts` (compartits amb els guards i amb l'OpenAPI).
- **Manual d'ús:** `docs/manuals/manual.md` és l'única còpia. Cada secció porta un ancoratge `{#id}` i, si no és pública, un comentari `<!-- min: voluntari|coordinador|admin -->`; el visor amaga les seccions que el rol no pot veure.
- **Seguretat:** JWT a cookie `httpOnly` (`secure` en prod), validació per capacitat + propietat ADF, i guard d'origen a les mutacions; el perímetre i els límits són al Nginx del host (vegeu §10.12).
- **Incidències:** `incidencies.visibilitat` (`PUBLICA` | `TOTES_ADFS` | `ADF_PRIVADA`). Les incidències `PUBLICA` són globals: es veuen des de qualsevol ADF. Públic veu les `PUBLICA` de totes les ADFs; loguejat veu les `PUBLICA` de totes les ADFs més les seves + globals de l'ADF consultada; admin tot. En edició, el títol és editable i el marcador es pot arrossegar sense radi de límit (l'API encara comprova que quedi dins de l'ADF); tots dos canvis queden com a esdeveniments (`CANVI_TITOL`, `CANVI_UBICACIO`).
- **Seguiment compartit:** `adfs.tracking_shared` boolean opt-in; `PUT /api/adfs/:id/tracking-sharing` (admin qualsevol, coordinador la seva). L'admin activa o desactiva cada ADF des d'un acordió a la pestanya Seguiment; el coordinador només pot canviar la seva.
- **Resiliència MQTT:** backend funciona encara que Mosquitto no disponible (`startMqttService().catch` a `back/src/server.ts`).
- **Proxy:** Nginx cap a contenidors; tiles i Overpass cachejats.

> Detall complet d'arquitectura i lògica: `AGENTS.md`. Estructura de fitxers, motors i tests: [`docs/ARCHITECTURE.md`](ARCHITECTURE.md).

---

## 7. MQTT / OwnTracks

El backend escolta `${MQTT_TOPIC_PREFIX}/#` (per defecte `owntracks/territoriadf/#`) i valida payloads amb Zod (`back/src/services/mqtt.ts`).

### 7.1 Identitat MQTT aplanada

L'ACL DynSec no admet `/` als usernames. La identitat OwnTracks (client DynSec `owntracks-device` i topics) substitueix `/` per `_`: `123/GI/007` → `123_GI_007` (`mqttNameFor()` a `back/src/services/mqtt.ts`). `/api/tracking/positions` la reverteix per mostrar `123/GI/007` a la UI. El `.otrc` també es genera amb la identitat plana.

### 7.2 Configuració .otrc (OwnTracks)

**Producció** (TLS):

```env
BASE_DOMAIN_URL=<DOMINI>
OTRC_PORT=51823
OTRC_TLS=true
#OTRC_HOST=<ALTRE_HOST>   # només si el broker MQTT no és al mateix domini
```

El listener `51823` usa certs Let's Encrypt (`mosquitto/certs/fullchain.pem`/`privkey.pem`). Vegeu `local-doc/ops/mqtt.md` per certs, `docker-compose.yml` i `scripts/copy-mosquitto-certs.sh` (hook renovació que llegeix `BASE_DOMAIN_URL`).

**Desenvolupament** (pla, sense TLS, mateix port publicat a `0.0.0.0` a `docker-compose.yml`):

```env
BASE_DOMAIN_URL=<IP_LAN_DEV>
OTRC_PORT=51823
OTRC_TLS=false
```

El `.otrc` que baixa la UI (`/api/tracking/config` / `enable`) apunta a aquests valors i conté la
identitat plana (`username`, `clientId` i `pubTopicBase`), `auth: true`, `mqttProtocolLevel: 4`,
`monitoring: 2` (moviment continu), `locatorDisplacement: 50`, `locatorInterval: 180` i
`moveModeLocatorInterval: 180` (Android). No inclou
`cmd` ni `remoteConfiguration`: el flux és **només de posicions** (el dispositiu publica i el backend
escolta), sense canal de comandaments.

La UI només descarrega el `.otrc` o el carrega a l'app (`owntracks:///config?inline=…` amb el base64
percent-encodat). Amb `monitoring: 2` OwnTracks publica com a màxim cada 3 minuts encara que
l'usuari estigui aturat (amb `monitoring: 1`, «canvis significatius», no publica res sense
moviment i, passats 15 minuts, el marcador desapareix de la resta d'usuaris). **No** intenta obrir l'app: a Android el navegador tan sols pot invocar l'activitat
d'importació (les altres no són `BROWSABLE`), així que obrir-la és sempre manual.

### 7.3 Reconnexió amb backoff exponencial

El backend desactiva l'auto-reconnect fix (`reconnectPeriod: 0` a `back/src/services/mqtt.ts`) i gestiona reconnexió manual: `5s → 10s → 20s → 40s → 60s → 60s…` (`RECONNECT_BASE=5000`, `RECONNECT_MAX=60000`, `RECONNECT_FACTOR=2`). En `connect` reseteja comptador; `close`/`error` programen `scheduleReconnect()`; `stop()` neteja timer. Cada intent es registra a **`warn`** (`MQTT reconnect scheduled`, amb `delayMs` i `attempt`), de manera que un bucle de reconnexions es veu al log i no cal pujar el nivell a `debug`.

**ClientId únic per procés.** El client del backend es connecta com a `territoriadf-backend-<pid>-<sufix>` (`backendClientId()` a `back/src/services/mqtt.ts`). Ha de ser únic: Mosquitto tanca la connexió anterior quan rep un `clientId` ja connectat, i amb un ID fix dues instàncies (un `tsx watch` vell i el `npm run dev` d'ara, o el contenidor vell i el nou durant un desplegament) es desconnecten en bucle l'una a l'altra: el log mostra `MQTT broker connected` cada pocs segons en lloc d'una sola vegada.

**Flapping visible.** Cada `close` registra un `warn` `MQTT connection closed` amb `connectedMs` (durada de la connexió que s'acaba). És la manera de distingir un bucle d'una caiguda puntual: `connectedMs` baix i repetit a cada cicle vol dir que algú ens expulsa del broker (típicament un `clientId` duplicat en una versió antiga del backend) o que el broker reinicia; un `connectedMs` alt és una caiguda normal de xarxa. Amb MQTT 3.1.1 la instància expulsada no rep cap motiu, només el `close`. Una aturada ordenada del servei (`stop()`, per exemple en reiniciar el backend) no genera cap d'aquests avisos: el tancament és intencionat i no s'ha de confondre amb un flapping.

### 7.4 Prova manual

Amb credencials DynSec vàlides:

```bash
docker compose exec mosquitto mosquitto_pub -h localhost -u <usuari> -P <password> -t 'owntracks/territoriadf/<identitat>/phone' -m '{"_type":"location","lat":41.5,"lon":1.8,"tst":1721667688,"acc":10,"batt":80}'
```

Logs útils (pino, `module: "mqtt"`): `MQTT broker connected` (info, un cop per connexió), `MQTT reconnect scheduled` (warn, amb `delayMs`/`attempt`), `MQTT client error` (warn), `MQTT subscribe error` (error).

### 7.5 Rols i ACLs de DynSec

El backend reconcilia a cada arrencada els rols `owntracks-device` i `backend-service`
(`ensureRole()` a `back/src/services/dynsec.ts`): llegeix les ACLs actuals i, si no coincideixen
exactament amb les esperades (sobrants, duplicats o faltants), les substitueix amb `modifyRole`. És
idempotent —si ja hi són no toca res— però s'aplica **quan arrenca el backend**: després de canviar
ACLs cal reiniciar-lo (en dev, `tsx watch` ho fa sol).

| Rol                | ACLs                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `owntracks-device` | `publishClientSend <prefix>/%u/#` — només pot publicar les seves posicions                                                       |
| `backend-service`  | `subscribePattern <prefix>/#`, `publishClientSend` a `$CONTROL/dynamic-security/v1` i les dues de recepció d'aquest mateix tòpic |

No hi ha cap ACL de `/cmd`: el canal de comandaments es va eliminar, o sigui que el dispositiu no se
subscriu enlloc i el backend només escolta.

Comprovació (esperat 1 ACL al rol del dispositiu i 4 al del backend):

```bash
docker compose exec -T mosquitto cat /mosquitto/data/dynamic-security.json \
  | jq -c '.roles[] | select(.rolename|test("owntracks-device|backend-service")) | {rolename, n: (.acls|length)}'
```

I que arriben posicions: obre OwnTracks i mira el nom a «Usuaris connectats».

### 7.5 Neteja d'identitats

Si queden clients antics orfes (usernames sense `GI/` o amb format antic), neteja:

```bash
npm run mqtt:cleanup          # dry-run
npm run mqtt:cleanup -- --apply
```

Alinia `mqtt_users.mqtt_username` amb el nom actual i esborra clients DynSec orfes. Script: `back/src/scripts/cleanupMqtt.ts`. També s'auto-cura a `PUT /api/users/:id` i `GET /api/tracking/config`.

> **Producció completa:** `local-doc/ops/mqtt.md` (certs + renovació, Dynamic Security JSON exacte, `mqtt:sync-dynsec`/`regen`, permisos `mosquitto/data` amb `group mosquitto` + `setfacl`, backup, `createMqttUser` via `$CONTROL`).

---

## 8. Notificacions Telegram per ADF

Cada ADF pot tenir **bot propi** i **grup propi** on rep avisos (incidències, altes i edicions d'hidrants). Es configura des de la UI **Configuració → Notificacions de Telegram**: backend registra bot (token xifrat `ENCRYPTION_SECRET` a `telegramBots.token_enc`), genera deep link `startgroup` d'un sol ús (TTL 15 min, `telegramLinks` amb `code_hash = sha256hex(code)`) i el webhook completa la vinculació quan el bot s'afegeix al grup.

Endpoint webhook:

```
POST /api/telegram/webhook/:secret
```

Telegram ha d'enviar `X-Telegram-Bot-Api-Secret-Token`; el backend el compara amb
`telegramBots.webhook_secret` i rebutja la petició si no coincideix.

Lògica a `back/src/routes/telegramWebhook.ts` (vincula amb codi `startgroup`, valida `group`/`supergroup`, conflicte grup-ADF, expiració/ús, `my_chat_member` per detectar sortida del bot).

Si un enviament falla o el bot surt del grup, el backend no ho deixa només al log: obre un error agrupat al monitoratge (`TELEGRAM_SEND_FAILED` o `TELEGRAM_BOT_LEFT`, un per ADF, a `back/src/services/telegramIssues.ts`) i, quan el bot ha marxat, envia un avís al bot d'administració. Els enviaments fallits també avisen el bot d'administració, amb un fre de 30 minuts per ADF (viu a `last_alert_at` de la mateixa fila); sense `TELEGRAM_BOT_TOKEN` i `TELEGRAM_CHAT_ID` no s'envia res ni es gasta el fre. Qui configura el bot veu el mateix fallo a la fitxa de Telegram.

### 8.1 Dev local: cal túnel

Telegram exigeix webhook **HTTPS amb cert de confiança** (rebutja self-signed i IPs privades). Un `nip.io` amb `mkcert` **NO serveix**. La manera senzilla és Cloudflare:

```bash
npx -y cloudflared tunnel --url http://localhost:3033
```

Copia la URL (`https://xxx.trycloudflare.com`) a `back/.env` i reinicia backend:

```env
WEBHOOK_PUBLIC_URL=https://xxx.trycloudflare.com
```

Comprova:

```bash
curl https://xxx.trycloudflare.com/api/telegram/webhook/prova
# {"ok":false}
```

**Avís:** la URL _quick_ de Cloudflare canvia a cada execució. Per URL estable, crea túnel amb nom (`cloudflared tunnel create`) o usa cert de veritat.

### 8.2 Com es construeix la URL del webhook

Si `WEBHOOK_PUBLIC_URL` està definit, s'usa tal qual (`back/src/routes/telegram.ts` → `config.WEBHOOK_PUBLIC_URL ?? appBaseUrl(req)`). Si no, s'usa `appBaseUrl(req)`: accepta el `Host` de la petició si coincideix amb `BASE_DOMAIN_URL` o és un host local de desenvolupament; qualsevol altre valor cau a `BASE_DOMAIN_URL`.

### 8.3 Self-test

```bash
npm run telegram:selftest -w back   # lògica vinculació sense xarxa
npm run monitoring:selftest -w back # regles d'alerta del monitoratge sense xarxa
```

> **Producció:** no cal `WEBHOOK_PUBLIC_URL` si entres per domini públic amb Nginx que proxya `/api/telegram/webhook/*`. El domini ha de ser públic. Detall: `local-doc/ops/deploy.md#9`.

---

## 9. Sincronització amb OSM

Sincronització **bidireccional** amb OpenStreetMap: pull (Overpass) i push (API OSM OAuth 2.0). Detall complet amb fluxos, UI, conflictes i validació: **`docs/OSM_SYNC.md`**.

### 9.1 Configuració

Per push cal a `back/.env`:

```env
OSM_ACCESS_TOKEN=el_teu_token_oauth2_aqui
#OSM_API_URL=https://api.openstreetmap.org/api/0.6
#OVERPASS_URL=https://overpass-api.de/api/interpreter
```

Token OAuth 2.0 sense expiració: registrar a https://www.openstreetmap.org/oauth2/applications amb scope `write_api`. Sense token, el job de push acaba `failed` amb el motiu (la petició ja ha respost `202`); pull funciona sense token (Overpass públic).

### 9.2 Pull sync (importació)

```bash
npm run db:import-osm
# o via API: POST /api/hidrants/sync?adf=<ID>  body: {}
#            POST /api/hidrants/sync?adf=<ID>  body: { "force": true }
```

Descarrega via Overpass per les `osm_relations` de l'ADF.

**Comportament segons estat local:**

| Estat local      | Pull normal                                 | Pull `force=true`        |
| ---------------- | ------------------------------------------- | ------------------------ |
| `SYNCED`         | Actualitza des d'OSM                        | Actualitza des d'OSM     |
| `MISSING_IN_OSM` | Es restaura → `SYNCED` si OSM el té         | Igual que el pull normal |
| `PENDING_CREATE` | No toca (es manté)                          | Sobreescriu → `SYNCED`   |
| `PENDING_UPDATE` | No toca si local més nou; sinó → `CONFLICT` | Sobreescriu → `SYNCED`   |
| `PENDING_DELETE` | No toca                                     | Torna d'OSM → `SYNCED`   |
| `CONFLICT`       | No toca                                     | Sobreescriu → `SYNCED`   |
| `ERROR`          | No toca                                     | Sobreescriu → `SYNCED`   |
| `REVIEW`         | No toca                                     | Sobreescriu → `SYNCED`   |

Els hidrants que hi havia a la BD i ja no apareixen a OSM **no s'esborren**: es marquen `MISSING_IN_OSM`, es conserven amb `osm_tags` i `service_tags` i s'amaguen del mapa. La purga és manual: panell OSM → secció «Ja no són a OSM» (🗑 per fila o «Esborrar-los tots») o `POST /api/osm/missing/purge` amb `{ adf_id }` o `{ ids }`.

### 9.3 Push sync (publicació)

```bash
npm run db:export-osm
# o via API: POST /api/osm/push-sync
```

Publica `PENDING_CREATE`/`PENDING_UPDATE`/`PENDING_DELETE` en un changeset. Gestiona **409 conflicte versió** (merge automàtic si ubicació no canvia, sinó `CONFLICT`) i `ERROR`.

**El push és un job (V4-03, ADR 0020).** Les dues rutes encuen la feina i responen **`202` amb `{ job }`**; el worker del procés la fa i en desa el progrés a la taula `jobs`. El client en segueix l'estat:

```bash
POST /api/osm/push-sync                      # { adf_id? }  → 202 { job }
POST /api/osm/push-selected                  # { ids }      → 202 { job }
GET  /api/osm/push-jobs/:id                  # { job } amb status i progress
GET  /api/osm/push-jobs/active               # { job } del push en curs o null
```

`Idempotency-Key` (8–128 caràcters `[A-Za-z0-9._:-]`) fa que un reintent idèntic retorni el mateix job; la mateixa clau amb uns altres `ids` o un altre usuari respon `409`, i sense clau, un segon push mentre n'hi ha un de viu també respon `409`. Mentre dura, el worker refresca `heartbeat_at` cada 30 s; en arrencar, un job que va quedar `running` sense senyal de vida en cinc minuts torna a la cua i es reprèn des del que la BD diu que falta, i un segon procés sobre la mateixa BD no es queda el push d'un worker viu. El panell mostra el progrés en una barra i el text («Pujant a OSM: 3/10 hidrants») mentre dura i, en obrir-se o recarregar-se, llegeix `GET /api/osm/push-jobs/active` per reprendre el seguiment del job en curs. Mentre el push dura, les accions de pujar i baixar queden desactivades (un push nou respondria `409`). Els jobs acabats es guarden 30 dies i els esborra el passi diari de retenció.

**Push selectiu / descartar / pull individual:**

```bash
POST /api/osm/push-selected   # { "ids": ["abc123", "def456"] }
POST /api/osm/discard-selected # { "ids": [...] }  PENDING_CREATE→esborra BD, resta→SYNCED
POST /api/osm/pull-hydrant     # { "id": "abc123" } sobreescriu amb OSM
```

### 9.4 UI panell sincronització

`front/src/features/osm/OsmSyncPanel.tsx`: capçalera “Baixar d'OSM” (pull normal), seccions col·lapsables per estat amb comptador, checkboxes + “Seleccionar tot”, accions lot “Pujar seleccionats” / “Descartar”, accions individuals ↑ Pujar / ↓ Baixar (sobreescriu) / ✕ Descartar (amb confirmació), selecció al mapa (`select-hydrant-by-id` → cercle + info), refresc automàtic `refresh-hidrants`. Vegeu `docs/OSM_SYNC.md#4` per detall.

### 9.5 Exportació .osc

```bash
GET /api/osm/conflicts/osc?adf=ID
```

Fitxer OSM XML compatible JOSM.

### 9.6 Validació de dades

Abans de pujar, `back/src/services/osmDataValidator.ts` valida tags:

| Camp        | Tag OSM                 | Valors permesos                            |
| ----------- | ----------------------- | ------------------------------------------ |
| Tipus       | `fire_hydrant:type`     | `pillar`, `underground`                    |
| Posició     | `fire_hydrant:position` | `lane`, `sidewalk`, `green`                |
| Acoblaments | `couplings`             | `1`, `2`, `3`, `4`                         |
| Diàmetres   | `couplings:diameters`   | `45`, `70`, `100` (altres → warning)       |
| Pressió     | `fire_hydrant:pressure` | Qualsevol (número o text: `yes`, `low`...) |
| Data        | `survey:date`           | `YYYY-MM-DD`                               |

Addicional: majúscules ≥3 caràcters → warning; tag >255 caràcters → error; tags buits s'eliminen. **Error → `ERROR` (bloqueja push); Warning → `REVIEW` (es mostra perquè admin revisi, `docs/OSM_SYNC.md#8` i `OsmReviewList.tsx`).**

### 9.7 Estats

| Estat            | Significat                               |
| ---------------- | ---------------------------------------- |
| `SYNCED`         | Sincronitzat amb OSM                     |
| `MISSING_IN_OSM` | Ja no és a OSM; es conserva localment    |
| `PENDING_CREATE` | Nou local, pendent crear                 |
| `PENDING_UPDATE` | Modificat localment, pendent actualitzar |
| `PENDING_DELETE` | Marcat per esborrar                      |
| `CONFLICT`       | Conflicte versió                         |
| `ERROR`          | Error sincronització                     |
| `REVIEW`         | Warnings, pendent revisió                |

Transicions i casos d'ús detallats: `docs/OSM_SYNC.md#5-6`.

### 9.8 Endpoints OSM

| Endpoint                     | Mètode | Descripció                                       |
| ---------------------------- | ------ | ------------------------------------------------ |
| `/api/osm/status`            | GET    | Estat token, conflictes i comptadors (`?adf=ID`) |
| `/api/osm/pending?adf=ID`    | GET    | Canvis pendents amb detalls                      |
| `/api/osm/push-sync`         | POST   | Encuera el push global; `202 { job }`            |
| `/api/osm/push-selected`     | POST   | Encuera el push selectiu `{ ids }`; `202`        |
| `/api/osm/push-jobs/:id`     | GET    | Estat i progrés d'un job de push                 |
| `/api/osm/push-jobs/active`  | GET    | Job de push en curs, o `null`                    |
| `/api/osm/discard-selected`  | POST   | Descarta `{ ids }`                               |
| `/api/osm/conflicts`         | GET    | Conflictes amb detalls                           |
| `/api/osm/conflicts/osc`     | GET    | Fitxer `.osc` per JOSM                           |
| `/api/osm/conflicts/resolve` | POST   | Resol conflicte `{ id }`                         |
| `/api/osm/reviews`           | GET    | Hidrants `REVIEW`                                |
| `/api/osm/missing/purge`     | POST   | Purga `MISSING_IN_OSM` `{ adf_id }` o `{ ids }`  |
| `/api/osm/pull-hydrant`      | POST   | Baixa node `{ id }`                              |
| `/api/osm/diff/:id`          | GET    | Diff local vs OSM                                |
| `/api/hidrants/sync?adf=ID`  | POST   | Pull sync `{ force? }` (vegeu taula §9.2)        |

Fitxers clau: `back/src/services/osmSync.ts` (pull Overpass), `back/src/services/osmPushSync.ts` (push), `back/src/services/syncJobs.ts` (cua i worker del push), `back/src/services/osmDataValidator.ts`, `back/src/services/osmConflictResolver.ts`, `back/src/routes/osm.ts`, `front/src/features/osm/OsmSyncPanel.tsx`. Detall API complet: `docs/OSM_SYNC.md#9`.

---

## 10. API — Referència ràpida (endpoints no OSM)

Tots els `POST/PUT/DELETE` d'hidrants, incidències i punts d'interès requereixen sessió (`auth_token` httpOnly, 30 dies, `sameSite=lax`, `secure` en prod). El JWT es signa amb `expiresIn: '30d'` i només viatja dins la cookie: el login no el retorna al cos de la resposta. Els guards de `back/src/plugins/authorize.ts` apliquen la capacitat (`permissionsFor()` a `back/src/permissions.ts`) i l'abast ADF (no-admin només la seva ADF) amb el rol i l'ADF llegits de la BD a cada petició (el JWT només identifica l'usuari); cada ruta declara `requireAuth`, `requirePermission` i `requireAdfScope` al seu `preHandler`, al costat del handler i de l'esquema Zod (amb `{ required: true }` allà on l'ADF no és opcional). Per OSM vegeu §9.8 i `docs/OSM_SYNC.md#9`.

El document OpenAPI (`GET /api/openapi.json`; UI a `GET /api/docs`) declara `components.securitySchemes.cookieAuth` (clau `apiKey` sobre la cookie `auth_token`) i el requereix a totes les operacions; les rutes públiques el desactiven amb `security: []` al seu esquema. La doc només existeix fora de producció (`OPENAPI_ENABLED`, §3.1): amb `NODE_ENV=production` —el valor que fixa la imatge Docker— `/api/docs` i `/api/openapi.json` responen 404. Si queda oberta en un entorn que no és `development` ni `test`, el backend ho avisa al log d'arrencada.

### 10.1 Auth / Config

| Endpoint                  | Mètode | Auth                        | Descripció                                                                                                                                                                                                                                                  |
| ------------------------- | ------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/auth/login`         | POST   | no                          | `{ username, password }` → cookie `auth_token` + `{ user }` amb `permissions[]` efectius, `federation_id`, `federation_nom`, `federation_role` i `mqtt_enabled` (`back/src/routes/auth.ts`)                                                                 |
| `/api/auth/logout`        | POST   | no                          | Esborra cookie                                                                                                                                                                                                                                              |
| `/api/auth/me`            | GET    | no (401 si no hi ha sessió) | Usuari actual + `mqtt_enabled` + `permissions[]` efectius + `federation_id`, `federation_nom` i `federation_role`                                                                                                                                           |
| `/api/auth/access/:token` | GET    | no                          | Enllaç d'accés d'un sol ús: `{ username }` (404/410 si no existeix, ja s'ha fet servir o ha caducat)                                                                                                                                                        |
| `/api/auth/access/:token` | POST   | no                          | `{ password }` → desa la contrasenya triada per l'usuari, marca el token com a gastat i obre sessió (`{ user }`)                                                                                                                                            |
| `/api/config`             | GET    | no                          | `{ max_hydrant_move_meters, role_permissions, min_password_length }` límit de desplaçament, matriu rol → permisos i mínim de contrasenya (`back/src/routes/appConfig.ts`, `back/src/utils/geo.ts`, `back/src/permissions.ts`, `back/src/utils/password.ts`) |
| `/healthz`                | GET    | no                          | Procés viu: `{ status: "ok", uptime_s }`, sense tocar la BD (`back/src/routes/health.ts`). És el senyal de liveness                                                                                                                                         |
| `/readyz`                 | GET    | no                          | Preparació: 200 si la BD és oberta, `foreign_keys` actiu i les migracions de `drizzle/` aplicades; 503 si no. MQTT s'informa però és opcional. És el healthcheck del compose (`back/src/routes/health.ts`)                                                  |

### 10.2 ADFs / Boundaries

| Endpoint                         | Mètode | Auth                          | Descripció                                                                                                                                                |
| -------------------------------- | ------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/adfs`                      | GET    | no                            | Llista ADFs amb `osm_relations`, `bbox`, `center` (`back/src/routes/adfs.ts`)                                                                             |
| `/api/adf?adf=ID`                | GET    | no                            | Detall ADF per ID (`back/src/routes/adfDetail.ts`)                                                                                                        |
| `/api/adf/boundary?adf=ID`       | GET    | no                            | Només `boundary_geojson` GeoJSON (`back/src/routes/boundary.ts`)                                                                                          |
| `/api/adfs`                      | POST   | sí (`manage_adfs`)            | Crea una ADF `{ id, nom, osm_relations }` — només admin (`back/src/routes/adfs.ts`)                                                                       |
| `/api/adfs/:id`                  | GET    | no                            | Detall d'una ADF (`back/src/routes/adfs.ts`)                                                                                                              |
| `/api/adfs/:id`                  | PUT    | sí (`manage_adfs`)            | Modifica `{ nom?, osm_relations? }`; si canvien les relacions, buida `bbox`/`center`/`boundary_geojson` fins a recalcular-los (`back/src/routes/adfs.ts`) |
| `/api/adfs/:id`                  | DELETE | sí (`manage_adfs`)            | Elimina una ADF sense usuaris, hidrants, incidències ni bots associats (`409` si en té) (`back/src/routes/adfs.ts`)                                       |
| `/api/adfs/:id/boundaries`       | POST   | sí (`manage_adfs`)            | Recalcula `bbox`/`center`/`boundary_geojson` des d'OSM/Nominatim (`back/src/routes/adfBoundaries.ts`)                                                     |
| `/api/adfs/:id/tracking-sharing` | PUT    | sí (`manage_own_adf_sharing`) | `{ shared: boolean }` — comparteix el seguiment amb les altres ADFs; admin qualsevol, coordinador la seva (`back/src/routes/trackingSharing.ts`)          |

### 10.3 Hidrants

| Endpoint                           | Mètode | Auth (capacitat)              | Descripció                                                                                                        |
| ---------------------------------- | ------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `/api/hidrants?adf=ID`             | GET    | no                            | GeoJSON hidrants ADF; amb sessió inclou `service_tags` (`back/src/routes/hidrants.ts`, `Cache-Control: no-cache`) |
| `/api/hidrants`                    | POST   | sí (`create_hydrant`)         | Crea hidrant local `PENDING_CREATE` `{ lat, lon, ui_fields?, service_tags? }`                                     |
| `/api/hidrants/:id`                | PUT    | sí (`edit_hydrant`)           | Actualitza `{ lat?, lon?, ui_fields?, service_tags? }`; valida límit `max_hydrant_move_meters`                    |
| `/api/hidrants/:id?id=ID`          | DELETE | sí (`delete_hydrant`)         | Marca `PENDING_DELETE` (esborra directe si era `PENDING_CREATE` o `MISSING_IN_OSM`)                               |
| `/api/hidrants/:id/history?adf=ID` | GET    | sí (només sessió + abast ADF) | Historial de revisions del hidrant: qui (`actor_name`), quan (`at`), acció i canvis `abans → després` (`details`) |
| `/api/hidrants/sync?adf=ID`        | POST   | sí (`sync_osm`)               | Pull Overpass (vegeu §9.2)                                                                                        |

### 10.4 Incidències

| Endpoint                                         | Mètode | Auth                     | Descripció                                                                                                              |
| ------------------------------------------------ | ------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `/api/incidencies?adf=ID&incloure_tancades=true` | GET    | no                       | GeoJSON filtrat per `visibilitat` (públic només `PUBLICA`) (`back/src/routes/incidencies.ts`)                           |
| `/api/incidencies/:id`                           | GET    | no                       | Detall amb esdeveniments                                                                                                |
| `/api/incidencies`                               | POST   | sí (`create_incidencia`) | Crea `{ titol, tipus, prioritat?, visibilitat?, lat, lon, precisio?, comentari? }` + notifica Telegram (`appBaseUrl()`) |
| `/api/incidencies/:id/events`                    | POST   | sí (`create_incidencia`) | Afegeix esdeveniment `{ tipus_event, dades }`                                                                           |

### 10.4.1 Agenda

Activitats planificades de cada ADF (guàrdies, formacions, assemblees, manteniment…). Els instants es guarden en UTC (ISO 8601 amb `Z`); la UI els mostra en hora local d'Europa/Madrid. La visibilitat és `ADF_PRIVADA` (per defecte), `TOTES_ADFS` o `FEDERACIO` (només per a les ADFs de la federació de l'ADF demanada). Tothom amb sessió té `view_agenda` (sense sessió la pestanya no surt); només coordinació i admin tenen `manage_agenda`, i el rol `federacio` afegeix `manage_federation_agenda` per crear, editar i esborrar esdeveniments `FEDERACIO`. Un esdeveniment `FEDERACIO` porta `federation_id` (obligatòria, `CHECK` a la BD) i es crea sobre una ADF d'una federació (400 `AGENDA_FEDERATION_REQUIRED` si no en té cap); el rol de federació només el pot crear sobre la seva ADF (`requireAdfScope`) i l'admin sobre qualsevol ADF de la federació. `POST /api/agenda` tria la capacitat segons `visibilitat` (`manage_federation_agenda` per a `FEDERACIO`, `manage_agenda` per a la resta). `PATCH` i `DELETE` admeten qualsevol de les dues (`requireAnyPermission`); els `FEDERACIO` els modifica l'admin o el rol `federacio` de la mateixa federació (404 si és d'una altra federació) i la resta, només l'ADF creadora o l'admin. Passar un esdeveniment a `FEDERACIO` assigna `federation_id` de l'ADF creadora i sortir-ne el posa a `null`; convertir un `FEDERACIO` en `ADF_PRIVADA` o `TOTES_ADFS` demana `manage_agenda` a l'ADF creadora o ser admin (403 si no). Amb el rol de federació, `GET /api/agenda?adf=ID` també accepta una altra ADF de la seva federació (guard `requireFederationAdfScope`) i retorna només els esdeveniments compartits (`TOTES_ADFS` i `FEDERACIO`), mai els `ADF_PRIVADA`. Qualsevol persona amb `view_agenda` que pugui veure un esdeveniment (ADF pròpia, `TOTES_ADFS`, `FEDERACIO` de la seva federació o admin) s'hi pot afegir o treure amb `PATCH /api/agenda/:id/assistencia` (`{ assistent: true | false }`); els assistents surten a `assistents` (`{ id, username }`, ordenats pel nom) i viuen a `agenda_event_attendees` (migració `0039_agenda_event_attendees`). Les mutacions queden a `audit_log` amb entitat `agenda` (`agenda.create`, `agenda.update`, `agenda.delete`, `agenda.join`, `agenda.leave`). Contracte a `packages/contracts/src/agenda.ts`.

Les tasques són una llista separada per a cada ADF (`agenda_tasks`, privada de l'ADF): títol, descripció opcional, data límit opcional (`YYYY-MM-DD`), estat fet/pendent i instant de fet (`feta_at`, UTC). Els membres assignats viuen a `agenda_task_assignees` (`task_id` + `user_id`, PK composta, FKs `ON DELETE CASCADE`): n'hi pot haver diversos i l'API els retorna com a `assignats` (`{ id, username }`, ordenats pel nom). Qualsevol membre amb `view_agenda` les consulta, en veu els assignats, les marca fetes o pendents (marcar-la feta omple `feta_at`; tornar-la a pendent el buida) i s'hi pot afegir o treure ell mateix. Només coordinació i admin (`manage_agenda`) les creen, editen, assignen i esborren; tots els assignats han de ser de la mateixa ADF que la tasca (400 `AGENDA_TASK_ASSIGNEE_INVALID` si no existeix o és d'una altra ADF), i l'autoassignació també exigeix ser membre de l'ADF de la tasca. Si l'usuari s'esborra, les seves assignacions cauen en cascada. Les mutacions queden a `audit_log` amb entitat `agenda` (`agenda.task.create`, `agenda.task.update`, `agenda.task.toggle`, `agenda.task.join`, `agenda.task.leave`, `agenda.task.delete`), i els canvis d'assignació surten als detalls d'`agenda.task.update`.

| Endpoint                                    | Mètode | Auth (capacitat)                                                                 | Descripció                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------- | ------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/agenda?adf=ID&des_de=&fins_a=&tipus=` | GET    | sí (`view_agenda` + abast ADF o federació)                                       | Esdeveniments de l'ADF dins del rang, més els `TOTES_ADFS` d'altres ADFs i els `FEDERACIO` de la mateixa federació; el rol de federació pot consultar una altra ADF de la seva federació només amb `TOTES_ADFS` i `FEDERACIO` (`back/src/routes/agenda.ts`)                                                                                                                                         |
| `/api/agenda/resum?adf=ID&des_de=&fins_a=`  | GET    | sí (`view_agenda` + abast ADF o federació)                                       | Comptadors de la pestanya Activitat: esdeveniments del rang (mateixa visibilitat que `GET /api/agenda`) i tasques pendents de l'ADF (0 si el rol de federació llegeix una altra ADF) (`back/src/routes/agendaSummary.ts`)                                                                                                                                                                           |
| `/api/agenda`                               | POST   | sí (`manage_agenda` o `manage_federation_agenda` segons visibilitat + abast ADF) | Crea `{ titol, tipus, inici, fi, tot_el_dia?, lloc?, descripcio?, visibilitat?, recordatori_minuts? }`; `visibilitat: "FEDERACIO"` assigna `federation_id` de l'ADF (400 `AGENDA_FEDERATION_REQUIRED` si no en té cap); `fi` no pot ser anterior a `inici`                                                                                                                                          |
| `/api/agenda/:id`                           | PATCH  | sí (`manage_agenda` o `manage_federation_agenda`; `FEDERACIO` demana la segona)  | Edita camps; els `FEDERACIO` els modifica l'admin o el rol `federacio` de la federació (404 `AGENDA_NOT_FOUND` si és d'una altra federació), i la resta només l'ADF creadora o l'admin (403 `AGENDA_FORBIDDEN` si és compartit, 404 si és privat d'una altra ADF); canviar a `FEDERACIO` assigna `federation_id` i sortir-ne el posa a `null` (només administració o coordinació de l'ADF creadora) |
| `/api/agenda/:id`                           | DELETE | sí (`manage_agenda` o `manage_federation_agenda`)                                | Esborra; mateix abast que PATCH; respon 204                                                                                                                                                                                                                                                                                                                                                         |
| `/api/agenda/:id/assistencia`               | PATCH  | sí (`view_agenda`; només si l'esdeveniment és visible per a la persona)          | Autoassistència: `{ assistent: true }` afegeix la persona de la sessió i `false` la treu; visible si és de la seva ADF, `TOTES_ADFS`, `FEDERACIO` de la seva federació o admin (404 `AGENDA_NOT_FOUND` si no); audit `agenda.join`/`agenda.leave` (`back/src/routes/agenda.ts`)                                                                                                                     |
| `/api/agenda/tasques?adf=ID`                | GET    | sí (`view_agenda` + abast ADF)                                                   | Tasques de l'ADF, pendents primer i per data límit, amb `assignats` (`{ id, username }`) resolts (`back/src/routes/agendaTasks.ts`)                                                                                                                                                                                                                                                                 |
| `/api/agenda/tasques`                       | POST   | sí (`manage_agenda` + abast ADF)                                                 | Crea `{ titol, descripcio?, data?, assignats? }`; `data` és `YYYY-MM-DD` o `null`; `assignats` és una llista d'ids de membres de la mateixa ADF (400 `AGENDA_TASK_ASSIGNEE_INVALID`)                                                                                                                                                                                                                |
| `/api/agenda/tasques/:id/fet`               | PATCH  | sí (`view_agenda` + abast ADF)                                                   | Marca `{ feta }` i posa o buida `feta_at`; qualsevol membre de l'ADF; 404 `AGENDA_TASK_NOT_FOUND` si és d'una altra ADF                                                                                                                                                                                                                                                                             |
| `/api/agenda/tasques/:id/assignat`          | PATCH  | sí (`view_agenda` + abast ADF)                                                   | Autoassignació: `{ assignat: true }` afegeix la persona de la sessió i `false` la treu; només si és membre de l'ADF de la tasca (400 `AGENDA_TASK_ASSIGNEE_INVALID` si no); audit `agenda.task.join`/`agenda.task.leave`; 404 `AGENDA_TASK_NOT_FOUND` si la tasca és d'una altra ADF                                                                                                                |
| `/api/agenda/tasques/:id`                   | PATCH  | sí (`manage_agenda`)                                                             | Edita `titol`, `descripcio`, `data` o `assignats` (llista d'ids que substitueix els assignats; `[]` els treu tots); mateix abast ADF; 404 `AGENDA_TASK_NOT_FOUND` si és d'una altra ADF; 400 `AGENDA_TASK_ASSIGNEE_INVALID` si algú no és de l'ADF                                                                                                                                                  |
| `/api/agenda/tasques/:id`                   | DELETE | sí (`manage_agenda`)                                                             | Esborra; mateix abast ADF; respon 204                                                                                                                                                                                                                                                                                                                                                               |

Les dades passen per `back/src/db/repositories/agendaRepository.ts` i `agendaTasksRepository.ts`; les taules són `agenda_events` i `agenda_tasks` (`back/src/db/agendaTable.ts`, `STRICT` i amb `CHECK` a `back/src/db/constraints.ts`). Els camps de federació són `federation_id` (FK nul·lable a `federations` amb `ON DELETE CASCADE`, només informat quan `visibilitat = 'FEDERACIO'`; el `CHECK` `agenda_events_federacio_check` ho lliga) i la migració és `0032_federation_agenda_events`; `agenda_tasks` es crea a la migració `0033_agenda_tasks`, la `0038_agenda_task_assignees` crea `agenda_task_assignees` i hi afegeix `feta_at`, i la `0039_agenda_event_attendees` crea `agenda_event_attendees`. Els rangs de la llista són instants ISO UTC: un esdeveniment hi surt si `inici <= fins_a` i `fi >= des_de`. El camp opcional `recordatori_minuts` (1–10080) envia un recordatori per Telegram al grup de l'ADF quan el tick de 60 s (`back/src/plugins/metrics.ts`) arriba a l'hora; si l'esdeveniment és `TOTES_ADFS`, arriba a tots els grups configurats, i si és `FEDERACIO`, als grups configurats de les ADFs de la seva federació (`back/src/services/agendaReminders.ts`). Els esdeveniments de tot el dia compten com si comencessin a les 09:00 (Europe/Madrid), perquè el recordatori no surti a mitjanit. Canviar `inici` o `recordatori_minuts` el torna a armar.

### 10.4.2 Punts d'interès

Anotacions de servei al mapa de cada ADF (aigua, trobada, zona de càrrega…), separades dels hidrants i de les incidències i sense relació amb OSM. Cada punt porta una **icona** triada d'una llista tancada (`PUNT_INTERES_ICONES`), no una categoria. La visibilitat és `ADF_PRIVADA` (per defecte) o `TOTES_ADFS`; mai no són públiques sense sessió. Tothom amb sessió té `view_punts_interes`, `create_punt_interes`, `edit_punt_interes` i `delete_punt_interes` (esborrar els punts que ha creat); coordinació i admin tenen a més `delete_any_punt_interes` (esborrar qualsevol punt de la seva ADF) i `publish_punt_interes` (crear un punt `TOTES_ADFS` o canviar-ne la visibilitat). Un punt privat d'una altra ADF no se'n revela l'existència (404 `PUNT_INTERES_NOT_FOUND`); un de compartit d'una altra ADF és visible però no editable ni esborrable (403 `PUNT_INTERES_FORBIDDEN`), tret que qui mira sigui l'admin (pot editar i esborrar qualsevol punt). Editar un punt compartit sense canviar-ne la visibilitat no demana `publish_punt_interes`. Les mutacions queden a `audit_log` amb entitat `punt_interes` (`punt_interes.create`, `punt_interes.update`, `punt_interes.delete`). Contracte a `packages/contracts/src/puntsInteres.ts`.

| Endpoint                    | Mètode | Auth (capacitat)                                                                               | Descripció                                                                                                                                                                                 |
| --------------------------- | ------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/api/punts-interes?adf=ID` | GET    | sí (`view_punts_interes` + abast ADF)                                                          | Punts de l'ADF demanada (privats i compartits) més els `TOTES_ADFS` d'altres ADFs (`back/src/routes/puntsInteres.ts`)                                                                      |
| `/api/punts-interes/:id`    | GET    | sí (`view_punts_interes`)                                                                      | Detall; una privada d'una altra ADF respon 404 (l'admin les veu totes)                                                                                                                     |
| `/api/punts-interes`        | POST   | sí (`create_punt_interes` + `publish_punt_interes` si `visibilitat: "TOTES_ADFS"` + abast ADF) | Crea `{ titol, descripcio?, icona, lat, lon, visibilitat? }` (201); `visibilitat` per defecte `ADF_PRIVADA`; `icona` surt de `PUNT_INTERES_ICONES`                                         |
| `/api/punts-interes/:id`    | PATCH  | sí (`edit_punt_interes` + abast ADF; canviar la visibilitat demana `publish_punt_interes`)     | Edita camps; mateix abast que l'ADF creadora o l'admin (403 `PUNT_INTERES_FORBIDDEN` si és compartit, 404 `PUNT_INTERES_NOT_FOUND` si és privat d'una altra ADF); no canvia l'ADF creadora |
| `/api/punts-interes/:id`    | DELETE | sí (`delete_punt_interes`; propi o `delete_any_punt_interes` + abast ADF; admin qualsevol)     | Esborra el punt propi o qualsevol de la pròpia ADF (coordinació i admin); respon 204                                                                                                       |

La taula `punts_interes` (`back/src/db/puntsInteresTable.ts`, `STRICT` i amb `CHECK` a `back/src/db/puntsInteresConstraints.ts`, migració `0040_punts_interes`) té `adf_id` (ON DELETE CASCADE), `titol`, `descripcio`, `icona`, `lat`, `lon`, `visibilitat`, `creat_per` (ON DELETE SET NULL), `creat_at` i `actualitzat_at`; l'accés només passa per `back/src/db/repositories/puntsInteresRepository.ts`.

### 10.5 Usuaris

Username `XXX/YYY` o `XXX/GI/YYY` (3 dígits, `back/src/routes/users.ts`), rols `admin|coordinador|voluntari`. Admin veu/toca tot; coordinador només la seva ADF i mai a si mateix.

**Contrasenyes:** ningú no en tria per un altre. En crear un usuari o en demanar un enllaç, el backend guarda el `sha256` del token a `access_tokens` i retorna **una sola vegada** `access_url` (`/acces/<token>`, TTL 7 dies en alta i 24 h en restabliment). L'usuari obre l'enllaç, hi tria la seva contrasenya i queda amb la sessió oberta. Un sol enllaç viu per usuari (`back/src/services/accessTokens.ts`). El backend exigeix **mínim 8 caràcters**, que combinin lletres i xifres, i rebutja les d'un sol caràcter repetit i les que contenen el nom d'usuari o el de l'ADF (`back/src/utils/password.ts`); la mateixa validació s'aplica a `PUT /api/auth/password` i a `npm run create:user -w back`. El mínim no es duplica al front: es publica a `GET /api/config` (`min_password_length`) i els formularis el fan servir per a l'atribut `minLength`.

| Endpoint                     | Mètode | Auth                | Descripció                                                                                                                                                                                           |
| ---------------------------- | ------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/users`                 | GET    | sí (`manage_users`) | Llista amb `federation_nom`: `manage_all_users` (admin) tots, la resta només la seva ADF                                                                                                             |
| `/api/users`                 | POST   | sí (`manage_users`) | Crea `{ username, role }` + retorna `access_url`/`access_expires_at`; l'ADF surt del `username` (guard `requireUsernameAdfScope`) i `role: "admin"` demana `manage_all_users`                        |
| `/api/users/:id`             | PUT    | sí (`manage_users`) | Edita `{ username?, role? }` — re-alinia identitat MQTT si cal (`propagateMqttRename()`); `requireTargetUserScope({ denySelf: true })` impedeix tocar-se a un mateix, administradors o una altra ADF |
| `/api/users/:id`             | DELETE | sí (`manage_users`) | Elimina (neteja `access_tokens`, `mqtt_users`, `incidencia_events.usuari_id→null`, `deleteMqttUser`); mateix abast que el PUT                                                                        |
| `/api/users/:id/access-link` | POST   | sí (`manage_users`) | Genera un enllaç d'accés nou (24 h) i invalida l'anterior; mateix abast (`requireTargetUserScope()`)                                                                                                 |

### 10.5.1 Federacions

Una ADF pot pertànyer a una federació o a cap (`adfs.federation_id`, `ON DELETE SET NULL`), i un usuari hi pot tenir com a molt un rol de federació additiu (`federation_members`, PK `user_id`, `role = 'federacio'`). L'admin gestiona federacions, ADFs i membres; treure una ADF de la federació retira el rol de federació als seus usuaris, la treu de les ADFs destinatàries dels comunicats i esborra els comunicats destinats a ADFs concretes que es queden sense cap ADF destinatària (els que van a totes les ADFs de la federació es conserven), i canviar un usuari a una altra ADF també li retira el rol quan la nova ADF no és de la mateixa federació. El rol `federacio` és compatible amb qualsevol rol propi (voluntari o coordinador): els dos tenen les mateixes capacitats de federació. Els comunicats (`federation_announcements` amb `all_adfs` per a totes les ADFs de la federació o les ADFs destinatàries a `federation_announcement_adfs`) els llegeix qualsevol usuari de les ADFs de la federació; cada comunicat el veuen els usuaris de les seves ADFs destinatàries (o tots els de la federació si `all_adfs`), mentre que l'admin i el rol `federacio` els veuen tots i els gestionen. Totes les mutacions s'auditen amb entitats `federacio` i `comunicat`. Contracte a `packages/contracts/src/federations.ts`; rutes a `back/src/routes/federations.ts` i `back/src/routes/federationAnnouncements.ts`.

| Endpoint                                                        | Mètode | Auth (capacitat)                                                 | Descripció                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------- | ------ | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/federation`                                               | GET    | sí (sessió)                                                      | Federació de la sessió `{ federation: { id, nom, adfs[] } \| null, unread_announcements }` (la del rol o la de l'ADF; el comptador compta els comunicats visibles no llegits)                                                                                                                   |
| `/api/federations`                                              | GET    | sí (`manage_federations`)                                        | Totes les federacions amb ADFs i membres                                                                                                                                                                                                                                                        |
| `/api/federations`                                              | POST   | sí (`manage_federations`)                                        | Crea `{ nom, adf_ids? }` (201); 400 si una ADF no existeix, 409 `FEDERATION_ADF_CONFLICT` si ja és en una altra federació                                                                                                                                                                       |
| `/api/federations/:id`                                          | PUT    | sí (`manage_federations`)                                        | Renombra `{ nom? }` i/o substitueix ADFs `{ adf_ids? }`; 400 si una ADF no existeix, 409 `FEDERATION_ADF_CONFLICT` si ja és en una altra federació                                                                                                                                              |
| `/api/federations/:id`                                          | DELETE | sí (`manage_federations`)                                        | Esborra la federació (204); les ADFs queden sense federació i els comunicats i membres s'esborren en cascada                                                                                                                                                                                    |
| `/api/federations/:id/members`                                  | POST   | sí (`manage_federations`)                                        | Assigna `{ user_id }`; l'usuari ha de ser d'una ADF de la federació (400) i no pot tenir-ne ja (409 `FEDERATION_MEMBER_CONFLICT`)                                                                                                                                                               |
| `/api/federations/:id/members/:userId`                          | DELETE | sí (`manage_federations`)                                        | Retira el rol de federació (204; 404 `FEDERATION_MEMBER_NOT_FOUND`)                                                                                                                                                                                                                             |
| `/api/federations/:id/announcements`                            | GET    | sí (sessió + abast federació)                                    | Comunicats de la federació; cada usuari veu els comunicats a totes les ADFs de la federació i els destinats a la seva ADF, i l'admin o el rol `federacio` els veuen tots (403 `FEDERATION_FORBIDDEN` fora)                                                                                      |
| `/api/federations/:id/announcements`                            | POST   | sí (`manage_federation_announcements` + rol `federacio` o admin) | Crea `{ titol, cos, adf_ids?, attachment? }` (201); `adf_ids` absent o `null` vol dir totes les ADFs de la federació, i una llista porta una o més ADFs de la federació (400 si alguna no és de la federació); `attachment` (`{ filename, mime_type, data_base64 }`) es valida abans d'escriure |
| `/api/federations/:id/announcements/:announcementId`            | PATCH  | sí (`manage_federation_announcements` + rol `federacio` o admin) | Edita `{ titol?, cos?, adf_ids?, attachment? }`; 404 `COMUNICAT_NOT_FOUND` si el comunicat no és d'aquesta federació; `adf_ids` `null` el torna a enviar a totes les ADFs de la federació, i una llista ha de portar ADFs de la federació (400); `attachment` es valida abans d'escriure        |
| `/api/federations/:id/announcements/:announcementId`            | DELETE | sí (`manage_federation_announcements` + rol `federacio` o admin) | Esborra el comunicat (204)                                                                                                                                                                                                                                                                      |
| `/api/federations/:id/announcements/read-all`                   | POST   | sí (sessió + abast federació)                                    | Marca com a llegits tots els comunicats visibles que l'usuari de la sessió encara no ha llegit (204, idempotent)                                                                                                                                                                                |
| `/api/federations/:id/announcements/:announcementId/read`       | POST   | sí (sessió + abast federació)                                    | Marca el comunicat com a llegit per a l'usuari de la sessió (204, idempotent; 404 `COMUNICAT_NOT_FOUND` si no el pot veure)                                                                                                                                                                     |
| `/api/federations/:id/announcements/:announcementId/attachment` | PUT    | sí (`manage_federation_announcements` + rol `federacio` o admin) | Puja o substitueix `{ filename, mime_type, data_base64 }` (PDF, JPEG, PNG o WebP, màxim 2 MB); 400 si el contingut no correspon al tipus; el fitxer es desa a `back/data/attachments/<announcementId>`                                                                                          |
| `/api/federations/:id/announcements/:announcementId/attachment` | GET    | sí (sessió + abast federació)                                    | Retorna l'adjunt amb el seu `Content-Type` (404 `ATTACHMENT_NOT_FOUND`); mateixa visibilitat que el comunicat                                                                                                                                                                                   |
| `/api/federations/:id/announcements/:announcementId/attachment` | DELETE | sí (`manage_federation_announcements` + rol `federacio` o admin) | Esborra l'adjunt (204; 404 `ATTACHMENT_NOT_FOUND`)                                                                                                                                                                                                                                              |

### 10.6 Tracking / MQTT (OwnTracks)

Identitat aplanada `123/GI/007` → `123_GI_007` (`mqttNameFor()` a `back/src/services/mqtt.ts`).

| Endpoint                  | Mètode | Auth | Descripció                                                                                                                  |
| ------------------------- | ------ | ---- | --------------------------------------------------------------------------------------------------------------------------- |
| `/api/tracking/status`    | GET    | sí   | `{ available, enabled }`                                                                                                    |
| `/api/tracking/positions` | GET    | sí   | `{ positions: { "123/GI/007": LocationData } }` — filtra `view_all_positions` / `view_shared_positions` + `tracking_shared` |
| `/api/tracking/enable`    | POST   | sí   | Crea/rota DynSec `owntracks-device`, guarda `mqtt_password_enc`, retorna `.otrc`                                            |
| `/api/tracking/config`    | GET    | sí   | Retorna `.otrc` existent (recrea client si cal, auto-cura username)                                                         |
| `/api/tracking/stream`    | GET    | sí   | SSE de posicions en temps real (detall a sota)                                                                              |

**Stream SSE.** `/api/tracking/stream` respon `text/event-stream` i és el que fa el mapa en temps real (`front/src/features/tracking/usePositions.ts`). Envia `retry: 3000`, un event `positions` quan canvia el conjunt visible (mateix filtre que `/positions`) i un `ping` cada 25 s; el servidor tanca la connexió als 5 min perquè el client torni a connectar i es tornin a comprovar rol i ADF. Si el navegador no suporta `EventSource` o la connexió no dona senyals de vida en 30 s, el front cau al polling de `/api/tracking/positions`.

### 10.7 Telegram per ADF

| Endpoint                        | Mètode | Auth                           | Descripció                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------- | ------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/adfs/:id/telegram/status` | GET    | sí (qualsevol membre de l'ADF) | `{ status, group_name }` (`NO_CONFIGURAT`/`BOT_CONFIGURAT`/`GRUP_PENDENT`/`CONFIGURAT`/`TOKEN_INVALID`; aquest últim indica que el token desat no es pot desxifrar i cal tornar-lo a introduir). `bot_username` i `bot_name` només surten amb `manage_telegram`; `invite_link` (enllaç per entrar al grup, si Telegram el dona; es recorda 10 min a memòria i el «no n'hi ha» 1 min) per a tots els membres, i `last_failure` (`{ code, at, message }` de l'últim enviament fallit o sortida del bot) només amb `manage_telegram` |
| `/api/adfs/:id/telegram`        | POST   | sí (`manage_telegram`)         | Registra bot `{ token }` → `getMe` + `setWebhook` a `${WEBHOOK_PUBLIC_URL\|Host}/api/telegram/webhook/:secret`                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `/api/adfs/:id/telegram`        | DELETE | sí (`manage_telegram`)         | `deleteWebhook` + esborra `telegramBots`/`telegramLinks`                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `/api/adfs/:id/telegram/link`   | POST   | sí (`manage_telegram`)         | Genera `https://t.me/<bot>?startgroup=<code>` TTL 15 min, un sol ús (`sha256hex`)                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `/api/adfs/:id/telegram/test`   | POST   | sí (`manage_telegram`)         | Envia `{ message? }` al grup vinculat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `/api/telegram/webhook/:secret` | POST   | no (secret URL + header)       | Webhook Telegram; exigeix `X-Telegram-Bot-Api-Secret-Token` (vegeu §8)                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

### 10.8 Altres

| Endpoint                             | Mètode | Auth | Descripció                                                                                                                                                                         |
| ------------------------------------ | ------ | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/overpass`                      | POST   | sí   | Proxy Overpass `{ query }` → JSON; només sessió (els hidrants públics surten de la BD), límit 8k + `out:json` + timeout 25s (`back/src/routes/overpass.ts`)                        |
| `/api/sendToTelegram`                | POST   | sí   | Només notifica (creació/edició/esborrat d'hidrant) a bot global + bot ADF; exigeix sessió, ADF pròpia, permís de l'acció i fre anti-spam; no escriu a la BD ni accepta text lliure |
| `/api/route?from=lat,lon&to=lat,lon` | GET    | sí   | Proxy GraphHopper `vehicle=car`; requereix sessió (`back/src/routes/route.ts`)                                                                                                     |

### 10.9 Fre de força bruta (login)

`POST /api/auth/login` compta els intents fallits en memòria (`back/src/services/loginThrottle.ts`) i, quan se supera el límit, respon **429** amb la capçalera `Retry-After` i un missatge en català. Finestra lliscant de 15 minuts:

- **5 intents fallits per usuari** → aquell usuari queda bloquejat fins que caduca l'intent més antic. Un login correcte neteja el comptador.
- **30 intents fallits per IP**, només amb `TRUST_PROXY=true`. Sense proxy de confiança no es limita per IP a posta: tots els usuaris darrere del mateix proxy compartirien comptador i es bloquejarien entre ells. Nginx ha d'escriure `X-Forwarded-For $remote_addr` (no `$proxy_add_x_forwarded_for`) perquè un client no pugui falsejar la IP.
- El comptador és en memòria i es perd en reiniciar el procés, però **cada intent deixa rastre a `access_events`** (`back/src/services/accessLog.ts`: `kind: "login"` i `result: ok | fail | blocked`, amb el username tal com s'ha escrit, la IP i el `requestId`). Mai la contrasenya ni el hash: el rastre sobreviu el reinici, el comptador no.
- Efecte col·lateral conegut: qui conegui un username pot bloquejar-lo 15 minuts fent 5 intents. Amb una ADF petita es considera acceptable; si molestés, es pot canviar a bloqueig per `usuari+IP`.

### 10.10 Errors de l'API

Totes les respostes amb estat ≥ 400 són JSON amb la mateixa forma:

| Camp        | Contingut                                                                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `error`     | Missatge per a la persona, en català                                                                                                                                               |
| `code`      | Codi estable per distingir el cas sense mirar el text (`HIDRANT_NOT_FOUND`, `INCIDENCIA_NOT_FOUND`, `ADF_FORBIDDEN`, `VALIDATION_ERROR`, `SESSION_EXPIRED`, `ORIGIN_NOT_ALLOWED`…) |
| `requestId` | ID de la petició, el mateix que surt al log del backend i que torna a la capçalera `x-request-id` (vegeu §10.11)                                                                   |

`AppError` (`back/src/errors.ts`) porta `statusCode`, `code` i missatge; els handlers i els guards de `back/src/plugins/authorize.ts` el llancen i `back/src/plugins/errors.ts` el tradueix a HTTP. Les respostes que un handler envia directament (`reply.code(...).send({ error })`) reben el `code` que correspon a l'estat gràcies al hook `onSend`, així que la forma és la mateixa a tot arreu. Els identificadors són en anglès, però els noms del domini de l'aplicació es queden en català (`HIDRANT`, `INCIDENCIA`, `ADF`); la llista completa és `ErrorCode` a `back/src/errors.ts`. El client (`ApiError` a `front/src/shared/api/client.ts`) exposa `status`, `code` i `requestId`.

### 10.11 Rastreig de peticions i redacció dels logs

Totes les respostes porten la capçalera `x-request-id` amb el `reqId` del log del backend. El backend accepta l'ID que enviï el client (8–64 caràcters de `A-Z a-z 0-9 . _ -`); si no n'hi ha o no encaixa, en genera un UUID (`back/src/app.ts`). El client (`front/src/shared/api/client.ts`) n'envia un de propi a cada petició, el desa a `ApiError.requestId` i `apiErrorMessage()` n'afegeix la forma curta al missatge (`Fora de l'abast (ref. 8f3c1a2b)`). Per creuar una incidència amb el log:

```bash
docker compose logs backend | grep 8f3c1a2b
```

El logger de pino (`back/src/utils/logger.ts`) porta `redact` amb `censor: "[REDACTED]"` per a cookies, `authorization`, `proxy-authorization`, `x-api-key`, el secret del webhook de Telegram (`x-telegram-bot-api-secret-token`) i els camps de secret (`password`, `currentPassword`, `newPassword`, `token`, `token_enc`, `bot_token`, `webhook_secret`, `secret`, `access_url` —l'enllaç d'accés d'un sol ús— i `mqtt_password*`), tant plans com niats.

Hi ha un secret que no viatja en cap camp sinó al **camí**: `/api/telegram/webhook/:secret`. Allà `redact` no hi pot arribar (substitueix camps, no text), així que el serializer de peticions `serializeRequest()` emmascara el camí amb `maskSecretUrl()` abans d'escriure'l, tant a la línia `incoming request` de Fastify com al camp `operation` de cada registre de la petició (`back/src/app.ts`).

Els tests que ho fixen són `back/tests/observability.test.ts` i `front/src/shared/api/client.test.ts`.

### 10.12 Perímetre de xarxa i origen de les mutacions

El backend **no és el perímetre**. Els ports del compose estan lligats a loopback (`127.0.0.1:3034` per al backend, `127.0.0.1:8080` per al front) i qui mira a internet és el Nginx del host; la plantilla és `config/site-docker.nginx.example` i l'operació, a `local-doc/ops/deploy.md` §8. Allà hi ha:

- **Capçaleres:** HSTS, `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options: nosniff` i `Referrer-Policy`, dins de `location /` (vegeu §8.3 de la guia d'operació).
- **Límits:** `limit_req_zone api_general` (20 r/s, `burst=60` a `/api/`), `limit_req_zone api_login` (10 r/m, `burst=5` a `POST /api/auth/login`), `burst=5` a `/api/overpass` i `limit_conn` (30 a `/api/`, 5 al stream SSE), tots amb resposta **429**.

Al codi hi ha el guard d'origen (`back/src/plugins/originGuard.ts`, registrat a `buildApp()` abans de l'autenticació): tota mutació (`POST`, `PUT`, `PATCH`, `DELETE`) amb `Origin` —o, si no n'hi ha, `Referer`— d'un host diferent del `Host` de la petició rep **403** amb `code: "ORIGIN_NOT_ALLOWED"` i un `warn` al log, sense executar el handler. Un client que no és un navegador (el webhook de Telegram, `curl`, els scripts) no envia cap de les dues capçaleres i passa; un `Origin: null` es rebutja. Les lectures no es comproven.

La decisió i la llista de comprovacions són a l'ADR 0017 (`local-doc/decisions/0017-perimetre-del-backend.md`); el test que la fixa és `back/tests/originGuard.test.ts`.

### 10.13 Monitoratge intern (API)

Quatre rutes de lectura i tres d'escriptura sobre el que el backend ja desa: errors ≥ 500 agrupats, accessos, resum de peticions i ús dels motors de mapa. Totes exigeixen sessió i el permís `view_monitoring` (només l'admin el té) i responen amb `Cache-Control: no-store`, perquè porten noms d'usuari, IPs i piles d'error.

| Mètode  | Ruta                                                        | Què fa                                                                                                                                                                                                                                                                                                           |
| ------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/api/monitoring/overview?days=7`                           | Comptadors (amb `p95_ms` de lectura), sèrie diària (7 o 30 dies), top 10 de rutes i d'usuaris, `monitor` i `storage` (BD, adjunts i total) (`back/src/routes/monitoring/overview.ts`; el `registerMonitoringRoutes` de `routes/monitoring.ts` ajunta les tres peces)                                             |
| `GET`   | `/api/monitoring/issues?status=&limit=`                     | Errors agrupats per fingerprint, `last_seen` descendent; `open` compta els oberts independentment del filtre                                                                                                                                                                                                     |
| `GET`   | `/api/monitoring/issues/:id/events?limit=`                  | Últimes ocurrències d'un error amb `request_id`, pila i context; 404 si no existeix                                                                                                                                                                                                                              |
| `PATCH` | `/api/monitoring/issues/:id`                                | `{ status }` amb `open`, `resolved` o `ignored`; desa `resolved_at` i qui ho ha fet, i en ignorar la foto del comptador (`dismissed_count`)                                                                                                                                                                      |
| `GET`   | `/api/monitoring/access?from=&to=&result=&username=&limit=` | Accessos amb filtre per resultat (`ok`, `fail`, `blocked`), usuari i dia (format `YYYY-MM-DD`)                                                                                                                                                                                                                   |
| `POST`  | `/api/client-errors`                                        | Errors del navegador (`kind`, `message`, `stack?`, `route?`, `app_version?`): 204 abans de traduir la pila, línia `debug` al log i fila a `monitoring_issues` amb origen `client`; 20 per minut i IP; sense sessió                                                                                               |
| `POST`  | `/api/map-engine`                                           | Cas de Leaflet (`reason`: `url`, `session_fallback`, `no-webgl2` o `failure`): suma 1 al buffer en memòria i respon 204, sense sessió ni cap dada de la persona; **només s'hi envien els motors resolts a Leaflet** (mai els èxits de MapLibre), **sense fre per IP** i abocament a `map_engine_daily` cada 60 s |

Els errors agrupats tenen tres estats: `open` (obert, cal actuar-hi), `resolved`
(resolt: l'operador considera que ja no cal actuar-hi) i `ignored` (ignorat: es considera
soroll o un cas esperat, sense acció). La diferència entre `resolved` i `ignored` és
intencional: `resolved` diu «ho he mirat i ja està», `ignored` diu «no cal mirar-ho».
Un error `resolved` que torna a aparèixer es reobre automàticament (estat `open`,
s'esborra la resolució i s'apunta `reopened_at` i `reopen_count`), perquè la
reaparició vol dir que el problema no estava tancat. Un error `ignored` **no** es
reobre: ignorar diu «això és soroll o un cas esperat» i un estat que es desfà sol
cada dia no estalvia res (ADR 0026). El que sí que es veu és el comptador: en
ignorar es desa `dismissed_count` amb el `count` del moment, i el panell i el
digest diuen quantes ocurrències han arribat des de llavors («2 noves des que es
va ignorar», «1 nous en ignorats»). Un error ignorat tampoc no dispara cap avís
de Telegram: el senyal és el panell i el digest, i el P1 només torna si algú
reobre l'error a mà. Al panell, el filtre «Mostra» tria entre
oberts, resolts, ignorats i tots; «Ignorar» només surt quan l'error no està
ignorat i el botó del costat alterna `open` ↔ `resolved` («Resoldre» /
«Reobrir»).

Els accessos (`access_events`) desen qui ha entrat, quan i amb quin resultat, mai la contrasenya, i són l'única taula amb dades personals en volum: la política és a l'ADR 0019 (`local-doc/decisions/0019-dades-personals-del-monitoratge.md`). La fila viu 90 dies, però la IP sencera i el `user_agent` només 30: el passi diari de retenció trunca la IP a la seva xarxa (`/24` o `/64`) i esborra l'agent. Els missatges d'error es redacten (`back/src/utils/privacy.ts`) i el d'un `INTERNAL_ERROR` no es desa. En esborrar un usuari des de Sistema → Usuaris, les seves files d'accessos i d'activitat s'esborren i els errors queden sense usuari.

L'auditoria (`audit_log`) és una altra cosa: desa qui ha canviat què (hidrants, incidències, agenda, punts d'interès, usuaris, ADFs i bots de Telegram) amb un resum curt, mai el cos de la petició, i **no** s'esborra amb l'usuari ni amb l'ADF (no hi ha claus foranes a posta, ADR 0022). Des de l'ADR 0032 també desa el nom de l'usuari (`actor_name`, perquè l'id no diu res quan l'usuari s'esborra) i els canvis `abans → després` (`details`, màxim 20 camps). Les revisions dels hidrants es guarden 5 anys; la resta de l'auditoria, 400 dies. Ho purga el mateix passi diari de la retenció, amb dos talls. L'historial d'un hidrant es llegeix amb `GET /api/hidrants/:id/history?adf=ID`; no hi ha cap altra ruta de lectura.

Els tipus de resposta són a `packages/contracts/src/monitoring.ts` (`MonitoringOverview`, `MonitoringIssueList`, `MonitoringIssueEvents`); `/api/monitoring/access` retorna un `AccessEvent[]`. Les sumes del resum les fa SQLite (`GROUP BY`), així que la ruta no es porta les files de tots els dies i rutes; `failed_logins` i `blocked_logins` són un `COUNT` del període. La taxa d'errors (`counters.error_rate`) es calcula amb `counters.api_errors` sobre `counters.api_requests`: numerador i denominador surten de les mateixes files, les que no són les rutes que no existeixen (`<unmatched>`) ni el sostre del buffer (`<other>`). Són bots i soroll, i un escàner amb mil URL falses amagaria la taxa. Els totals continuen sortint a `requests`, `errors` i `unmatched`, així que el tràfic no desapareix del panell. Els accessos no són al resum: tenen la seva pròpia ruta. `leaflet` és l'ús dels motors de mapa del període (`map_engine_daily`, per motiu) i és la dada amb què es decideix el futur de Leaflet; no porta cap traça de persona i les càrregues que no envien l'avís no hi surten. El panell no en fa un percentatge de càrregues: passa els casos de Leaflet a **ràtio per cada 100 usuaris actius** (`counters.active_users`), perquè els avisos són cars de comptar i poc fiables com a mostra mentre que el nombre d'usuaris actius surt de les peticions autenticades. L'`overview` retorna també `counters.p95_ms` (el p95 aproximat dels buckets de les rutes de lectura), `storage` (la mida de la BD i el WAL, el nombre de fitxers d'adjunts, els seus bytes i el total de `back/data/`; `services/storageStats.ts`) i `monitor` (`last_tick_at`, `last_digest_on`, `last_retention_at`, `alerts_enabled`, `silenced_until`, `host_series` i `proxy_trusted`), que és el que permet veure al panell si el propi monitoratge està desant, si les alertes poden arribar, si la sèrie del host és al dia (`ok`), aturada (`stale`) o absent (`missing`) i si la IP del registre és la del client o la del proxy. `proxy_trusted` és el que evita que el panell ensenyi una IP falsa: sense `TRUST_PROXY` darrere del Nginx del host, totes les peticions arriben amb la IP del proxy, `access_events` la desa com si fos del client i els frens per IP (login, Telegram i `POST /api/client-errors`) passen a comptar per a tota la instal·lació. `/readyz` informa del mateix estat en un check opcional (`checks.proxy`), que no fa fallar la preparació: un desplegament sense la variable no s'atura sol.

`POST /api/client-errors` és una de les dues escriptures obertes sense sessió (l'altra és `/api/map-engine`): recull el que només veu el navegador (excepcions, promeses rebutjades i errors de render de l'`AppErrorBoundary` d'arrel) perquè els errors de la pantalla de login també comptin. La simbolització no es fa dins de la petició: el cos es valida, es desa la feina en una cua en procés (`services/clientErrorQueue.ts`, una alhora i 20 pendents com a molt) i la resposta surt abans de traduir la pila. Si la cua és plena, l'error es desa amb la pila crua i la fila no es perd. El cos és tancat (màxim 4 KB; `kind`, `message` de 300 caràcters, `stack` de 1.200 —el que de debò s'imprimeix, amb els salts de línia—, `route` i `app_version` curts), el guard d'origen hi val igual que a la resta de mutacions, hi ha un fre de 20 peticions per minut i IP, i l'error s'agrupa a `monitoring_issues` amb `origin: "client"` (codi `CLIENT_ERROR`, `CLIENT_UNHANDLED_REJECTION` o `CLIENT_RENDER_ERROR`, mètode `PAGE` i el camí de la SPA), amb un event complet cada 5 min i la pila ja traduïda (els marcs de V8 i de Gecko es reescriuen en el seu propi format, i el primer marc dona el fingerprint). Els tres canals del navegador són a `front/src/shared/errors/`: `installClientErrorReporting()` (cridat a `main.tsx` abans de muntar React) recull `error` i `unhandledrejection`, i `AppErrorBoundary` embolcalla l'`App` i envia els errors de render com a `boundary` (`CLIENT_RENDER_ERROR`). Un error fatal del motor de mapa (`MapLibre` que perd el context WebGL, per exemple) també hi arriba: `useMapEngine` l'envia com a `boundary` amb el prefix `Motor de mapa:` i la pila original, i tot seguit canvia a Leaflet. Així el cas `failure` del comptador té la causa al costat. Si qui peta és Leaflet, l'error s'informa igualment però no compta cap cas: no hi ha cap motor on caure. A més de la línia `debug` amb `client_error` lligada al `requestId`, el panell els ensenya amb l'etiqueta «Navegador» i la regla `client_errors` del motor d'alertes avisa si n'hi ha hagut de nous dos ticks seguits. El text del client no decideix res, només s'imprimeix i es desa sanejat (espais col·lapsats, sense query a `route`); desar-lo no pot canviar la resposta.

`POST /api/map-engine` és l'altra escriptura oberta sense sessió i **no té fre per IP a propòsit**. El client només hi envia els casos en què el motor resolt és **Leaflet** (sense WebGL2, fallback de sessió, error fatal o `?engine=leaflet`); els èxits de MapLibre no es compten. El motiu és una asimetria: amb el recompte d'èxits, unes dades falses o perdudes podien amagar caigudes i fer treure Leaflet als qui el necessiten; sense èxits, el pitjor que pot fer un avís fals és fer mantenir Leaflet, que és la direcció segura. El denominador no cal enviar-lo: `user_activity_daily` ja compta els usuaris actius del dia. Darrere del Nginx del host, i sense `TRUST_PROXY`, `request.ip` és la IP del proxy: tots els navegadors comparteixen una sola clau i un fre baix (n'hi havia 30/min) descartava gairebé totes les mostres de la instal·lació. L'operació és un increment en memòria amb un espai de claus tancat —quatre motius × els dies del buffer—, així que no cal limitar-la per protegir el disc. `services/engineUsage.ts` aboca les sumes a `map_engine_daily` al tick de 60 s de `plugins/metrics.ts`, en tancar l'aplicació (el mateix hook `onClose` del plugin) i abans que `GET /api/monitoring/overview` llegeixi `leaflet`, perquè el resum no ensenyi comptes pendents i l'E2E en pugui provar el camí amb el tick aturat; si el procés mor de cop es perd, com a molt, l'últim minut de comptes, i si la BD falla el buffer es conserva per al pròxim intent.

El build del front surt amb `sourcemap: "hidden"` (`front/vite.config.ts`): el `.map` existeix a `dist/assets` —i per tant a la imatge—, però cap fitxer el referencia, així que el navegador no el baixa sol ni el service worker el precacheja. El plugin `stripSourceMapSources()` n'esborra `sourcesContent` quan el bundle ja és a `dist`: el mapa queda públic per URL (hi queden `sources`, `names` i `mappings`, no el contingut dels fitxers), però el codi font no es publica i la traducció funciona igual. L'excepció són `sw.js.map` i `workbox-*.js.map`, que `vite-plugin-pwa` escriu després del `closeBundle` del build: es queden amb `sourcesContent`, però només porten el guió que genera Workbox i fitxers de `node_modules/workbox-*` —cap codi de l'aplicació— i el backend no els demana mai, perquè només llegeix `/assets/*.js.map`. `back/src/services/sourceMaps.ts` el demana al mateix host públic (només sota `/assets/` i del nostre domini: una pila és text del client i no pot fer que el backend demani URL arbitràries), el té en memòria cau i tradueix els marcs abans de desar-los; si no el pot llegir, la pila queda tal com ha arribat.

---

## 11. Qualitat de codi: ESLint, Husky i CI

- **ESLint** (flat `eslint.config.mjs`, un per l'arrel, `front/`, `back/` i `e2e/`): `npm run lint` / `lint:fix` a arrel o paquet. Stack `typescript-eslint` (recommended) + `eslint-config-prettier`, `eslint-plugin-react-hooks` i `react-refresh` (front), i `eslint-plugin-jsx-a11y` (front, accessibilitat del JSX). Objectiu **0 errors, 0 warnings**. `no-console` via `front/src/utils/log.ts`.
- **Mida dels fitxers**: `max-lines` limita les línies de codi (sense buides ni comentaris) a 300 al back i 320 al front. El front no té cap excepció; el back en té cinc a `back/eslint.config.mjs`, amb un sostre que no pot créixer. En partir un fitxer, el sostre baixa o se'n treu l'entrada; no se n'hi afegeix cap. Es comprova amb `npm run lint`, que és el que corre el job `checks` del CI.
- **Codi mort (`knip`)**: `npm run knip` llegeix `knip.jsonc` i busca fitxers, dependències, exports i tipus que ningú no importa. Corre al job `checks` del CI. Els scripts de `back/src/scripts/`, els tests de `e2e/` i els configs de Playwright són entrades deliberades; `@vitest/coverage-v8` a l'arrel i l'àlies `selectClass` són excepcions justificades. Qualsevol altra excepció ha de dir per què.
- **Husky + lint-staged** (hook pre-commit): `.husky/pre-commit` → `npx lint-staged` (ESLint `--fix` als staged). **No `--no-verify`** sense justificació. Config a `package.json:62` (`*.{ts,tsx,js,jsx}` → `eslint --fix` + `prettier`, `*.{json,md,yml}` → `prettier`).
- **Tests del front:** Vitest al costat del codi (`front/src/**/*.test.ts(x)`): nucli del mapa, contexts, features (formularis que escriuen dades) i client d'API. Comandes: `npm test -w front` i `npm run test:coverage -w front` (el que corre al CI, amb llindar global i per carpeta). Detall a [`docs/ARCHITECTURE.md`](ARCHITECTURE.md#4-tests-i-comprovacions).
- **CI** (`.github/workflows/ci.yml`): `push` a `main`/`develop`, `pull_request` i un `schedule` diari (05:00 UTC) que només executa `audit`, per caçar CVEs noves entre commits. Set jobs: `changes` (detecta els fitxers canviats sense `npm ci` i decideix quins jobs de codi corren), `checks` (un sol `npm ci` per a `format:check`, `lint`, `typecheck`, `docs:check`, `knip` i els tests de contractes), `backend` (migracions, `db:check` i cobertura), `frontend` (cobertura), `docker` (`docker compose build`, abans copia `back/.env.example` a `back/.env` perquè Compose el demana; és també el build del codi, perquè els Dockerfile compilen contractes, back i front), `e2e` (Playwright: suite ràpida de tres projectes i build de producció amb service worker; Chromium cachejat per `package-lock.json` i informe, captures i vídeo només en fallada) i `audit` (`npm audit --omit=dev --audit-level=high`, bloquejant: només dependències de producció, i una vulnerabilitat `high` o `critical` atura el PR; les de desenvolupament queden fora i les vigila Dependabot). Els jobs amb Node fan servir la versió de `.nvmrc` (Node 26.15.0). Els canvis només de documentació només executen `checks` i `audit`; `docs/manuals/**` també executa `frontend`, `docker` i `e2e` (el manual s'importa al bundle) i `docs/DEV.md` o `docs/OSM_SYNC.md` executa `backend` (`apiDocs.test.ts` llegeix la taula de rutes). Si un job s'omet, GitHub el dona per superat i el check obligatori no queda pendent. No hi ha cap job `build` a part. Detall a [`docs/ARCHITECTURE.md`](ARCHITECTURE.md#43-ci). No desplega; l'`e2e` publica l'informe de Playwright quan falla. El check `Navegador (Playwright)` és el que s'ha de marcar obligatori a `main`.
- **Dependabot** (`.github/dependabot.yml`): PR setmanals els dilluns per a npm (arrel, el lockfile únic) i per a GitHub Actions. Els pedaços de totes les dependències s'agrupen en un sol PR; les majors de `typescript` s'ignoren a propòsit (el salt a la 7 és una decisió pròpia). El `postinstall` de `packages/contracts` fa que cada PR de Dependabot compili els contractes abans del CI.

---

## 12. Troubleshooting

| Símptoma                                        | Causa / Context                                                                    | Solució                                                                                                                                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getaddrinfo ENOTFOUND mosquitto`               | `MQTT_BROKER_URL` incorrecte segons entorn                                         | Dev local: `mqtt://localhost:1883`. Docker: `mqtt://mosquitto:1883`                                                                                                       |
| `npm ci`/`npm install` fallen amb `EBADENGINE`  | El Node del shell no és el de `.nvmrc` (26.15.0); `.npmrc` té `engine-strict=true` | `nvm use` o `fnm use` (llegeixen `.nvmrc`), comprova `node -v` → `v26.15.0` i torna-ho a provar                                                                           |
| `Not authorized` (Mosquitto)                    | `back/.env` vs `dynamic-security.json` desincronitzats                             | `npm run mqtt:sync-dynsec` (o `regen` si cal), verificar `docker compose logs mosquitto` → `Opening TLS listening socket on port 51823` (vegeu `local-doc/ops/mqtt.md#7`) |
| `Not authorized` amb `mosquitto_sub -u backend` | Hash `encoded_password` incorrecte / format JSON DynSec invàlid                    | Regenerar amb `scripts/init-dynsec.py` (Python directe, sense `mosquitto_passwd` amb expansió shell) — detall `local-doc/ops/mqtt.md#4`                                   |
| `Permission denied` generant DynSec             | `mosquitto/data` propietat `root` (contenidor) sense grup `mosquitto`              | `chown root:mosquitto`, `chmod 2770/660`, `setfacl -d -m g:mosquitto:rw` — vegeu `local-doc/ops/mqtt.md#4`                                                                |
| `docker compose config` no cal `mosquitto/.env` | Mosquitto no consumeix env en runtime                                              | Contrasenyes només a `back/.env` (`MQTT_*_PASSWORD`); el JSON és la font de veritat                                                                                       |
| Webhook Telegram `{"ok":false}` sempre          | Secret no trobat (`telegramBots.webhook_secret`)                                   | Verificar `WEBHOOK_PUBLIC_URL` i que Nginx proxya `/api/telegram/webhook/*` (vegeu §8.2)                                                                                  |
| `Token OSM no vàlid` / push 401                 | `OSM_ACCESS_TOKEN` invàlid o sense `write_api`                                     | Regenerar a https://www.openstreetmap.org/oauth2/applications, scope `write_api`                                                                                          |

---

_Darrera actualització: generat des de `back/src/routes/` (rutes), `back/.env.example`, `package.json:5`, `docs/ARCHITECTURE.md` i `docs/OSM_SYNC.md` / `local-doc/ops/mqtt.md` / `local-doc/ops/deploy.md`._
