# Manual del públic

Aquest manual és per a qualsevol persona que vulgui consultar el mapa de TerritoriADF **sense compte ni contrasenya**. És un mapa de consulta: serveix per veure els hidrants i les incidències que les ADFs han marcat com a públiques.

No cal instal·lar res ni registrar-se. Només cal obrir l'adreça de la instància al navegador.

**Què pots fer**

- Veure el mapa d'una ADF i moure't per la zona.
- Consultar els hidrants: estat, data de revisió, tipus, posició, acoblaments, pressió, diàmetres, carrer, barri i fotos.
- Veure les incidències **públiques** que hi ha al mapa.
- Consultar la llista d'hidrants i la d'incidències públiques.
- Compartir la ubicació d'un hidrant o obrir el punt a Google Maps o Apple Maps.
- Canviar el mapa base, les capes i la mida del text.
- Instal·lar-ho com una app al mòbil.

---

## 1. Obrir el mapa

1. Obre l'adreça de la instància al navegador. Te la pot donar qualsevol persona que faci servir l'app.
2. A la pestanya **ADF**, tria l'ADF que vols consultar a la llista desplegable.
3. El mapa carrega els hidrants i les incidències públiques d'aquella ADF.

No cal iniciar sessió. Les pestanyes **Seguiment** i **Usuaris** et demanaran un compte; no les necessites per consultar el mapa.

---

## 2. El panell i les pestanyes

- **Ordinador:** el mapa ocupa l'esquerra i el panell la dreta. Els botons de les pestanyes són a dalt del panell.
- **Mòbil:** el panell és una fulla a baix. Toca la barra per obrir-la i veuràs les pestanyes a baix de tot.

Pestanyes que et serveixen: **ADF**, **Informes**, **Ajustos** i **Ajuda**.

Quan obres un hidrant o una incidència, el contingut del panell canvia per la seva fitxa. El botó **Tancar** (X) de dalt la tanca.

---

## 3. El mapa

- **Zoom:** botons `+` i `−`, o els dits (pinça) al mòbil.
- **Moure't:** arrossega el mapa.
- **Capes** (icona de capes, a dalt a la dreta): mapa base (OpenStreetMap, OpenTopoMap, Raster IGN, Ortoimagen IGN), superposicions tècniques (risc d'incendi, perill, probabilitat d'ignició, biomassa) i què es veu (hidrants i incidències). Amb el motor MapLibre també hi ha **Relleu 3D** i el seu botó **x2**.
- **Pantalla completa:** amplia el mapa a tota la pantalla. Es torna a prémer per sortir.
- **Escala i zoom** es mostren a baix a l'esquerra.

---

## 4. Colors dels hidrants (llegenda)

| Icona          | Vol dir                                  |
| -------------- | ---------------------------------------- |
| Verd           | Operatiu i revisat aquest any            |
| Verd apagat    | Operatiu, però no revisat aquest any     |
| Vermell        | Fora de servei i revisat aquest any      |
| Vermell apagat | Fora de servei, sense revisió aquest any |
| Negre          | No hi ha data de revisió coneguda        |

A la pestanya **Ajuda** tens la llegenda en un acordió i pots obrir el manual del públic sense sortir de l'app.

---

## 5. Consultar un hidrant

1. Toca la icona d'un hidrant al mapa.
2. S'obre la seva fitxa amb les dades: estat, data de revisió, tipus, posició, acoblaments, pressió, diàmetres, carrer i número, barri.
3. Si el hidrant té fotos, surten a la fitxa.

A baix de la fitxa tens dos botons:

- **Compartir ubicació:** copia un enllaç al porta-retalls. Qui el rebi obrirà el mapa amb aquest hidrant obert.
- **Obrir en navegador GPS:** obre Google Maps o Apple Maps amb el punt, per anar-hi.

---

## 6. Consultar les incidències

Al mapa surten les incidències marcades com a **públiques**. Cada tipus té una icona:

| Icona | Tipus                       |
| ----- | --------------------------- |
| ⚠️    | Incidència genèrica         |
| 🔥    | Foc de vegetació / forestal |
| 💨    | Columna de fum              |
| 🚗    | Accident de trànsit         |

La prioritat surt amb un color: 🟢 baixa, 🟠 mitjana, 🔴 alta.

1. Toca la icona d'una incidència al mapa (o obre-la des de **Informes → Incidències**).
2. A la fitxa veuràs el títol, el tipus, la prioritat, l'estat i l'historial de canvis.
3. L'estat pot ser **Obert**, **En progrés**, **Resolt** o **Tancat**.

Si una incidència no surt al mapa, no és pública.

---

## 7. Buscar a les llistes (Informes)

La pestanya **Informes** té dues llistes plegables: **Hidrants** i **Incidències**.

- A **Hidrants** pots escriure a **Cerca per carrer/barri...** i filtrar per estat.
- A **Incidències** pots filtrar per estat i per prioritat.
- Toca qualsevol fila per obrir aquell hidrant o aquella incidència al mapa.

---

## 8. Ajustos

A **Ajustos** pots:

- Canviar la **mida del text** de l'app.
- Triar el **motor de mapa**: automàtic, MapLibre o Leaflet. L'automàtic va bé a la majoria de dispositius.

---

## 9. Instal·lar-ho al mòbil

- **Android amb Chrome:** en obrir el lloc surt un avís «Instal·la». Si no surt: menú (⋮) → **Instal·la l'aplicació**.
- **Android amb Firefox:** menú (⋮) → **Instal·la**.
- **iPhone:** botó **Compartir** → **Afegeix a la pantalla d'inici**.

L'app instal·lada s'obre més de pressa i ocupa tota la pantalla.

---

## 10. Privacitat i límits

- No cal cap compte. El navegador desa les teves preferències (mapa base, capes, mida de text i motor) i l'ADF que has triat.
- El mapa és **només de consulta**: no es poden editar hidrants, crear incidències ni veure dades privades de les ADFs.
- Les posicions de les unitats no són públiques i no surten en aquesta vista.
- Cal connexió a internet per carregar les dades.

---

## 11. Problemes habituals

| Situació                          | Solució                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------- |
| El mapa surt gris o buit          | Comprova la connexió i recarrega la pàgina.                                     |
| No surt cap hidrant               | A la pestanya **ADF**, comprova que has triat una ADF.                          |
| Una incidència no apareix         | Només surten les incidències públiques.                                         |
| No puc editar ni crear res        | És un mapa de consulta: per treballar-hi cal un compte de l'ADF.                |
| La pàgina va lenta al mòbil       | Tanca pestanyes, desactiva el relleu 3D i deixa només les capes que necessites. |
| No trobo l'adreça de la instància | Demana-la a qualsevol persona que faci servir l'app.                            |
