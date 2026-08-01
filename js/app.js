/* ============================================================
   Gașca — aplicația

   Trei roluri posibile pe un dispozitiv:
     * gazdă locală  — un singur ecran, jucătorii își pasează dispozitivul;
     * gazdă în rețea — ecranul mare, telefoanele se conectează cu un cod;
     * jucător        — telefonul, care trimite acțiuni și desenează ce primește.
   ============================================================ */
(function () {
  'use strict';

  var u = CP.util;
  var ui = CP.ui;

  var ORDINE_JOCURI = ['trivia', 'haioase', 'minciuna', 'fazan', 'taraOras', 'proverbe'];

  var app = {
    ecran: 'start',
    motor: null,
    client: null,
    eu: null,
    numeleMeu: '',
    avatarulMeu: null,
    stareRemota: null,
    mesajEroare: null,
    modRetea: modImplicit(),
    codIntrare: ''
  };

  /**
   * Dacă pagina vine de pe un site adevărat, jucătorul e aproape sigur un
   * prieten de la distanță — deci internet. De pe disc sau de pe localhost,
   * cel mai probabil doar încercăm jocurile.
   */
  function modImplicit() {
    var h = window.location.hostname;
    if (window.location.protocol === 'file:') return 'canal';
    if (h === 'localhost' || h === '127.0.0.1' || h === '') return 'canal';
    return 'public';
  }

  /* ============================================================
     Utilitare de context
     ============================================================ */

  /** Context minimal pentru randarea de pe telefon (fără drept de scriere). */
  function ctxJucator(jucatori) {
    var lista = jucatori || [];
    function gaseste(id) {
      for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i];
      return null;
    }
    return {
      local: false,
      jucatori: lista,
      toti: lista,
      jucator: gaseste,
      nume: function (id) { var j = gaseste(id); return j ? j.nume : '?'; },
      adaugaPuncte: function () {},
      porneste: function () {},
      opreste: function () {},
      ui: ui,
      u: u
    };
  }

  function joculDupaId(id) { return id ? CP.jocuri[id] : null; }

  /* ============================================================
     Ecranul de start
     ============================================================ */

  function ecranStart() {
    var html =
      '<div class="centrat" style="padding:36px 0 10px">' +
      '<div class="titlu-marca">Gașca</div>' +
      '<p class="subtitlu">Jocuri de petrecere în română. Un ecran mare, telefoanele voastre — sau pur și simplu un singur dispozitiv pasat din mână în mână.</p>' +
      '</div>' +

      '<div class="start-actiuni">' +
      '<button class="optiune" data-act="mod-local">' +
      '<span class="emoji">🛋️</span>' +
      '<div class="nume">Un singur dispozitiv</div>' +
      '<div class="desc">Vă pasați telefonul sau laptopul pe rând. Fără cod, fără rețea, fără nimic de instalat.</div>' +
      '</button>' +

      '<button class="optiune" data-act="mod-gazda">' +
      '<span class="emoji">📺</span>' +
      '<div class="nume">Deschide o cameră</div>' +
      '<div class="desc">Ecranul ăsta devine tabla de joc. Ceilalți intră de pe telefoanele lor cu un cod din patru litere.</div>' +
      '</button>' +

      '<button class="optiune" data-act="mod-intra">' +
      '<span class="emoji">📱</span>' +
      '<div class="nume">Intră în cameră</div>' +
      '<div class="desc">Ai deja un cod de la gazdă? Intri de pe telefon și joci.</div>' +
      '</button>' +
      '</div>' +

      ui.card(
        '<div class="lista-jocuri">' + ORDINE_JOCURI.map(function (id) {
          var j = CP.jocuri[id];
          return '<div class="joc" style="cursor:default">' +
            stegulet(j) +
            '<span class="emoji">' + j.emoji + '</span>' +
            '<div class="nume">' + u.esc(j.nume) + '</div>' +
            '<div class="desc">' + u.esc(j.descriere) + '</div>' +
            '<div class="meta">' + j.minJucatori + '–' + j.maxJucatori + ' jucători · ' + u.esc(j.durata) + '</div>' +
            '</div>';
        }).join('') + '</div>',
        'cele șase jocuri'
      );

    return {
      html: html,
      cheie: 'start',
      handlers: {
        'mod-local': function () { porneseteLocal(); },
        'mod-gazda': function () { app.ecran = 'gazda-config'; deseneaza(); },
        'mod-intra': function () { app.ecran = 'intra'; deseneaza(); }
      }
    };
  }

  function stegulet(j) {
    if (j.origine === 'ro') return '<span class="stegulet ro">românesc</span>';
    if (j.origine === 'mixt') return '<span class="stegulet ro">ro + lume</span>';
    return '<span class="stegulet int">internațional</span>';
  }

  /* ============================================================
     Configurarea camerei (gazdă în rețea)
     ============================================================ */

  function ecranGazdaConfig() {
    var canal = CP.net.canalDisponibil();
    var peFisier = window.location.protocol === 'file:';

    var html = ui.baraSus('Deschide o cameră',
      '<button class="btn btn-fantoma btn-mic" data-act="inapoi">← înapoi</button>') +

      ui.card(
        '<div class="card-titlu">cum se conectează ceilalți</div>' +

        '<button class="optiune" style="width:100%;margin-bottom:14px' + (canal ? '' : ';opacity:.4') + '" ' +
        (canal ? 'data-act="alege-canal"' : 'disabled') + '>' +
        '<span class="emoji">🪟</span>' +
        '<div class="nume">Alte ferestre ale acestui browser</div>' +
        '<div class="desc">Fiecare jucător deschide pagina într-un tab nou și intră cu codul. Nu ai nevoie de nimic altceva. ' +
        'Bun ca să încerci jocurile, dar toată lumea trebuie să stea la același calculator.' +
        (canal ? '' : '<br><span class="pastila rosu">browserul tău nu suportă BroadcastChannel</span>') +
        '</div></button>' +

        '<button class="optiune" style="width:100%;margin-bottom:14px" data-act="alege-ws">' +
        '<span class="emoji">📶</span>' +
        '<div class="nume">Telefoane din aceeași rețea</div>' +
        '<div class="desc">Varianta adevărată: fiecare joacă de pe telefonul lui. Are nevoie de releul din ' +
        '<span class="gros">server/server.js</span>, pornit cu Node. Instrucțiunile sunt în README.</div>' +
        '</button>' +

        '<button class="optiune" style="width:100%" data-act="alege-public">' +
        '<span class="emoji">🌍</span>' +
        '<div class="nume">Prieteni de oriunde, prin internet</div>' +
        '<div class="desc">Nu ridici niciun server: mesajele trec printr-un broker public. ' +
        'Prietenii au nevoie doar de adresa paginii și de cod. ' +
        '<span class="pastila rosu">brokerul e public — nu scrieți acolo lucruri private</span></div>' +
        '</button>' +

        (peFisier
          ? '<p class="slab mic" style="margin-top:16px">Pagina e deschisă direct de pe disc (<span class="gros">file://</span>). ' +
            'Telefoanele nu pot ajunge aici — pentru ele pornește releul, care servește și pagina.</p>'
          : '')
      ) +

      ui.card(
        '<label class="eticheta">adresa releului (varianta din rețeaua locală)</label>' +
        '<input class="camp" data-pastreaza="releu" value="' + u.esc(CP.net.urlReleu()) + '" ' +
        'placeholder="ws://localhost:8787" autocapitalize="off" spellcheck="false">' +
        '<p class="slab mic" style="margin-top:8px">Implicit: <span class="gros">' + u.esc(CP.net.urlReleuImplicit()) + '</span></p>' +
        '<div class="hr"></div>' +
        alegereBroker(),
        'avansat'
      );

    return {
      html: html,
      cheie: 'gazda-config:' + CP.mqtt.brokerAles().id,
      handlers: {
        inapoi: function () { app.ecran = 'start'; deseneaza(); },
        'alege-canal': function () { porneseteGazda('canal'); },
        'alege-public': function () { porneseteGazda('public'); },
        broker: function (id) { CP.mqtt.alegeBroker(id); ui.reseteaza(); deseneaza(); },
        'alege-ws': function () {
          var url = ui.valoarea('releu').trim();
          if (url) CP.net.seteazaUrlReleu(url);
          porneseteGazda('ws');
        }
      }
    };
  }

  /** Butoanele de ales brokerul public — apar și la gazdă, și la jucător. */
  function alegereBroker() {
    var ales = CP.mqtt.brokerAles().id;
    return '<label class="eticheta">broker public</label>' +
      '<div class="randbtn">' + CP.mqtt.BROKERE.map(function (b) {
        return '<button class="btn btn-mic ' + (b.id === ales ? 'btn-verde' : 'btn-secundar') + '" ' +
          'data-act="broker" data-val="' + b.id + '">' + u.esc(b.nume) + '</button>';
      }).join('') + '</div>' +
      '<p class="slab mic" style="margin-top:8px">Dacă unul nu merge, încearcă altul. ' +
      'Toți trebuie să fie pe același broker.</p>';
  }

  /* ============================================================
     Pornirea motorului
     ============================================================ */

  function creeazaMotor(mod) {
    return new CP.Motor({
      mod: mod,
      laSchimbare: function () { if (app.ecran === 'gazda') deseneaza(); },
      laEroare: function (t) {
        app.mesajEroare = t;
        deseneaza();
      }
    });
  }

  function porneseteLocal() {
    app.motor = creeazaMotor('local');
    app.motor.porneste();
    app.ecran = 'gazda';
    document.body.classList.remove('gazda');
    ui.reseteaza();
    deseneaza();
  }

  function porneseteGazda(mod) {
    app.modRetea = mod;
    app.motor = creeazaMotor(mod);
    app.motor.porneste();
    app.ecran = 'gazda';
    document.body.classList.add('gazda');
    ui.reseteaza();
    deseneaza();
  }

  /* ============================================================
     Ecranul gazdei
     ============================================================ */

  function ecranGazda() {
    var m = app.motor;
    if (!m) { app.ecran = 'start'; return ecranStart(); }

    var handlers = handleriGazda();

    if (app.mesajEroare) {
      return {
        html: ui.card('<div class="mare-central"><div style="font-size:3rem">⚠️</div>' +
          '<h2>Ceva n-a mers</h2><p class="slab">' + u.esc(app.mesajEroare) + '</p>' +
          '<div class="randbtn centrat" style="margin-top:16px">' +
          '<button class="btn btn-secundar" data-act="renunta">Înapoi la început</button></div></div>'),
        cheie: 'eroare',
        handlers: handlers
      };
    }

    if (m.faza === 'lobby') return m.mod === 'local' ? lobbyLocal(m, handlers) : lobbyRetea(m, handlers);
    if (m.faza === 'alegere') return alegereJoc(m, handlers);
    if (m.faza === 'final') return finalJoc(m, handlers);
    return jocInDesfasurare(m, handlers);
  }

  /* ---------- lobby: un singur dispozitiv ---------- */

  function lobbyLocal(m, handlers) {
    var lista = m.jucatori.length
      ? '<div class="jucatori">' + m.jucatori.map(function (j) {
          return '<div class="jucator">' + ui.avatar(j) + '<span>' + u.esc(j.nume) + '</span>' +
            '<button class="btn btn-fantoma btn-mic" data-act="scoate" data-val="' + j.id + '">✕</button></div>';
        }).join('') + '</div>'
      : '<p class="slab">Încă nimeni. Adaugă primul jucător.</p>';

    return {
      html: ui.baraSus('Un singur dispozitiv',
          '<button class="btn btn-fantoma btn-mic" data-act="renunta">← înapoi</button>') +
        ui.card(
          '<div class="card-titlu">cine joacă</div>' + lista +
          '<div class="hr"></div>' +
          '<form data-act="adauga"><div class="randbtn">' +
          '<input class="camp" data-pastreaza="nume-nou" data-trimite="adauga" style="flex:1;min-width:180px" ' +
          'maxlength="14" placeholder="Numele jucătorului" autocomplete="off">' +
          '<button class="btn btn-secundar" type="submit">Adaugă</button>' +
          '</div></form>' +
          '<p class="slab mic" style="margin-top:10px">Între 2 și 12 jucători. Vă veți pasa dispozitivul pe rând — ' +
          'jocul vă spune de fiecare dată cine urmează.</p>'
        ) +
        (m.jucatori.length >= 1
          ? '<div class="randbtn centrat"><button class="btn btn-primar btn-mare" data-act="la-jocuri">Alege un joc →</button></div>'
          : ''),
      cheie: 'lobby-local',
      handlers: handlers
    };
  }

  /* ---------- lobby: cameră în rețea ---------- */

  function lobbyRetea(m, handlers) {
    var instructiuni;
    if (m.mod === 'public') {
      var peDisc = window.location.protocol === 'file:';
      var link = window.location.origin + window.location.pathname + '?cod=' + m.cod;
      instructiuni = peDisc
        ? '<p class="pastila rosu">Pagina e deschisă de pe disc, deci prietenii tăi n-au de unde s-o încarce. ' +
          'Pune fișierele online întâi — vezi README, secțiunea GitHub Pages.</p>'
        : '<p>Trimite-le prietenilor linkul ăsta. Codul e deja în el, nu mai trebuie tastat:</p>' +
          '<div class="cod-cutie" style="padding:14px;font-size:.95rem;font-weight:700;word-break:break-all">' +
          u.esc(link) + '</div>' +
          '<div class="randbtn" style="margin-top:12px">' +
          '<button class="btn btn-secundar btn-mic" data-act="copiaza" data-val="' + u.esc(link) + '">Copiază linkul</button>' +
          '</div>' +
          '<p class="slab mic" style="margin-top:10px">Mesajele trec prin brokerul public <span class="gros">' +
          u.esc(CP.mqtt.brokerAles().nume) + '</span>. Ține fereastra asta deschisă cât jucați.</p>';
    } else if (m.mod === 'canal') {
      instructiuni = '<p>Fiecare jucător deschide <span class="gros">aceeași pagină</span> într-un tab nou al acestui browser, ' +
        'apasă <span class="gros">Intră în cameră</span> și scrie codul.</p>' +
        '<div class="randbtn"><button class="btn btn-secundar btn-mic" data-act="deschide-tab">Deschide un tab pentru un jucător</button></div>';
    } else {
      var adresa = window.location.protocol === 'file:'
        ? 'adresa pe care o afișează releul în consolă'
        : window.location.origin;
      instructiuni = '<p>Pe telefon, în aceeași rețea Wi-Fi, deschideți:</p>' +
        '<div class="cod-cutie" style="padding:14px;font-size:1.1rem;font-weight:800;word-break:break-all">' + u.esc(adresa) + '</div>' +
        '<p class="slab mic" style="margin-top:10px">Apoi <span class="gros">Intră în cameră</span> și codul de mai sus.</p>';
    }

    return {
      html: ui.baraSus('Camera e deschisă',
          '<button class="btn btn-fantoma btn-mic" data-act="renunta">închide camera</button>') +
        ui.card('<div class="cod-cutie"><p class="slab">codul camerei</p><div class="cod-mare">' + u.esc(m.cod) + '</div></div>') +
        ui.card(instructiuni, 'cum intră ceilalți') +
        ui.card(
          '<div class="card-titlu">în cameră: ' + u.nrJucatori(m.jucatori.length) + '</div>' +
          (m.jucatori.length ? ui.listaJucatori(m.jucatori) : '<p class="slab">Se așteaptă primul jucător…</p>')
        ) +
        (m.activi().length >= 1
          ? '<div class="randbtn centrat"><button class="btn btn-primar btn-mare" data-act="la-jocuri">Alege un joc →</button></div>'
          : ''),
      cheie: 'lobby-retea',
      handlers: handlers
    };
  }

  /* ---------- alegerea jocului ---------- */

  function alegereJoc(m, handlers) {
    var n = m.activi().length;
    var carduri = ORDINE_JOCURI.map(function (id) {
      var j = CP.jocuri[id];
      var potrivit = n >= j.minJucatori && n <= j.maxJucatori;
      return '<button class="joc" data-act="joaca" data-val="' + id + '"' + (potrivit ? '' : ' disabled') + '>' +
        stegulet(j) +
        '<span class="emoji">' + j.emoji + '</span>' +
        '<div class="nume">' + u.esc(j.nume) + '</div>' +
        '<div class="desc">' + u.esc(j.descriere) + '</div>' +
        '<div class="meta">' + (potrivit
          ? j.minJucatori + '–' + j.maxJucatori + ' jucători · ' + u.esc(j.durata)
          : 'are nevoie de ' + j.minJucatori + '–' + j.maxJucatori + ' jucători') + '</div>' +
        '</button>';
    }).join('');

    return {
      html: ui.baraSus('Ce jucăm?',
          (m.mod !== 'local' ? '<span class="eticheta-cod">' + u.esc(m.cod) + '</span>' : '') +
          ' <button class="btn btn-fantoma btn-mic" data-act="la-lobby">jucători</button>') +
        ui.card(ui.listaJucatori(m.activi(), { scor: true }), u.nrJucatori(n) + ' la masă') +
        '<div class="lista-jocuri">' + carduri + '</div>',
      cheie: 'alegere',
      handlers: handlers
    };
  }

  /* ---------- jocul propriu-zis ---------- */

  function jocInDesfasurare(m, handlers) {
    var joc = m.joc;
    var ecran = m.ecranLocal();

    // modul local: poarta de predare a dispozitivului
    if (ecran.tip === 'poarta') {
      var j = ecran.jucator;
      return {
        html: ui.card(
          '<div class="mare-central">' +
          '<div class="avatar mare" style="margin:0 auto 14px">' + u.esc(j.avatar) + '</div>' +
          '<p class="slab">dă dispozitivul lui</p>' +
          '<h1 style="margin:.1em 0 .4em">' + u.esc(j.nume) + '</h1>' +
          '<p class="slab">Ceilalți, fără trișat — nu vă uitați pe ecran.</p>' +
          '<div class="randbtn centrat" style="margin-top:22px">' +
          '<button class="btn btn-primar btn-mare" data-act="local-gata">Sunt ' + u.esc(j.nume) + '</button>' +
          '</div></div>'
        ),
        cheie: 'poarta:' + j.id + ':' + cheieStare(m),
        handlers: handlers
      };
    }

    // modul local: ecranul privat al jucătorului la rând
    if (ecran.tip === 'jucator') {
      var jj = m.gaseste(ecran.id);
      return {
        html: ui.baraSus(jj.avatar + ' ' + jj.nume,
            '<span class="pastila auriu">' + jj.scor + ' p</span>') +
          joc.randJucator(m.stare, ecran.id, m.ctx()),
        cheie: 'local-jucator:' + ecran.id + ':' + cheieStare(m),
        handlers: handlers
      };
    }

    // tabla de joc
    return {
      html: joc.randHost(m.stare, m.ctx()) +
        '<div class="randbtn" style="margin-top:10px">' +
        '<button class="btn btn-fantoma btn-mic" data-act="la-lobby">← abandonează jocul</button></div>',
      cheie: 'gazda-joc:' + cheieStare(m),
      handlers: handlers
    };
  }

  /** Semnătura ecranului logic — se schimbă la fiecare rundă / etapă nouă. */
  function cheieStare(m) {
    var s = m.stare;
    if (!s) return '-';
    return [m.joc.id, s.etapa, s.runda != null ? s.runda : '', s.lant ? s.lant.length : '',
      s.propunere ? s.propunere.cuvant : ''].join('|');
  }

  /* ---------- final ---------- */

  function finalJoc(m, handlers) {
    var sortati = m.jucatori.slice().sort(function (a, b) { return b.scor - a.scor; });
    var castigator = sortati[0];

    return {
      html: ui.card('<div class="mare-central">' +
          '<div style="font-size:4.4rem">🏆</div>' +
          (castigator
            ? '<div class="avatar mare" style="margin:12px auto">' + u.esc(castigator.avatar) + '</div>' +
              '<h1>' + u.esc(castigator.nume) + '</h1>' +
              '<p class="slab">' + u.puncte(castigator.scor) + '</p>'
            : '<h1>Gata</h1>') +
          '</div>') +
        ui.card(ui.clasament(m.jucatori), 'clasament final') +
        '<div class="randbtn centrat">' +
        '<button class="btn btn-primar btn-mare" data-act="la-jocuri">Încă un joc</button>' +
        '<button class="btn btn-secundar" data-act="joc-nou">Resetează scorurile</button>' +
        '</div>',
      cheie: 'final',
      handlers: handlers
    };
  }

  /* ---------- acțiunile gazdei ---------- */

  function handleriGazda() {
    var m = app.motor;

    var h = {
      renunta: function () {
        if (m) m.opreste();
        app.motor = null;
        app.mesajEroare = null;
        app.ecran = 'start';
        document.body.classList.remove('gazda');
        ui.reseteaza();
        deseneaza();
      },
      adauga: function () {
        var nume = ui.valoarea('nume-nou').trim();
        if (!nume) return;
        if (!m.adaugaJucator(nume)) { ui.toast('Maximum 12 jucători.'); return; }
        ui.goleste('nume-nou');
        deseneaza();
      },
      scoate: function (id) { m.scoateJucator(id); },
      'la-jocuri': function () {
        if (m.activi().length < 1) { ui.toast('Adaugă cel puțin un jucător.'); return; }
        m.inapoiLaLobby();
      },
      'la-lobby': function () { m.faza = 'lobby'; m.joc = null; m.stare = null; m.schimbat(); },
      'joc-nou': function () { m.jocNou(); },
      'local-gata': function () { m.confirmaLocal(); },
      'deschide-tab': function () { window.open(window.location.href, '_blank'); },
      copiaza: function (link) {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(link).then(
            function () { ui.toast('Link copiat'); },
            function () { ui.toast('N-am putut copia — selectează-l de mai sus.'); }
          );
        } else {
          ui.toast('Selectează linkul de mai sus și copiază-l.');
        }
      },
      joaca: function (id) { m.alegeJoc(id); },
      nimic: function () {},
      'gazda-continua': function () { m.actiuneGazda({ tip: 'continua' }); },
      'gazda-sari': function () { m.actiuneGazda({ tip: 'sari' }); },
      'gazda-taie': function (v) { m.actiuneGazda({ tip: 'taie', v: v }); }
    };

    // în modul local, acțiunile jucătorului se aplică direct pe motor
    if (m && m.mod === 'local' && m.joc) {
      var joc = m.joc;
      Object.keys(joc.actiuniJucator || {}).forEach(function (nume) {
        h[nume] = function (val, el) {
          var tinta = m.local.tinta;
          if (!tinta) return;
          var a = joc.actiuniJucator[nume](val, el);
          if (!a) return;
          m.actiune(tinta, a);
          (joc.campuri || []).forEach(function (c) { ui.goleste(c); });
        };
      });
    }

    return h;
  }

  /* ============================================================
     Ecranul de intrare (jucător)
     ============================================================ */

  function ecranIntra() {
    var avatare = u.AVATARE.slice(0, 18).map(function (a) {
      return '<button class="btn" data-act="avatar" data-val="' + a + '" ' +
        'style="padding:8px 12px;font-size:1.5rem' +
        (app.avatarulMeu === a ? ';border-color:var(--magenta);background:rgba(255,61,129,.2)' : '') + '">' + a + '</button>';
    }).join('');

    var poateWs = window.location.protocol !== 'file:';
    var modAles = app.modRetea;

    return {
      html: ui.baraSus('Intră în cameră',
          '<button class="btn btn-fantoma btn-mic" data-act="inapoi">← înapoi</button>') +

        (app.mesajEroare ? '<div class="card"><p class="pastila rosu">' + u.esc(app.mesajEroare) + '</p></div>' : '') +

        ui.card(
          '<div class="grup">' +
          '<label class="eticheta">codul camerei</label>' +
          '<input class="camp camp-cod" data-pastreaza="cod" maxlength="6" autocapitalize="characters" ' +
          'autocomplete="off" spellcheck="false" placeholder="ABCD" value="' + u.esc(app.codIntrare) + '">' +
          '</div>' +

          '<div class="grup">' +
          '<label class="eticheta">numele tău</label>' +
          '<input class="camp" data-pastreaza="nume" data-trimite="intra" maxlength="14" ' +
          'autocomplete="off" placeholder="Cum îți spun prietenii" value="' + u.esc(app.numeleMeu) + '">' +
          '</div>' +

          '<div class="grup">' +
          '<label class="eticheta">avatarul tău</label>' +
          '<div class="randbtn">' + avatare + '</div>' +
          '</div>' +

          '<div class="randbtn"><button class="btn btn-primar btn-bloc btn-mare" data-act="intra">Intru în joc</button></div>'
        ) +

        ui.card(
          '<label class="eticheta">cum mă conectez</label>' +
          '<div class="randbtn" style="margin-bottom:12px">' +
          '<button class="btn btn-mic ' + (modAles === 'public' ? 'btn-verde' : 'btn-secundar') + '" data-act="conex" data-val="public">internet</button>' +
          '<button class="btn btn-mic ' + (modAles === 'ws' ? 'btn-verde' : 'btn-secundar') + '" data-act="conex" data-val="ws">rețea locală</button>' +
          '<button class="btn btn-mic ' + (modAles === 'canal' ? 'btn-verde' : 'btn-secundar') + '" data-act="conex" data-val="canal">același browser</button>' +
          '</div>' +
          (modAles === 'ws'
            ? '<input class="camp" data-pastreaza="releu-j" value="' + u.esc(CP.net.urlReleu()) + '" ' +
              'autocapitalize="off" spellcheck="false" placeholder="ws://…">'
            : modAles === 'public'
              ? alegereBroker()
              : '<p class="slab mic">Gazda trebuie să aibă camera deschisă într-un alt tab al acestui browser.</p>') +
          (poateWs ? '' : '<p class="slab mic" style="margin-top:8px">Pagina e deschisă de pe disc, deci varianta cu releu ' +
            'merge doar dacă scrii mai sus adresa completă.</p>'),
          'avansat'
        ),

      cheie: 'intra:' + modAles + ':' + CP.mqtt.brokerAles().id,
      handlers: {
        inapoi: function () { app.ecran = 'start'; app.mesajEroare = null; deseneaza(); },
        avatar: function (a) {
          app.avatarulMeu = a;
          app.codIntrare = ui.valoarea('cod');
          app.numeleMeu = ui.valoarea('nume');
          deseneaza();
        },
        conex: function (mod) {
          app.modRetea = mod;
          app.codIntrare = ui.valoarea('cod');
          app.numeleMeu = ui.valoarea('nume');
          ui.reseteaza();
          deseneaza();
        },
        broker: function (id) {
          CP.mqtt.alegeBroker(id);
          app.codIntrare = ui.valoarea('cod');
          app.numeleMeu = ui.valoarea('nume');
          ui.reseteaza();
          deseneaza();
        },
        intra: function () { incearcaIntrarea(); }
      }
    };
  }

  function incearcaIntrarea() {
    var cod = ui.valoarea('cod').trim().toUpperCase();
    var nume = ui.valoarea('nume').trim();

    if (!/^[A-Z]{4,6}$/.test(cod)) { ui.toast('Codul are între patru și șase litere.'); return; }
    if (!nume) { ui.toast('Scrie-ți un nume.'); return; }

    app.codIntrare = cod;
    app.numeleMeu = nume;
    app.mesajEroare = null;

    if (app.modRetea === 'ws') {
      var url = ui.valoarea('releu-j');
      if (url && url.trim()) CP.net.seteazaUrlReleu(url.trim());
    }

    app.client = CP.net.conecteaza({
      mod: app.modRetea,
      cod: cod,
      info: { nume: nume, avatar: app.avatarulMeu },
      laConectat: function () { ui.toast('Conectat la camera ' + cod); },
      laMesaj: function (msg) { mesajDeLaGazda(msg); },
      laEroare: function (t) {
        app.mesajEroare = t;
        inchideClientul();
        app.ecran = 'intra';
        ui.reseteaza();
        deseneaza();
      },
      laInchidere: function () {
        app.mesajEroare = 'Legătura cu gazda s-a pierdut.';
        inchideClientul();
        app.ecran = 'intra';
        ui.reseteaza();
        deseneaza();
      }
    });

    app.ecran = 'jucator';
    app.stareRemota = null;
    ui.reseteaza();
    deseneaza();
  }

  function inchideClientul() {
    if (app.client) { app.client.inchide(); app.client = null; }
    app.eu = null;
    app.stareRemota = null;
  }

  function mesajDeLaGazda(msg) {
    if (msg.tip === 'esti') { app.eu = msg.id; deseneaza(); return; }
    if (msg.tip === 'respins') {
      app.mesajEroare = msg.motiv;
      inchideClientul();
      app.ecran = 'intra';
      ui.reseteaza();
      deseneaza();
      return;
    }
    if (msg.tip === 'stare') { app.stareRemota = msg; deseneaza(); }
  }

  /* ============================================================
     Ecranul jucătorului
     ============================================================ */

  function ecranJucator() {
    var st = app.stareRemota;

    var handlers = {
      pleaca: function () {
        inchideClientul();
        app.ecran = 'start';
        ui.reseteaza();
        deseneaza();
      }
    };

    if (!st || !app.eu) {
      return {
        html: ui.baraSus('Camera ' + app.codIntrare,
            '<button class="btn btn-fantoma btn-mic" data-act="pleaca">ies</button>') +
          ui.asteptare('Mă conectez…', 'Camera ' + app.codIntrare),
        cheie: 'jucator-conectare',
        handlers: handlers
      };
    }

    var eu = null;
    st.jucatori.forEach(function (j) { if (j.id === app.eu) eu = j; });
    if (!eu) {
      return {
        html: ui.card('<div class="mare-central"><div style="font-size:3rem">👋</div>' +
          '<h2>Ai fost scos din cameră</h2>' +
          '<div class="randbtn centrat" style="margin-top:16px">' +
          '<button class="btn btn-secundar" data-act="pleaca">Înapoi</button></div></div>'),
        cheie: 'jucator-scos',
        handlers: handlers
      };
    }

    var antet = ui.baraSus(eu.avatar + ' ' + eu.nume,
      '<span class="pastila auriu">' + eu.scor + ' p</span>' +
      ' <span class="eticheta-cod">' + u.esc(st.cod) + '</span>' +
      ' <button class="btn btn-fantoma btn-mic" data-act="pleaca">ies</button>');

    if (st.faza === 'lobby') {
      return {
        html: antet + ui.card('<div class="mare-central">' +
          '<div class="avatar mare" style="margin:0 auto 12px">' + u.esc(eu.avatar) + '</div>' +
          '<h2>Ești în cameră</h2>' +
          '<p class="slab">Așteptăm gazda să pornească un joc.</p></div>') +
          ui.card(ui.listaJucatori(st.jucatori), 'la masă'),
        cheie: 'jucator-lobby',
        handlers: handlers
      };
    }

    if (st.faza === 'alegere') {
      return {
        html: antet + ui.asteptare('Gazda alege jocul', 'Uită-te la ecranul mare.') +
          ui.card(ui.clasament(st.jucatori), 'scoruri'),
        cheie: 'jucator-alegere',
        handlers: handlers
      };
    }

    if (st.faza === 'final') {
      var sortati = st.jucatori.slice().sort(function (a, b) { return b.scor - a.scor; });
      var locul = sortati.map(function (j) { return j.id; }).indexOf(app.eu) + 1;
      return {
        html: antet + ui.card('<div class="mare-central">' +
          '<div style="font-size:3.4rem">' + (locul === 1 ? '🏆' : locul <= 3 ? '🎉' : '🙂') + '</div>' +
          '<h2>Locul ' + locul + '</h2><p class="slab">' + u.puncte(eu.scor) + '</p></div>') +
          ui.card(ui.clasament(st.jucatori), 'clasament final'),
        cheie: 'jucator-final',
        handlers: handlers
      };
    }

    // în joc
    var joc = joculDupaId(st.jocId);
    if (!joc || !st.s) {
      return { html: antet + ui.asteptare('O clipă…'), cheie: 'jucator-pauza', handlers: handlers };
    }

    Object.keys(joc.actiuniJucator || {}).forEach(function (nume) {
      handlers[nume] = function (val, el) {
        var a = joc.actiuniJucator[nume](val, el);
        if (!a || !app.client) return;
        app.client.trimite({ tip: 'actiune', a: a });
        (joc.campuri || []).forEach(function (c) { ui.goleste(c); });
      };
    });

    var s = st.s;
    return {
      html: antet + joc.randJucator(s, app.eu, ctxJucator(st.jucatori)),
      cheie: ['jucator', joc.id, s.etapa, s.runda != null ? s.runda : '',
        s.lant ? s.lant.length : '', s.propunere ? s.propunere.cuvant : ''].join('|'),
      handlers: handlers
    };
  }

  /* ============================================================
     Bucla de randare
     ============================================================ */

  function deseneaza() {
    var e;
    switch (app.ecran) {
      case 'gazda-config': e = ecranGazdaConfig(); break;
      case 'gazda':        e = ecranGazda(); break;
      case 'intra':        e = ecranIntra(); break;
      case 'jucator':      e = ecranJucator(); break;
      default:             e = ecranStart();
    }
    ui.randeaza(e.html, e.handlers, e.cheie);
  }

  /* ============================================================
     Pornire
     ============================================================ */

  ui.porneste();

  // cod primit prin adresă: index.html?cod=ABCD — util pentru linkuri și QR
  (function () {
    var m = /[?&]cod=([A-Za-z]{4,6})/.exec(window.location.search);
    if (!m) return;
    app.codIntrare = m[1].toUpperCase();
    app.ecran = 'intra';
  })();

  deseneaza();

  window.addEventListener('beforeunload', function () {
    if (app.motor) app.motor.opreste();
    if (app.client) app.client.inchide();
  });
})();
