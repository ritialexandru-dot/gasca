/* ============================================================
   Gașca — stratul de transport
   ------------------------------------------------------------
   Două implementări, aceeași interfață:

     canal  — BroadcastChannel, funcționează între taburi/ferestre
              ale ACELUIAȘI browser. Zero server. Bun de probat.
     ws     — WebSocket către releul din server/server.js.
              Necesar pentru telefoane reale în aceeași rețea.
     public — broker MQTT public, peste internet. Nu ridicați niciun
              server, dar mesajele trec printr-un serviciu străin.

   Modul „un singur dispozitiv” nu folosește deloc acest fișier:
   acolo gazda și jucătorii sunt același client.

   Plicul care circulă:
     { catre: 'gazda' | 'toti' | <idConexiune>, de: <id|'gazda'>, p: <payload> }
   ============================================================ */

CP.net = (function () {
  'use strict';

  var PING_MS = 3000;    // cât de des bate inima gazda
  var MORT_MS = 11000;   // după cât timp fără semn considerăm conexiunea pierdută

  /* ---------- alegerea adresei releului ---------- */

  function urlReleuImplicit() {
    var loc = window.location;
    if (loc.protocol === 'file:') return 'ws://localhost:8787';
    var schema = loc.protocol === 'https:' ? 'wss:' : 'ws:';
    // dacă pagina e servită chiar de releu, folosim același port
    return schema + '//' + loc.hostname + (loc.port ? ':' + loc.port : '') + '/ws';
  }

  function urlReleu() {
    try {
      var salvat = window.localStorage.getItem('gasca:releu');
      if (salvat) return salvat;
    } catch (e) { /* localStorage blocat, mergem pe implicit */ }
    return urlReleuImplicit();
  }

  function seteazaUrlReleu(u) {
    try { window.localStorage.setItem('gasca:releu', u); } catch (e) {}
  }

  function canalDisponibil() {
    return typeof window.BroadcastChannel === 'function';
  }

  /* ============================================================
     Transport: BroadcastChannel
     ============================================================ */

  function CanalTransport(cod) {
    this.ch = new BroadcastChannel('gasca:' + cod);
  }

  CanalTransport.prototype.trimite = function (plic) {
    this.ch.postMessage(plic);
  };

  CanalTransport.prototype.asculta = function (cb) {
    this.ch.onmessage = function (ev) { cb(ev.data); };
  };

  CanalTransport.prototype.inchide = function () {
    try { this.ch.close(); } catch (e) {}
  };

  /* ============================================================
     Transport: WebSocket
     ============================================================ */

  function WsTransport(cod, rol, laDeschidere, laEroare) {
    var self = this;
    this.coada = [];
    this.gata = false;
    this.inchis = false;

    var ws;
    try {
      ws = new WebSocket(urlReleu());
    } catch (e) {
      laEroare('Adresă de releu invalidă: ' + urlReleu());
      return;
    }
    this.ws = ws;

    ws.onopen = function () {
      ws.send(JSON.stringify({ tip: rol === 'gazda' ? 'gazduieste' : 'conecteaza', cod: cod }));
    };

    ws.onmessage = function (ev) {
      var m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }

      if (m.tip === 'gata') {
        self.gata = true;
        self.idPropriu = m.id;
        for (var i = 0; i < self.coada.length; i++) ws.send(self.coada[i]);
        self.coada = [];
        laDeschidere(m);
        return;
      }
      if (m.tip === 'eroare') { laEroare(m.mesaj || 'Eroare de la releu.'); return; }
      if (m.tip === 'plic' && self._cb) self._cb(m.plic, m.de);
      if (m.tip === 'plecat' && self._cbPlecat) self._cbPlecat(m.id);
    };

    ws.onerror = function () {
      if (!self.inchis) laEroare('Nu m-am putut conecta la releu (' + urlReleu() + ').');
    };

    ws.onclose = function () {
      if (!self.inchis && self._cbInchis) self._cbInchis();
    };
  }

  WsTransport.prototype.trimite = function (plic) {
    var s = JSON.stringify({ tip: 'plic', plic: plic });
    if (this.gata && this.ws.readyState === 1) this.ws.send(s);
    else this.coada.push(s);
  };

  WsTransport.prototype.asculta = function (cb) { this._cb = cb; };
  WsTransport.prototype.laPlecare = function (cb) { this._cbPlecat = cb; };
  WsTransport.prototype.laInchidere = function (cb) { this._cbInchis = cb; };

  WsTransport.prototype.inchide = function () {
    this.inchis = true;
    try { this.ws.close(); } catch (e) {}
  };

  /* ============================================================
     Transport: broker MQTT public

     Se poartă exact ca BroadcastChannel — toată lumea ascultă același
     topic — cu deosebirea că brokerul ne trimite înapoi și propriile
     mesaje. Nu deranjează: filtrele după `catre` le aruncă oricum.
     ============================================================ */

  function PublicTransport(cod, laGata, laEroare, laInchidere) {
    var self = this;
    this.client = CP.mqtt.conecteaza({
      url: CP.mqtt.urlBroker(),
      topic: 'gasca/camera/' + cod,
      laGata: laGata,
      laMesaj: function (text) {
        if (!self._cb) return;
        var plic;
        try { plic = JSON.parse(text); } catch (e) { return; }
        self._cb(plic);
      },
      laEroare: laEroare,
      laInchidere: laInchidere
    });
  }

  PublicTransport.prototype.trimite = function (plic) {
    this.client.publica(JSON.stringify(plic));
  };

  PublicTransport.prototype.asculta = function (cb) { this._cb = cb; };

  PublicTransport.prototype.inchide = function () { this.client.inchide(); };

  /* ============================================================
     Gazda
     ============================================================ */

  /**
   * optiuni: { mod: 'canal'|'ws', cod, laConectare(id, info), laMesaj(id, msg),
   *            laDeconectare(id), laEroare(text) }
   */
  function gazduieste(optiuni) {
    var mod = optiuni.mod;
    var cod = optiuni.cod;
    var conexiuni = {};   // id -> { ultimSemn }
    var oprit = false;
    var transport;

    function primeste(plic) {
      if (oprit || !plic || plic.catre !== 'gazda') return;
      var id = plic.de;
      var msg = plic.p;
      if (!msg) return;

      if (msg.tip === 'salut') {
        conexiuni[id] = { ultimSemn: Date.now() };
        catre(id, { tip: 'bun-venit' });
        optiuni.laConectare(id, msg.info || {});
        return;
      }

      if (!conexiuni[id]) {
        // client rătăcit (ex. gazda a fost reîncărcată) — îi cerem să se reprezinte
        catre(id, { tip: 'cine-esti' });
        return;
      }
      conexiuni[id].ultimSemn = Date.now();

      if (msg.tip === 'puls') return;
      if (msg.tip === 'pa') { scoate(id); return; }
      optiuni.laMesaj(id, msg);
    }

    function scoate(id) {
      if (!conexiuni[id]) return;
      delete conexiuni[id];
      optiuni.laDeconectare(id);
    }

    function catre(id, msg) {
      transport.trimite({ catre: id, de: 'gazda', p: msg });
    }

    function catreToti(msg) {
      transport.trimite({ catre: 'toti', de: 'gazda', p: msg });
    }

    if (mod === 'public') {
      transport = new PublicTransport(cod,
        function () { /* abonat, putem primi jucători */ },
        function (t) { if (!oprit) optiuni.laEroare(t); },
        function () { if (!oprit) optiuni.laEroare('Legătura cu brokerul s-a închis.'); });
      transport.asculta(primeste);
    } else if (mod === 'ws') {
      transport = new WsTransport(cod, 'gazda',
        function () { /* releul a confirmat camera */ },
        function (t) { if (!oprit) optiuni.laEroare(t); });
      transport.asculta(primeste);
      transport.laPlecare(function (id) { scoate(id); });
      transport.laInchidere(function () { if (!oprit) optiuni.laEroare('Conexiunea cu releul s-a închis.'); });
    } else {
      transport = new CanalTransport(cod);
      transport.asculta(primeste);
    }

    // bătaia de inimă: anunțăm că trăim și curățăm conexiunile moarte
    var ceas = setInterval(function () {
      if (oprit) return;
      catreToti({ tip: 'puls' });
      var acum = Date.now();
      Object.keys(conexiuni).forEach(function (id) {
        if (acum - conexiuni[id].ultimSemn > MORT_MS) scoate(id);
      });
    }, PING_MS);

    return {
      cod: cod,
      mod: mod,
      catre: catre,
      catreToti: catreToti,
      inchide: function () {
        oprit = true;
        clearInterval(ceas);
        catreToti({ tip: 'gata-camera' });
        transport.inchide();
      }
    };
  }

  /* ============================================================
     Jucătorul
     ============================================================ */

  /**
   * optiuni: { mod, cod, info: {nume, avatar}, laConectat(), laMesaj(msg),
   *            laEroare(text), laInchidere() }
   */
  function conecteaza(optiuni) {
    var mod = optiuni.mod;
    var cod = optiuni.cod;
    var id = CP.util.uid('j');
    var conectat = false;
    var oprit = false;
    var transport;
    var ultimSemnGazda = Date.now();

    function primeste(plic) {
      if (oprit || !plic) return;
      if (plic.catre !== 'toti' && plic.catre !== id) return;
      var msg = plic.p;
      if (!msg) return;

      ultimSemnGazda = Date.now();

      if (msg.tip === 'bun-venit') {
        if (!conectat) { conectat = true; optiuni.laConectat(); }
        return;
      }
      if (msg.tip === 'cine-esti') { salut(); return; }
      if (msg.tip === 'puls') { trimiteBrut({ tip: 'puls' }); return; }
      if (msg.tip === 'gata-camera') { oprit = true; optiuni.laInchidere(); return; }
      if (conectat) optiuni.laMesaj(msg);
    }

    function trimiteBrut(msg) {
      transport.trimite({ catre: 'gazda', de: id, p: msg });
    }

    function salut() {
      trimiteBrut({ tip: 'salut', info: optiuni.info });
    }

    if (mod === 'public') {
      transport = new PublicTransport(cod,
        function () { salut(); },
        function (t) { if (!oprit) optiuni.laEroare(t); },
        function () { if (!oprit) optiuni.laInchidere(); });
      transport.asculta(primeste);
    } else if (mod === 'ws') {
      transport = new WsTransport(cod, 'jucator',
        function () { salut(); },
        function (t) { if (!oprit) optiuni.laEroare(t); });
      transport.asculta(primeste);
      transport.laInchidere(function () { if (!oprit) optiuni.laInchidere(); });
    } else {
      transport = new CanalTransport(cod);
      transport.asculta(primeste);
      salut();
    }

    // dacă gazda nu s-a prezentat, reîncercăm de câteva ori înainte să renunțăm
    // (prin internet drumul e mai lung, așa că avem mai multă răbdare)
    var incercari = 0;
    var maxIncercari = mod === 'public' ? 12 : 6;
    var ceas = setInterval(function () {
      if (oprit) return;
      if (!conectat) {
        incercari++;
        if (incercari > maxIncercari) {
          clearInterval(ceas);
          optiuni.laEroare('Nu găsesc camera „' + cod + '”. Verifică codul și dacă gazda e pornită.');
          return;
        }
        salut();
        return;
      }
      if (Date.now() - ultimSemnGazda > MORT_MS) {
        clearInterval(ceas);
        oprit = true;
        optiuni.laInchidere();
      }
    }, 1600);

    return {
      id: id,
      trimite: function (msg) { if (conectat) trimiteBrut(msg); },
      inchide: function () {
        oprit = true;
        clearInterval(ceas);
        if (conectat) trimiteBrut({ tip: 'pa' });
        transport.inchide();
      }
    };
  }

  return {
    gazduieste: gazduieste,
    conecteaza: conecteaza,
    canalDisponibil: canalDisponibil,
    urlReleu: urlReleu,
    seteazaUrlReleu: seteazaUrlReleu,
    urlReleuImplicit: urlReleuImplicit
  };
})();
