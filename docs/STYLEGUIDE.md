# Llibre d'estil

Sistema visual de TerritoriADF: què hi ha, per què i com s'usa. La font de veritat
és el codi; aquest document l'explica i no el substitueix.

- **Tokens i base**: `front/src/styles/index.css`
- **Classes compostes** (botons, inputs, quadres, popups): `front/src/styles/uiStyles.ts`
- **Icones**: `front/src/shared/ui/Glyphs.tsx` i `front/src/utils/incidenciaConstants.ts`
- **Regla d'icones**: [`ARCHITECTURE.md`](ARCHITECTURE.md) § 2.3

## 1. Principis

1. **Marca del logo**: verd `#014a1e` i groc `#fed401`. **Cap blau** a la
   interfície ni a les capes del mapa, ni `#007bff` ni utilitats `blue-*`.
   L'única excepció són els tons de rol: blau suau per a coordinació
   (`coord-soft` / `coord-border`) i vermell suau per a administració
   (`admin-soft` / `admin-border`).
2. **Paper càlid**: fons `#f3f1e6`, targetes blanques, vora d'1 px. L'ombra és
   només per al que flota.
3. **Llegibilitat abans que densitat**: res per sota de 14 px (dues excepcions
   deliberades, § 3). Cos a 500: el 400 de Barlow s'aprima massa a l'exterior.
4. **Tot en `rem`**: «Mida de text» (90–130 %) ha de fer créixer la UI sencera,
   inclosa la barra del bottom sheet.
5. **Mòbil primer**: 393 px és l'amplada de referència; l'escriptori és una
   adaptació a partir de `56rem` (`tb:`).

## 2. Color

Tots viuen a `@theme` d'`index.css` i es fan servir com a utilitats (`bg-primary`,
`text-muted`, `border-soft`…). Mai un color literal en un component.

| Token           | Valor     | Ús                                                    |
| --------------- | --------- | ----------------------------------------------------- |
| `canvas` / `bg` | `#f3f1e6` | fons de pàgina i del panell lateral                   |
| `surface`       | `#ffffff` | targetes, fulls, botons blancs                        |
| `ink`           | `#16241b` | text principal                                        |
| `muted`         | `#47544d` | text secundari, metadades                             |
| `faint`         | `#8a948c` | text terciari                                         |
| `border`        | `#d9d6c6` | vores suaus, separadors                               |
| `border-strong` | `#8f9384` | vora de controls i targetes                           |
| `soft`          | `#eae7d9` | fons suau, `hover` de botons i files                  |
| `primary`       | `#014a1e` | acció, enllaç, pestanya activa                        |
| `primary-hover` | `#013715` | `hover` del verd                                      |
| `accent`        | `#fed401` | senyal: barra de pestanyes, comptadors, cel·la activa |
| `alert`         | `#b3261e` | error, fora de servei, esborrar                       |
| `warn`          | `#9a5b00` | conflicte, revisió, pendent                           |
| `ok`            | `#1f7a4d` | operatiu, sincronitzat, resolt                        |
| `coord-soft`    | `#e7f1fb` | fons suau de les accions i informació de coordinació  |
| `coord-border`  | `#b8d2ec` | vora dels blocs de coordinació                        |
| `admin-soft`    | `#fbeae8` | fons suau de les accions i informació d'admin         |
| `admin-border`  | `#ebc1bc` | vora dels blocs d'administració                       |

- **El groc no és text sobre blanc**: només farciment, amb `text-ink` a sobre (o
  `bg-primary` quan el groc és el text, com a la pestanya activa).
- **Estats**: sempre `ok` / `warn` / `alert`, amb el patró `bg-X/10` +
  `border-X/30` + `text-X` per als avisos i `text-X` sol per al text.
- **Rols**: tots els blocs de rol fan servir el mateix patró (fons suau, vora del
  to i `rounded-lg`): `roleSurfaceClass("coord")` en blau i
  `roleSurfaceClass("admin")` en vermell. Les etiquetes de rol, `roleTagClass`;
  els botons de coordinació, `coordButtonClass`; els acordions,
  `tone="coord"` o `tone="admin"` de `CollapsibleSection`. No es mesclen tons
  amb vores d'un altre color ni fons sense vora. L'etiqueta del nom al mapa
  també fa servir el to del rol: blanca per a voluntariat, blava per a
  coordinació i vermella per a administració, amb fons translúcid.
