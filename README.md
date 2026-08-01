# Gașca 🎉

Jocuri de petrecere în română, în browser. Un ecran mare face pe tabla de joc,
telefoanele voastre sunt controllerele — sau, dacă n-aveți chef de rețea, jucați
toți de pe un singur dispozitiv, pasându-l de la unul la altul.

Șase jocuri: trei formate internaționale și trei românești.

---

## Cum îl pornești

### Varianta 1 — fără să instalezi nimic

Deschide **`index.html`** direct în browser (dublu-click). Alege
**Un singur dispozitiv**, scrii numele celor care joacă și gata.

Aplicația îți spune de fiecare dată cine urmează la rând și te pune să confirmi
înainte să arate ceva privat, ca să nu tragă nimeni cu ochiul.

> Nu are nevoie de internet, de server sau de vreun build step. Sunt fișiere
> statice: HTML, CSS și JavaScript simplu.

### Varianta 2 — fiecare de pe telefonul lui

Pentru asta e nevoie de un server care să lege telefoanele între ele. Releul e
în `server/server.js` și **nu are nicio dependință** — nu rulezi `npm install`,
ai nevoie doar de [Node.js](https://nodejs.org) instalat.

```bash
node server/server.js
```

Releul îți scrie în consolă adresele:

```
  Pe calculatorul ăsta (ecranul mare):
     http://localhost:8787

  Pe telefoane, în aceeași rețea Wi-Fi:
     http://192.168.1.14:8787
```

1. Pe laptopul/TV-ul care ține ecranul mare deschizi `http://localhost:8787`,
   apeși **Deschide o cameră** → **Telefoane din aceeași rețea**.
2. Apare un cod din patru litere.
3. Fiecare deschide pe telefon adresa cu IP-ul, apasă **Intră în cameră** și
   scrie codul.

Poți schimba portul: `node server/server.js 9000`.

### Varianta 3 — prieteni de oriunde, prin internet

Aici e nevoie de două lucruri: prietenii tăi trebuie **să poată încărca pagina**
și **să ajungă mesajele** între voi. Niciunul nu merge de pe discul tău.

#### Pasul 1 — pune pagina online (GitHub Pages, gratuit)

Ai nevoie de un cont GitHub. Din folderul proiectului:

```bash
git init && git add . && git commit -m "Gașca"
```

Creezi un depozit gol pe github.com, apoi:

```bash
git remote add origin https://github.com/UTILIZATORUL-TAU/gasca.git
git branch -M main && git push -u origin main
```

În depozit: **Settings → Pages → Source: Deploy from a branch → `main` / `root`**.
După un minut ai o adresă de forma `https://utilizatorul-tau.github.io/gasca/`.

> Merge orice găzduire de fișiere statice — Netlify, Cloudflare Pages, ce ai la
> îndemână. Nu e nevoie de nimic pe partea de server.

#### Pasul 2 — deschide camera

Pe adresa aia apeși **Deschide o cameră → Prieteni de oriunde, prin internet**.
Primești un cod din șase litere și un **link gata făcut, cu codul în el**. Îl
trimiți prietenilor pe WhatsApp și ei doar îl deschid și își scriu numele.

Ține fereastra gazdei deschisă cât jucați: ea ține scorurile și starea jocului.

#### Cum funcționează, ca să știi ce accepți

Nu ridici niciun server. Mesajele trec printr-un **broker MQTT public** (EMQX,
HiveMQ sau Mosquitto — poți alege din ecranul „avansat”), care nu face decât să
le împrăștie mai departe. Clientul MQTT e scris de mână în
`js/core/mqtt.js`, deci tot fără dependințe.

**Ce înseamnă „public”:** brokerul e deschis oricui. Cine ar ghici codul camerei
ar putea citi ce se trimite — nume, răspunsuri, scoruri. De aceea codurile din
modul ăsta au șase litere, nu patru. Pentru o seară de jocuri e în regulă, dar
nu tratați chatul ca pe unul privat.

Dacă vrei intimitate reală, găzduiește tu `server/server.js` (Render, Fly.io,
Railway — oriunde rulează Node) și pune adresa lui `wss://…` în ecranul
„avansat”. Codul aplicației nu se schimbă deloc.

> Pe o pagină servită prin `https` browserul cere `wss://`. Aplicația comută
> singură pe adresa securizată a brokerului, nu trebuie să faci nimic.

### Varianta 4 — probă rapidă, într-un singur browser

**Deschide o cameră** → **Alte ferestre ale acestui browser**. Jucătorii deschid
aceeași pagină în taburi noi și intră cu codul. Merge prin `BroadcastChannel`,
fără server, dar toată lumea stă la același calculator. Bun ca să încerci
jocurile înainte de petrecere.

> Varianta asta are nevoie de pagina servită prin `http://`. Dacă ai deschis
> fișierul direct de pe disc (`file://`), taburile nu se văd între ele.

---

## Jocurile

| Joc | Origine | Jucători | Ce se întâmplă |
|---|---|---|---|
| 🧠 **Trivia România & Lume** | ro + internațional | 1–12 | Opt întrebări cu patru variante. Punctezi și pentru viteză. |
| 😂 **Răspunsuri Haioase** | internațional | 2–12 | O temă absurdă, fiecare scrie un răspuns, apoi votați cel mai bun. |
| 🤥 **Minciuna** | internațional | 2–12 | Inventezi un răspuns fals credibil, apoi cauți adevărul printre minciuni. |
| 🪶 **Fazan** | românesc | 2–10 | Fiecare cuvânt începe cu ultimele două litere ale celui dinainte. |
| ✏️ **Țară, Oraș, Animal, Lucru** | românesc | 2–12 | Se dă o literă, completezi categoriile. Primul care termină dă STOP. |
| 🧓 **Proverbe Românești** | românesc | 1–12 | Îți dăm începutul proverbului, tu pui sfârșitul. |

Câteva detalii care contează la masă:

- **Fazan** nu respinge singur un cuvânt. Dicționarul are vreo mie de cuvinte
  românești, dar limba are mult mai multe — așa că orice cuvânt necunoscut e
  trimis la **votul celorlalți jucători**. Cine nu votează e considerat „de
  acord”. Cine nu poate continua ia o literă din F‑A‑Z‑A‑N.
- **Țară, Oraș, Animal, Lucru** dă 10 puncte pentru un răspuns pe care nu-l are
  nimeni altcineva, 5 dacă se repetă și 15 dacă ești singurul care a completat
  categoria. Răspunsurile greșite se taie de pe ecranul mare, apăsând pe ele.
- **Proverbe** e îngăduitor la scriere: nu contează diacriticele, punctuația sau
  o literă greșită ici-colo.
- În modul cu un singur dispozitiv **cronometrele sunt oprite** — n-are sens un
  timp comun când vă pasați telefonul.

---

## Structura

```
index.html            pagina, încarcă scripturile în ordine
css/style.css         toate stilurile
js/
  core/
    util.js           diacritice, potriviri aproximative, amestecări, coduri
    mqtt.js           client MQTT minimal, pentru jocul prin internet
    net.js            transportul: BroadcastChannel, WebSocket sau MQTT
    ui.js             randare, componente, păstrarea a ce scrii în câmpuri
    engine.js         motorul: jucători, scoruri, cronometre, rutarea acțiunilor
  data/               conținutul: întrebări, teme, proverbe, dicționarul
  games/              cele șase jocuri, câte un fișier fiecare
  app.js              ecranele și legătura dintre ele
server/server.js      releul (opțional, fără dependințe)
```

### Cum adaugi un joc

Un joc e un obiect pus în `CP.jocuri`. Motorul îi cere:

```js
init(ctx)                      // starea inițială
actiune(stare, idJucator, a, ctx)
actiuneGazda(stare, a, ctx)    // opțional: butoanele de pe ecranul mare
tic(stare, ctx)                // o dată pe secundă
asteaptaDupa(stare, ctx)       // cine mai are de acționat
randHost(stare, ctx)           // HTML pentru ecranul mare
randJucator(stare, id, ctx)    // HTML pentru telefon
vedere(stare, id)              // starea fără secretele celorlalți
terminat(stare)
```

`asteaptaDupa` e cheia: din ea știe aplicația pe cine să aștepte în rețea și
cui să-i ceară dispozitivul în modul cu un singur ecran. Dacă o implementezi
corect, jocul tău merge automat în ambele moduri.

Pui fișierul în `js/games/`, îl adaugi în `index.html` și îi treci id-ul în
`ORDINE_JOCURI` din `js/app.js`.

### Cum adaugi întrebări

Fișierele din `js/data/` sunt liste simple. Adaugi rânduri și gata — nu trebuie
recompilat nimic, doar reîncarci pagina.

---

## Ce nu face (încă)

- Nu are joc cu desenat — ar fi următorul candidat, dar sincronizarea pânzei
  între dispozitive e o bucată de treabă separată.
- Releul ține camerele doar în memorie: dacă îl oprești, se pierd.
- Dacă gazda închide fereastra, jocul se pierde. Nu există reluare.
- Nu are conturi și nu salvează nimic pe disc. Singurul moment în care ceva
  pleacă în afară e modul cu broker public — și acolo scrie explicit.
