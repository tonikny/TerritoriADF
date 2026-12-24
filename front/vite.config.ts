import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import mkcert from "vite-plugin-mkcert";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

/**
 * Destí del proxy `/api` del servidor de desenvolupament. Per defecte és el
 * backend local de sempre; els tests de navegador el canvien amb
 * `VITE_API_PROXY_TARGET` per fer servir ports propis i no xocar amb un
 * `npm run dev` obert.
 */
const apiProxyTarget = process.env.VITE_API_PROXY_TARGET ?? "http://127.0.0.1:3033";

/**
 * MapLibre cancel·la les tessel·les que ja no necessita (canvi de zoom o de
 * vista) posant `img.src = ""`: la petició que el service worker té en curs
 * s'avorta i Workbox l'acaba llançant com a `no-response`. Firefox ho mostra a
 * la consola com «Un ServiceWorker ha interceptat la sol·licitud i ha detectat
 * un error inesperat», encara que la resposta ja no interessi a ningú. Amb
 * `handlerDidError` es respon una tessel·la buida (`204`, que MapLibre sap
 * llegir) quan no hi ha ni caché ni xarxa, i la promesa de `respondWith` sempre
 * es resol. Serveix també per al cas real de tall de xarxa: la tessel·la surt
 * en blanc en lloc de fer soroll.
 */
const emptyTileOnError = {
  handlerDidError: async () => new Response(null, { status: 204 }),
};

/** Tots els fitxers d'un directori, recursivament. */
function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(path) : [path];
  });
}

/**
 * Els `.map` del build no han de publicar el codi font.
 *
 * `sourcesContent` és la part més grossa del mapa i el navegador no la fa
 * servir mai; el backend només necessita `sources` i `mappings` per traduir les
 * piles (`back/src/services/sourceMaps.ts`). S'esborra quan el bundle ja és a
 * `dist`, abans que res surti cap a la imatge. Un mapa que no es pot llegir fa
 * fallar el build: val més aturar-lo que publicar el codi sense voler.
 */
function stripSourceMapSources(): Plugin {
  let outDir = "";

  return {
    name: "territoriadf:strip-sourcemap-sources",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!outDir || !existsSync(outDir)) {
        return;
      }
      for (const file of listFiles(outDir)) {
        if (!file.endsWith(".map")) {
          continue;
        }
        const map = JSON.parse(readFileSync(file, "utf8")) as { sourcesContent?: unknown };
        if (!("sourcesContent" in map)) {
          continue;
        }
        delete map.sourcesContent;
        writeFileSync(file, JSON.stringify(map));
      }
    },
  };
}

