/* ============================================================
   Gașca — releu pentru jocul în rețea

   Face două lucruri:
     1. servește fișierele aplicației (index.html, css, js);
     2. ține camerele și mută plicurile între gazdă și telefoane.

   Nu are NICIO dependință: protocolul WebSocket e implementat aici,
   peste modulele standard din Node. Deci nu e nevoie de `npm install`.

       node server/server.js
       node server/server.js 9000        (alt port)

   Releul nu ține minte nimic după ce se închide și nu scrie pe disc.
   ============================================================ */

'use strict';

var http = require('http');
var crypto = require('crypto');
var fs = require('fs');
var path = require('path');
var os = require('os');

var PORT = parseInt(process.argv[2], 10) || parseInt(process.env.PORT, 10) || 8787;
var RADACINA = path.resolve(__dirname, '..');
var GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/* ============================================================
   Servirea fișierelor
   ============================================================ */

var TIPURI = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8'
};

function serveste(req, res) {
  var caleUrl = decodeURIComponent((req.url || '/').split('?')[0]);
  if (caleUrl === '/' || caleUrl === '') caleUrl = '/index.html';

  // nu lăsăm cererea să iasă din directorul proiectului
  var fisier = path.join(RADACINA, path.normalize(caleUrl).replace(/^(\.\.[\/\\])+/, ''));
  if (fisier.indexOf(RADACINA) !== 0) {
    res.writeHead(403).end('Interzis');
    return;
  }

  fs.readFile(fisier, function (err, continut) {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Nu există: ' + caleUrl);
      return;
    }
    res.writeHead(200, {
      'Content-Type': TIPURI[path.extname(fisier).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(continut);
  });
}

/* ============================================================
   WebSocket: cadre
   ============================================================ */

function scrieCadru(sock, text) {
  var date = Buffer.from(text, 'utf8');
  var lung = date.length;
  var antet;

  if (lung < 126) {
    antet = Buffer.alloc(2);
    antet[1] = lung;
  } else if (lung < 65536) {
    antet = Buffer.alloc(4);
    antet[1] = 126;
    antet.writeUInt16BE(lung, 2);
  } else {
    antet = Buffer.alloc(10);
    antet[1] = 127;
    antet.writeUInt32BE(0, 2);
    antet.writeUInt32BE(lung, 6);
  }
  antet[0] = 0x81;                     // FIN + text

  try { sock.write(Buffer.concat([antet, date])); } catch (e) { /* socket închis */ }
}

function inchideCadru(sock) {
  try { sock.write(Buffer.from([0x88, 0x00])); sock.end(); } catch (e) {}
}

/**
 * Scoate cadrele complete din tampon. Întoarce lista de mesaje text și
 * păstrează în `sock._rest` ce a rămas dintr-un cadru incomplet.
 */
function citesteCadre(sock, bucata) {
  sock._rest = sock._rest ? Buffer.concat([sock._rest, bucata]) : bucata;
  var mesaje = [];

  while (true) {
    var buf = sock._rest;
    if (buf.length < 2) break;

    var opcode = buf[0] & 0x0f;
    var final = (buf[0] & 0x80) !== 0;
    var mascat = (buf[1] & 0x80) !== 0;
    var lung = buf[1] & 0x7f;
    var pozitie = 2;

    if (lung === 126) {
      if (buf.length < 4) break;
      lung = buf.readUInt16BE(2);
      pozitie = 4;
    } else if (lung === 127) {
      if (buf.length < 10) break;
      // ignorăm cei 4 octeți superiori: mesajele noastre sunt mici
      lung = buf.readUInt32BE(6);
      pozitie = 10;
    }

    var masca = null;
    if (mascat) {
      if (buf.length < pozitie + 4) break;
      masca = buf.slice(pozitie, pozitie + 4);
      pozitie += 4;
    }

    if (buf.length < pozitie + lung) break;

    var sarcina = Buffer.from(buf.slice(pozitie, pozitie + lung));
    if (masca) for (var i = 0; i < sarcina.length; i++) sarcina[i] ^= masca[i % 4];

    sock._rest = buf.slice(pozitie + lung);

    if (opcode === 0x8) { mesaje.push({ inchide: true }); break; }
    if (opcode === 0x9) { try { sock.write(Buffer.from([0x8a, 0x00])); } catch (e) {} continue; }
    if (opcode === 0xa) continue;                       // pong

    if (opcode === 0x1 || opcode === 0x0) {
      sock._bucati = (sock._bucati || '') + sarcina.toString('utf8');
      if (final) { mesaje.push({ text: sock._bucati }); sock._bucati = ''; }
    }
  }
  return mesaje;
}

/* ============================================================
   Camerele
   ============================================================ */

var camere = Object.create(null);   // cod -> { cod, gazda, jucatori: [] }

function trimite(sock, obiect) { scrieCadru(sock, JSON.stringify(obiect)); }

function scoateDinCamera(sock) {
  var camera = sock._camera;
  if (!camera) return;

  if (sock._rol === 'gazda' && camera.gazda === sock) {
    camera.jucatori.forEach(function (j) {
      trimite(j, { tip: 'eroare', mesaj: 'Gazda a închis camera.' });
      inchideCadru(j);
      j._camera = null;
    });
    delete camere[camera.cod];
    jurnal('camera ' + camera.cod + ' s-a închis');
    return;
  }

  var i = camera.jucatori.indexOf(sock);
  if (i !== -1) camera.jucatori.splice(i, 1);
  if (camera.gazda && sock._idJoc) trimite(camera.gazda, { tip: 'plecat', id: sock._idJoc });
  sock._camera = null;
}

function gestioneaza(sock, mesaj) {
  var m;
  try { m = JSON.parse(mesaj); } catch (e) { return; }

  if (m.tip === 'gazduieste') {
    var cod = String(m.cod || '').toUpperCase();
    if (!/^[A-Z]{4,6}$/.test(cod)) { trimite(sock, { tip: 'eroare', mesaj: 'Cod invalid.' }); return; }
    if (camere[cod]) { trimite(sock, { tip: 'eroare', mesaj: 'Codul ' + cod + ' e deja folosit. Reîncarcă pagina.' }); return; }

    camere[cod] = { cod: cod, gazda: sock, jucatori: [] };
    sock._rol = 'gazda';
    sock._camera = camere[cod];
    trimite(sock, { tip: 'gata', rol: 'gazda' });
    jurnal('camera ' + cod + ' e deschisă');
    return;
  }

  if (m.tip === 'conecteaza') {
    var c = String(m.cod || '').toUpperCase();
    var camera = camere[c];
    if (!camera) { trimite(sock, { tip: 'eroare', mesaj: 'Nu există nicio cameră cu codul ' + c + '.' }); return; }
    if (camera.jucatori.length >= 12) { trimite(sock, { tip: 'eroare', mesaj: 'Camera e plină.' }); return; }

    sock._rol = 'jucator';
    sock._camera = camera;
    camera.jucatori.push(sock);
    trimite(sock, { tip: 'gata', rol: 'jucator' });
    return;
  }

  if (m.tip !== 'plic' || !m.plic || !sock._camera) return;
  var plic = m.plic;
  var cam = sock._camera;

  if (sock._rol === 'jucator') {
    if (plic.de) sock._idJoc = plic.de;               // id-ul cu care se știe gazda
    if (cam.gazda) trimite(cam.gazda, { tip: 'plic', plic: plic });
    return;
  }

  // de la gazdă către unul sau către toți
  if (plic.catre === 'toti') {
    cam.jucatori.forEach(function (j) { trimite(j, { tip: 'plic', plic: plic }); });
  } else {
    for (var i = 0; i < cam.jucatori.length; i++) {
      if (cam.jucatori[i]._idJoc === plic.catre) { trimite(cam.jucatori[i], { tip: 'plic', plic: plic }); return; }
    }
  }
}

/* ============================================================
   Pornire
   ============================================================ */

function jurnal(text) {
  console.log('[' + new Date().toLocaleTimeString('ro-RO') + '] ' + text);
}

var server = http.createServer(serveste);

server.on('upgrade', function (req, sock, head) {
  var cheie = req.headers['sec-websocket-key'];
  if (!cheie) { sock.destroy(); return; }

  var accept = crypto.createHash('sha1').update(cheie + GUID).digest('base64');
  sock.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  sock.setNoDelay(true);

  function primeste(bucata) {
    var mesaje;
    try { mesaje = citesteCadre(sock, bucata); } catch (e) { sock.destroy(); return; }
    for (var i = 0; i < mesaje.length; i++) {
      if (mesaje[i].inchide) { scoateDinCamera(sock); inchideCadru(sock); return; }
      try { gestioneaza(sock, mesaje[i].text); } catch (e) { jurnal('eroare: ' + e.message); }
    }
  }

  // Node poate livra primii octeți ai conexiunii odată cu handshake-ul
  if (head && head.length) primeste(head);
  sock.on('data', primeste);

  sock.on('close', function () { scoateDinCamera(sock); });
  sock.on('error', function () { scoateDinCamera(sock); });
});

function adreseLocale() {
  var out = [];
  var interfete = os.networkInterfaces();
  Object.keys(interfete).forEach(function (nume) {
    (interfete[nume] || []).forEach(function (a) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    });
  });
  return out;
}

server.listen(PORT, function () {
  console.log('');
  console.log('  🎉  Gașca — releul merge');
  console.log('');
  console.log('  Pe calculatorul ăsta (ecranul mare):');
  console.log('     http://localhost:' + PORT);
  adreseLocale().forEach(function (ip, i) {
    if (i === 0) {
      console.log('');
      console.log('  Pe telefoane, în aceeași rețea Wi-Fi:');
    }
    console.log('     http://' + ip + ':' + PORT);
  });
  console.log('');
  console.log('  Oprești cu Ctrl+C.');
  console.log('');
});