- **Prohibit**: colors de la paleta de Tailwind (`red-*`, `orange-*`, `gray-*`,
  `neutral-*`…). Si falta un to, s'afegeix un token, no una utilitat.

## 3. Tipografia

Barlow 400/500/600 per a la UI i IBM Plex Mono 400/500 per a dades. Cos 16 px a
500; els títols, a 600.

| Token       | Mida / línia | Pes | Ús                               |
| ----------- | ------------ | --- | -------------------------------- |
| `text-xs`   | 14 / 20      | 600 | etiquetes, comptadors, metadades |
| `text-sm`   | 15 / 21      | 500 | text de formularis i files       |
| `text-base` | 16 / 24      | 500 | cos i títols de secció           |
| `text-lg`   | 18 / 24      | 600 | títols de pantalla               |
| `text-xl`   | 21 / 26      | 600 | títols grans                     |
| `text-2xl`  | 26 / 31      | 600 | xifres destacades                |

- Els títols de secció (`panel-title`, `CollapsibleSection`, capçaleres de node i
  de llista) fan `text-base font-semibold`.
- **No** `text-[…]` per a text: només per a emojis i icones de domini
  (`text-[1.3rem]`, `text-[2.5rem]`).
- Excepcions a la regla de 14 px: escala/atribució del mapa (10–12 px, chrome del motor).

## 4. Espai, ràdios i elevació

- **Ràdios**: `rounded-md` (8 px) per a botons, inputs i controls; `rounded-lg`
  (10 px) per a quadres, targetes i llistes; `rounded-xl` (14 px) per al full i
  el panell lateral; `rounded-full` per a barres de progrés i comptadors;
  `rounded-t-lg` a la cel·la activa de la barra.
- **Padding de control**: 10 px horitzontals (`px-2.5`) i 4 px verticals; tots
  els botons i inputs el comparteixen (`buttonPx` a `uiStyles.ts`).
- **Files**: `px-3 py-2` (llista) o `px-3 py-2.5` (llista amb dues línies).
  Seccions: `p-3` dins d'un quadre, `p-4` a la pàgina.
- **Alçada de control**: 32 px (`min-h-8`) per a tot: botons, inputs, selects i
  capçaleres d'acordió. Els quadrats de mapa fan 34 px (`w-8.5 h-8.5`).
- **Tacte**: amb punter gruixut (`pointer: coarse`, `index.css`) tot botó,
  select i camp puja a 44 px. És la mida que s'encerta amb guants i amb el mòbil
  en moviment; amb ratolí es manté la densitat de 32 px. Tres excepcions: els
  marcadors del mapa (Leaflet els dona `role="button"` i la mida mínima estirava
  la icona), els botons amb `compact-tap` (els del panell de mesura, que es
  queden a 32 px perquè el panell no creixi) i els controls propis del motor
  (zoom i brúixola), que mantenen la mida de Leaflet o MapLibre.
- **Elevació** (tokens `shadow-*`): `shadow-control` per a controls i targetes,
  `shadow-panel` per a popups i menús, `shadow-chrome` per a barres fixes i
  `shadow-sheet` per al full. No s'inventen ombres amb `shadow-[…]`.

## 5. Icones

Dues famílies que no es barregen (detall a [`ARCHITECTURE.md`](ARCHITECTURE.md) § 2.3):

- **Domini**: emojis amb significat (tipus d'incidència, prioritat, estat,
  plataforma). Surten de les constants i es pinten igual a totes les vistes.
- **Acció**: SVG de `Glyphs.tsx` (24×24, `currentColor`, traç rodó):
  - `ActionGlyph` → 18 px, traç 2,2, dins de botons.
  - `TabGlyph` → 23 px, traç 2,2, barra de pestanyes.
  - `Glyph` → 20 px, traç 2, controls de mapa i capçaleres.

Mai un emoji en un botó d'acció ni un `<svg>` escrit a mà dins d'un component.

## 6. Components

### Botons (`uiStyles.ts`)

| Classe                 | Alçada | Ús                                      |
| ---------------------- | ------ | --------------------------------------- |
| `primaryButtonClass`   | 32     | acció principal                         |
| `dangerButtonClass`    | 32     | esborrar (ple, `w-full`)                |
| `filledButtonClass`    | 32     | ple amb fons triat (`bg-ok`, `bg-warn`) |
| `secondaryButtonClass` | 32     | acció secundària blanca                 |