export default defineConfig(({ command, mode }) => {
  /**
   * mkcert només fa falta al servidor de dev (HTTPS local per provar la PWA al
   * mòbil): en carregar-se, baixa el binari i consulta l'API de GitHub. En build
   * i a Vitest no hi ha de ser — el CI respon 403 per rate limit i tota la
   * suite cau a l'arrencada sense haver executat cap test.
   */
  const devCerts = command === "serve" && mode === "development" ? [mkcert()] : [];

  return {
    plugins: [
      react(),
      ...devCerts,
      tailwindcss(),
      stripSourceMapSources(),
      VitePWA({
        // El registre es fa des de React amb useRegisterSW (virtual:pwa-register/react).
        injectRegister: null,
        // Actualització automàtica: el SW nou fa skipWaiting i pren el control;
        // PwaBanner recarrega la pàgina i mostra l'avís de confirmació.
        registerType: "autoUpdate",
        // Les icones del manifest s'afegeixen soles al precache; les de la resta
        // d'assets (favicons) s'hi afegeixen explícitament per no duplicar entrades.
        includeAssets: [
          "favicon.ico",
          "favicon-16x16.png",
          "favicon-32x32.png",
          "favicon-48x48.png",
          "apple-touch-icon.png",
        ],
        manifest: {
          name: "Territori ADF",
          short_name: "TerritoriADF",
          description: "Eines pels voluntaris/es de les Agrupacions de Defensa Forestal",
          lang: "ca",
          start_url: "/",
          scope: "/",
          display: "standalone",
          background_color: "#00552B",
          theme_color: "#00552B",
          icons: [
            {
              src: "/android-chrome-192x192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/android-chrome-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
            {
              // Icona maskable pròpia: fons sòlid i el dibuix dins de la zona
              // segura del 80 %, perquè Android (WebAPK i la drecera de Firefox)
              // el retalla amb la forma del launcher. No es pot reutilitzar la de
              // 512 px: té les cantonades transparents i el text tocant a la vora.
              // `any maskable` i no només `maskable`: Firefox per a Android, a
              // partir d'Android 8, demana una icona alhora `any` i `maskable`
              // per construir la icona adaptativa de la drecera; si només en troba
              // de `maskable`, en queda una de genèrica.
              src: "/maskable-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any maskable",
            },
          ],
        },
        workbox: {
          globPatterns: [
            "**/*.{js,css,html,svg,woff,woff2}",
            // Imatges del mapa i logo: sense precache, sense connexió el navegador
            // no les té (nginx no els posa max-age) i els marcadors surten com una
            // imatge trencada. Són petits (~120 KB en total).
            "images/icons/*.png",
            "images/logo-horitzontal.png",
          ],
          // Les dades geogràfiques i les imatges grans no formen part de l'app shell.
          globIgnores: [
            "**/municipis/**",
            "**/geojson/**",
            "**/*.webmanifest",
            // No s'usa enlloc i fa 1 MB.
            "**/images/icons/hydrant-fire-hydrant-pngrepo-com.png",
            // jspdf i html2canvas (~600 KB) només fan falta per exportar a PDF i es
            // carreguen amb import() dinàmic: fora del precache per no inflar-lo.
            // Amb xarxa l'exportació funciona igual; sense xarxa, si el navegador no
            // té el chunk a la caché HTTP, en surt un avís i no es genera el PDF.
            "**/jspdf*.js",
            "**/html2canvas*.js",
            // PDF.js (~450 KB) també es carrega amb import() dinàmic per pintar
            // les miniatures de PDF: fora del precache, com jspdf.
            "**/pdf-*.js",
          ],
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [/^\/api\//, /^\/tiles\//],
          cleanupOutdatedCaches: true,
          // Les tessel·les no passen pel service worker: MapLibre en cancel·la
          // moltes en canviar de zoom i Firefox ho pot reportar com un error del
          // service worker. Nginx i la caché HTTP del navegador se n'encarreguen.
          runtimeCaching: [
            {
              // Lectura offline: dades de l'ADF i llista d'ADFs, xarxa primer. Si la
              // xarxa no respon en 3 s (o falla), es serveix la còpia emmagatzemada i
              // `OfflineNotice` n'indica l'antiguitat. Mai `/api/auth/*`: la sessió no
              // s'ha de poder reprendre des de la caché.
              urlPattern: /\/api\/(?:adfs|hidrants|adf\/boundary)\b/,
              handler: "NetworkFirst",
              method: "GET",
              options: {
                cacheName: "api-data",
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              // Incidències: també offline, perquè consultar-les sense cobertura és
              // prioritari a camp. Caché pròpia: el detall d'una incidència ocupa una
              // entrada per id i no ha d'expulsar les dades bàsiques de l'ADF.
              // Contrapartida acceptada: en un dispositiu compartit, un altre
              // voluntari podria veure una incidència que no és seva fins que es
              // tanqui la sessió (`api-*` s'esborra en logout i en rebre un 401).
              urlPattern: /\/api\/incidencies\b/,
              handler: "NetworkFirst",
              method: "GET",
              options: {
                cacheName: "api-incidencies",
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: { statuses: [200] },
              },
            },
            // Tessel·les del mapa: CacheFirst, 30 dies i una caché per font, perquè
            // l'orto o el relleu no expulsin el mapa base. Mides mesurades al
            // Montseny (zoom 10–14): OSM ~33 KB, OpenTopoMap ~46 KB i
            // terrain-RGB de l'ICGC ~240 KB (512 px). Sostre total ~66 MB.
            // Una ADF d'uns 500 km² necessita ~200 tessel·les de 256 px per al
            // zoom 10–14 i ~60 de terrain (512 px, la meitat per eix).
            {
              urlPattern: /\/tiles\/osm\/\d+\/\d+\/\d+\.png$/,
              handler: "CacheFirst",
              options: {
                cacheName: "tiles-osm",
                plugins: [emptyTileOnError],
                expiration: {
                  maxEntries: 600,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                  purgeOnQuotaError: true,
                },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: /\/tiles\/opentopo\/\d+\/\d+\/\d+\.png$/,
              handler: "CacheFirst",
              options: {
                cacheName: "tiles-opentopo",
                plugins: [emptyTileOnError],
                expiration: {
                  maxEntries: 400,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                  purgeOnQuotaError: true,
                },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: /\/tiles\/ign-raster\/\d+\/\d+\/\d+\.jpeg$/,
              handler: "CacheFirst",
              options: {
                cacheName: "tiles-ign-raster",
                plugins: [emptyTileOnError],
                expiration: {
                  maxEntries: 400,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                  purgeOnQuotaError: true,
                },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: /\/tiles\/ign-orto\/\d+\/\d+\/\d+\.jpeg$/,
              handler: "CacheFirst",
              options: {
                cacheName: "tiles-ign-orto",
                plugins: [emptyTileOnError],
                expiration: {
                  maxEntries: 400,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                  purgeOnQuotaError: true,
                },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              // El relleu 3D i el hillshade comparteixen URL, així que la segona
              // font surt de la mateixa entrada de caché.
              urlPattern: /\/tiles\/icgc-terrain\/\d+\/\d+\/\d+\.png$/,
              handler: "CacheFirst",
              options: {
                cacheName: "tiles-terrain",
                plugins: [emptyTileOnError],
                expiration: {
                  maxEntries: 150,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                  purgeOnQuotaError: true,
                },
                cacheableResponse: { statuses: [200] },
              },
            },
          ],
        },
      }),
    ],
    /**
     * Els dos motors de mapa es carreguen amb `import()` dinàmic (Leaflet només
     * quan toca, i MapLibre abans de muntar React). Si no es declaren aquí, Vite
     * els descobreix a mig vol, re-optimitza les dependències i la petició del
     * `import()` acaba en un 504: el navegador diu «error loading dynamically
     * imported module» i el mapa no es carrega. Declarats, arriben pre-bundlats
     * des de l'arrencada del servidor de dev. PDF.js també es carrega amb
     * `import()` dinàmic per a les miniatures de PDF.
     */
    optimizeDeps: {
      include: ["maplibre-gl", "@vis.gl/react-maplibre", "leaflet", "react-leaflet", "pdfjs-dist"],
    },
    resolve: {
      // Àlies de `src` (vegeu `tsconfig.json`). Regex i no la cadena `@` perquè
      // `@territoriadf/contracts` no hi coincideixi; Vitest hereta aquesta config.
      alias: [
        { find: /^@\//, replacement: `${fileURLToPath(new URL("./src", import.meta.url))}/` },
      ],
    },
    build: {
      // `hidden`: el `.map` es genera (el backend el llegeix per traduir les
      // piles de `/api/client-errors`, vegeu `back/src/services/sourceMaps.ts`)
      // però cap fitxer no el referencia, així que el navegador no el baixa sol
      // ni el service worker el precacheja. I `stripSourceMapSources()` n'esborra
      // el codi font: el mapa és públic per URL, la traducció no.
      sourcemap: "hidden",
      rolldownOptions: {
        output: {
          // La llibreria del motor és un bundle precompilat de ~1,1 MB que no
          // canvia entre desplegaments; el nostre adaptador sí. Separar-los fa
          // que una versió nova de l'app no invalidïi la caché immutable de
          // MapLibre (i el mateix per a Leaflet).
          advancedChunks: {
            groups: [
              // React primer: si no, el nucli se'l queda el grup de Leaflet i
              // l'entry acaba important el chunk de Leaflet (i index.html el
              // preloada) encara que el motor sigui MapLibre. L'ordre importa:
              // el primer grup que encaixa guanya.
              {
                name: "react",
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              },
              { name: "maplibre-gl", test: /node_modules[\\/]maplibre-gl[\\/]/ },
              {
                name: "leaflet",
                test: /node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/,
              },
            ],
          },
        },
      },
    },
    // `vite preview` serveix el build de producció. El projecte E2E del
    // service worker l'usa, així que necessita el mateix proxy `/api`; les
    // tessel·les les intercepta el fixture i en producció les proxy el Nginx.
    preview: {
      host: "127.0.0.1",
      proxy: {
        "/api": {
          target: apiProxyTarget,
          changeOrigin: false,
          secure: false,
        },
      },
    },
    server: {
      host: true, // Això fa que serveixi a la IP local
      port: 3003,
      proxy: {
        "/api": {
          target: apiProxyTarget,
          changeOrigin: false,
          secure: false,
        },
        "/tiles/osm": {
          target: "https://tile.openstreetmap.org",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/tiles\/osm/, ""),
        },
        "/tiles/opentopo": {
          target: "https://tile.opentopomap.org",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/tiles\/opentopo/, ""),
        },
        "/tiles/ign-raster": {
          target: "https://tms-mapa-raster.ign.es/1.0.0/mapa-raster",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/tiles\/ign-raster/, ""),
        },
        "/tiles/ign-orto": {
          target: "https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/tiles\/ign-orto/, ""),
        },
        "/tiles/icgc-terrain": {
          target: "https://geoserveis.icgc.cat/servei/catalunya/contextmaps-terreny-5m-rgb/wmts",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/tiles\/icgc-terrain/, ""),
        },
      },
    },
  };
});
