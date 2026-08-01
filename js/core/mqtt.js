/* ============================================================
   Gașca — client MQTT minimal, peste WebSocket

   Există ca să puteți juca prin internet fără să ridicați voi un server:
   mesajele trec printr-un broker MQTT public, care nu face decât să le
   împrăștie mai departe. Toată camera vorbește pe un singur topic, iar
   plicurile își găsesc destinatarul exact ca la BroadcastChannel.

   E implementat MQTT 3.1.1 cât să ne trebuie nouă: CONNECT, SUBSCRIBE,
   PUBLISH cu QoS 0 și PINGREQ. Fără biblioteci.

   ATENȚIE la intimitate: un broker public e public. Cine ghicește codul
   camerei poate citi ce se trimite. Pentru o seară de jocuri e în regulă,
   dar nu scrieți acolo lucruri pe care nu le-ați spune cu voce tare.
   ============================================================ */

CP.mqtt = (function () {
  'use strict';

  var KEEPALIVE = 60;          // secunde, anunțate brokerului
  var PING_MS = 25000;         // trimitem PINGREQ mai des decât ne cere

  var codificator = new TextEncoder();
  var decodificator = new TextDecoder();

  /* ---------- construirea pachetelor ---------- */

  /** Șir MQTT: doi octeți de lungime, apoi textul în UTF-8. */
  function sir(text) {
    var b = codificator.encode(text);
    var out = new Uint8Array(b.length + 2);
    out[0] = (b.length >> 8) & 0xff;
    out[1] = b.length & 0xff;
    out.set(b, 2);
    return out;
  }

  /** „Remaining Length”: șapte biți pe octet, bitul opt înseamnă „mai urmează”. */
  function lungimeRamasa(n) {
    var out = [];
    do {
      var d = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) d |= 0x80;
      out.push(d);
    } while (n > 0);
    return out;
  }

  function uneste(bucati) {
    var n = 0, i;
    for (i = 0; i < bucati.length; i++) n += bucati[i].length;
    var out = new Uint8Array(n), p = 0;
    for (i = 0; i < bucati.length; i++) { out.set(bucati[i], p); p += bucati[i].length; }
    return out;
  }

  function pachet(antet, corp) {
    var lr = lungimeRamasa(corp.length);
    var out = new Uint8Array(1 + lr.length + corp.length);
    out[0] = antet;
    out.set(lr, 1);
    out.set(corp, 1 + lr.length);
    return out;
  }

  /* ---------- clientul ---------- */

  /**
   * optiuni: { url, topic, laGata(), laMesaj(text), laEroare(text), laInchidere() }
   */
  function conecteaza(optiuni) {
    var ws;
    var tampon = new Uint8Array(0);
    var gata = false;         // conectat ȘI abonat
    var inchis = false;
    var coada = [];
    var ceasPing = null;

    var idClient = 'gasca-' + Math.random().toString(36).slice(2, 10);

    try {
      ws = new WebSocket(optiuni.url, 'mqtt');
    } catch (e) {
      optiuni.laEroare('Adresă de broker invalidă: ' + optiuni.url);
      return { publica: function () {}, inchide: function () {} };
    }
    ws.binaryType = 'arraybuffer';

    function trimiteBrut(octeti) {
      if (ws.readyState === 1) {
        try { ws.send(octeti); } catch (e) { /* s-a închis între timp */ }
      }
    }

    ws.onopen = function () {
      // CONNECT: protocol „MQTT”, nivel 4, sesiune curată
      trimiteBrut(pachet(0x10, uneste([
        sir('MQTT'),
        new Uint8Array([0x04, 0x02, (KEEPALIVE >> 8) & 0xff, KEEPALIVE & 0xff]),
        sir(idClient)
      ])));
    };

    ws.onerror = function () {
      if (!inchis) optiuni.laEroare('Nu m-am putut conecta la brokerul ' + optiuni.url + '.');
    };

    ws.onclose = function () {
      clearInterval(ceasPing);
      if (!inchis) optiuni.laInchidere();
    };

    ws.onmessage = function (ev) {
      adauga(new Uint8Array(ev.data));
      parseaza();
    };

    function adauga(bucata) {
      var out = new Uint8Array(tampon.length + bucata.length);
      out.set(tampon, 0);
      out.set(bucata, tampon.length);
      tampon = out;
    }

    function parseaza() {
      while (true) {
        if (tampon.length < 2) return;

        // lungimea rămasă începe la octetul 1 și poate ocupa până la patru octeți
        var multiplicator = 1, valoare = 0, i = 1, octet;
        do {
          if (i >= tampon.length) return;            // pachet incomplet, așteptăm
          if (i > 4) { optiuni.laEroare('Pachet MQTT stricat.'); tampon = new Uint8Array(0); return; }
          octet = tampon[i];
          valoare += (octet & 0x7f) * multiplicator;
          multiplicator *= 128;
          i++;
        } while (octet & 0x80);

        var total = i + valoare;
        if (tampon.length < total) return;

        var tip = tampon[0] >> 4;
        var corp = tampon.slice(i, total);
        tampon = tampon.slice(total);

        gestioneaza(tip, corp);
      }
    }

    function gestioneaza(tip, corp) {
      if (tip === 2) {                                // CONNACK
        var cod = corp.length > 1 ? corp[1] : 1;
        if (cod !== 0) {
          optiuni.laEroare('Brokerul a refuzat conexiunea (cod ' + cod + ').');
          return;
        }
        // SUBSCRIBE pe topicul camerei
        trimiteBrut(pachet(0x82, uneste([
          new Uint8Array([0x00, 0x01]),               // identificator de pachet
          sir(optiuni.topic),
          new Uint8Array([0x00])                      // QoS 0
        ])));
        return;
      }

      if (tip === 9) {                                // SUBACK — de-acum putem vorbi
        if (gata) return;
        gata = true;
        for (var k = 0; k < coada.length; k++) publicaAcum(coada[k]);
        coada = [];
        ceasPing = setInterval(function () { trimiteBrut(pachet(0xc0, new Uint8Array(0))); }, PING_MS);
        optiuni.laGata();
        return;
      }

      if (tip === 3) {                                // PUBLISH
        if (corp.length < 2) return;
        var lungTopic = (corp[0] << 8) | corp[1];
        var sarcina = corp.slice(2 + lungTopic);      // QoS 0 nu are identificator
        var text;
        try { text = decodificator.decode(sarcina); } catch (e) { return; }
        optiuni.laMesaj(text);
      }
      // 13 = PINGRESP, nu ne interesează
    }

    function publicaAcum(text) {
      trimiteBrut(pachet(0x30, uneste([sir(optiuni.topic), codificator.encode(text)])));
    }

    return {
      publica: function (text) {
        if (inchis) return;
        if (gata) publicaAcum(text);
        else if (coada.length < 60) coada.push(text);
      },
      inchide: function () {
        inchis = true;
        clearInterval(ceasPing);
        try { trimiteBrut(pachet(0xe0, new Uint8Array(0))); ws.close(); } catch (e) {}
      }
    };
  }

  /* ---------- brokerele publice ---------- */

  /* Pe pagină servită prin https trebuie wss, altfel browserul blochează
     conexiunea. De aceea fiecare broker are ambele adrese. */
  var BROKERE = [
    { id: 'emqx',      nume: 'EMQX',      ws: 'ws://broker.emqx.io:8083/mqtt',       wss: 'wss://broker.emqx.io:8084/mqtt' },
    { id: 'hivemq',    nume: 'HiveMQ',    ws: 'ws://broker.hivemq.com:8000/mqtt',    wss: 'wss://broker.hivemq.com:8884/mqtt' },
    { id: 'mosquitto', nume: 'Mosquitto', ws: 'ws://test.mosquitto.org:8080',        wss: 'wss://test.mosquitto.org:8081' }
  ];

  function brokerDupaId(id) {
    for (var i = 0; i < BROKERE.length; i++) if (BROKERE[i].id === id) return BROKERE[i];
    return BROKERE[0];
  }

  function brokerAles() {
    try {
      var salvat = window.localStorage.getItem('gasca:broker');
      if (salvat) return brokerDupaId(salvat);
    } catch (e) {}
    return BROKERE[0];
  }

  function alegeBroker(id) {
    try { window.localStorage.setItem('gasca:broker', id); } catch (e) {}
  }

  /** Adresa potrivită pentru cum e servită pagina acum. */
  function urlBroker() {
    var b = brokerAles();
    return window.location.protocol === 'https:' ? b.wss : b.ws;
  }

  return {
    conecteaza: conecteaza,
    BROKERE: BROKERE,
    brokerAles: brokerAles,
    alegeBroker: alegeBroker,
    urlBroker: urlBroker
  };
})();