| `secondaryTightClass` | 32 | icona + text a 2 px («↓ OSM») |
| `secondaryRowClass` | 32 | com l'anterior, text de 14 px (files) |
| `iconButtonClass` | 32 | només icona, quadrat |
| `floatingButtonClass` | 34 | control flotant sobre el mapa |

Per a un selector exclusiu (per exemple Mes/Setmana/Properes de l'agenda) hi ha el segmentat: `segmentedControlClass` posa una barra amb fons `soft` i vora, i `segmentedItemClass` / `segmentedItemActiveClass` fan l'element actiu blanc amb `shadow-control`.

- Totes comparteixen 10 px de padding horitzontal. **No** s'hi afegeixen `px-*`,
  `py-*`, `gap-*` ni `text-*` al consumidor: en un xoc guanya l'utilitat que surt
  més tard al CSS, no la que s'escriu més a prop. Si cal una variant, s'afegeix a
  `uiStyles.ts`.

### Inputs i selects

`inputClass` (32 px, `px-2.5`, `text-base` perquè iOS no faci zoom),
`selectClass` i `compactSelectClass` (15 px, per a files etiqueta + control).

### Notificacions

Els avisos (`react-toastify`, `theme="colored"`) usen els tokens de la marca
(`ok`, `warn`, `alert` i `primary`) sobre text blanc. Els colors per defecte de
la llibreria no arriben a 4,5:1 (el verd `#07bc0c` en fa 2,3) i es
sobreescriuen a `index.css` amb les variables `--toastify-color-*`.

La forma és la d'una targeta flotant: 12 px de marge amb la vora, cantonada
`--radius-xl`, ombra llarga i suau (`--toastify-toast-shadow`) i una fila clara
a la vora de dalt. Al mòbil conserva el marge i la cantonada (la llibreria, per
defecte, l'estira de vora a vora i li treu la cantonada).

La X de tancar va en absolut a la cantonada, així que l'avís li reserva a la
dreta (`padding-right`) just el seu quadre més 4 px: 2,5 rem amb la X de 32 px, i
2,875 rem amb el dit, quan la X és l'objectiu tàctil de 44 px. El text mai no hi
passa per sota i no perd amplada de més.

Els avisos es poden tancar arrossegant-los cap als costats (ratolí i dit):
`draggable` amb direcció horitzontal i un llindar del 40 % de l'amplada. El
gest vertical continua fent scroll (`touch-action: pan-y`).

El contenidor posa `role="alert"` a cada avís (és el valor per defecte de
`react-toastify`), així que un lector de pantalla el llig tot sol. Els errors
que no van per toast, sinó escrits a la mateixa pantalla (formularis i avisos
de sincronització), porten `role="alert"` al paràgraf o al requadre. El progrés
d'un job porta `role="status"` al text i `role="progressbar"` amb
`aria-valuenow` a la barra.

### Formularis

Els errors de camp es lliguen al camp amb `aria-invalid` i `aria-describedby`, i
den el focus al primer camp amb error. Els ajudants viuen a
`front/src/shared/ui/fieldErrors.ts` (`fieldErrorProps` i `useFocusFirstError`) i
el missatge, a `front/src/shared/ui/FieldError.tsx`. El missatge porta `role="alert"` i un `id` estable
(`<camp>-error`). Si el camp té un text d'ajut, el seu `id` va també a
`aria-describedby`, davant de l'error. Els formularis amb validació pròpia porten `noValidate` perquè
el missatge el done l'aplicació i no el navegador. Les regles de contrasenya
(longitud mínima i les dues noves iguals) viuen en una sola funció,
`front/src/utils/passwordRules.ts`, que comparteixen el canvi de contrasenya,
la pantalla d'un enllaç d'accés i el hook que envia a l'API. Les del formulari
d'ADF fan el mateix a `adfDraftErrors`, a `front/src/features/adfs/adfDraft.ts`. Un error que no és d'un camp
(servidor caigut, credencials dolents) sigueu un toast o un paràgraf amb
`role="alert"`; no es penja del camp.

### Quadres i llistes

`rounded-lg` + `border border-border-strong` + `shadow-control` per als quadres;
`divide-y divide-soft` per a llistes dins d'un quadre; `border-soft` per als
separadors de files. Els comptadors són `rounded-full bg-accent text-ink text-xs`.

### Barra de pestanyes i bottom sheet

- La barra té cinc pestanyes amb sessió (quatre sense sessió, perquè **Activitat** no surt) i les etiquetes van a `text-sm` (14 px). Va sobre `accent`; la pestanya activa **inverteix** els colors
  (`bg-primary text-accent`, `rounded-t-lg`; la primera cel·la només arrodoneix
  la dreta perquè l'esquerra la retalla el panell).
- `--sheet-bar-h` és l'única font de l'alçada de la barra tancada
  (`calc(16px + 2.75rem)`) i la fan servir el full, els controls del mapa i els
  adaptadors de Leaflet i MapLibre. En JS, `tabBarHeight()` de
  `front/src/components/layout/metrics.ts` replica la fórmula.
- El full s'ancora a tancat, 60 % i 95 % de la finestra; els ancoratges es
  calculen una vegada per arrossegament.

### Controls de mapa

Botons blancs de 34 px amb `shadow-control` dins de `controlContainerClass`
(`z-990`), i el zoom i l'atribució a `bottom: var(--sheet-bar-h)` quan el full és
tancat. El menú de capes viu en un portal a `document.body` amb `z-1100` perquè
quedi per sobre del full. La pantalla completa es demana sobre
`document.documentElement`, així que `body` (i el portal) sempre queda dins de
l'element a pantalla completa.

### Càrrega

L'únic indicador de càrrega és la flama de la marca que batega:
`FlameSpinner` de `front/src/shared/ui/FlameSpinner.tsx` (1,25 s, escala
0,86–1,14 i llum del 10 al 62 %). Substitueix el text «Carregant...» a tot
arreu: el text es queda com a `aria-label` dins d'un `role="status"`, no a la
vista. Mides: 24 px a les pestanyes i 32 px quan ocupa una àrea gran (mapa,
càrrega inicial de l'app).

- Els tons càlids de la flama (`--flame-hot`, `--flame-mid`, `--flame-deep`)
  són propis de la il·lustració, declarats dins de `.flame-spinner` a
  `styles/index.css`; no entren al `@theme` perquè no són colors d'interfície.
- Només s'anima `transform` i `opacity`, i amb `prefers-reduced-motion` queda
  quieta.
- `map/MapSurface.tsx` no pot importar `shared/`: qui el munta ha de passar-li
  el spinner per la prop obligatòria `loadingFallback`
  (`features/map-view/MapCanvas.tsx`); la capa no té cap text de càrrega propi.

## 7. Capes (`z-index`)

| Capa        | Valor                                       | Element |
| ----------- | ------------------------------------------- | ------- |
| 900         | atribució del mapa                          |
| 990         | controls del mapa (`controlContainerClass`) |
| 1000        | bottom sheet                                |
| 1040 / 1050 | avís d'ADF (bloqueig / targeta)             |
| 1100        | menú de capes                               |
| 2000        | popups del mapa                             |
| 6000        | modals                                      |

Un `z-index` nou ha d'entrar en aquesta escala i no pot quedar dins d'un context
d'apilament que l'atrapi (per això el menú de capes és un portal). Els portals a
`document.body` només es pinten si `body` queda dins de l'element a pantalla
completa: per això es posa a pantalla completa l'arrel de la pàgina i no un
contenidor intern.

## 8. Accessibilitat i mòbil

- Controls de 32 px i pestanyes de 44 px: prou grans per al dit.
- Focus visible sempre: halo blanc + anell verd (`--focus-halo`, `--focus-ring`).
- Contrast: groc només amb tinta a sobre; text `muted` sobre paper, no `faint`.
- Les animacions respecten `prefers-reduced-motion`.
- La UI es prova a 90 %, 100 %, 115 % i 130 % de «Mida de text», i a 393 px
  d'ample: res no pot quedar retallat ni tapar els controls del mapa.

## 9. Com afegir una peça nova

1. Mira si ja existeix una variant a `uiStyles.ts`; si no, afegeix-la allà
   (una classe, un comentari d'ús).
2. Fes servir els tokens de color i les mides de la taula; res de valors
   literals.
3. Tria la icona: domini (emoji) si és vocabulari, acció (`Glyphs.tsx`) si fa
   alguna cosa.
4. Comprova els tres estats visuals: normal, `hover`/actiu i desactivat.
5. Passa `npm run typecheck`, `npm run lint`, `npm run build -w front` i mira-ho
   al navegador a 393 px amb «Molt gran».
