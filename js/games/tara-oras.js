/* ============================================================
   Gașca — Țară, Oraș, Animal, Lucru
   Se dă o literă, toată lumea completează categoriile. Cine termină
   primul apasă „Stop!” și restul mai au zece secunde.

   Punctaj: 10 pentru un răspuns pe care nu-l are nimeni altcineva,
   5 dacă îl mai are cineva, 15 dacă ești singurul care a completat
   categoria. Ce e greșit se taie de pe ecranul mare.
   ============================================================ */
CP.jocuri = CP.jocuri || {};

CP.jocuri.taraOras = (function () {
  'use strict';

  var u = CP.util;
  var ui = CP.ui;
  var date = CP.date.taraOras;

  var RUNDE = 4;
  var SEC_SCRIERE = 110;
  var SEC_DUPA_STOP = 10;
  var CATEGORII_PE_RUNDA = 5;

  var PCT_UNIC = 10;
  var PCT_COMUN = 5;
  var PCT_SINGUR = 15;

  function catDupaId(id) {
    return date.categorii.filter(function (c) { return c.id === id; })[0];
  }

  /** Cele patru clasice plus una la întâmplare, ca să nu fie mereu la fel. */
  function categoriiRunda() {
    var fixe = date.fixe.map(catDupaId);
    var restul = date.categorii.filter(function (c) { return date.fixe.indexOf(c.id) === -1; });
    return fixe.concat(u.alegeN(restul, CATEGORII_PE_RUNDA - fixe.length));
  }

  function incepeRunda(s, ctx) {
    s.etapa = 'scriere';
    s.litera = u.alege(date.litere);
    s.categorii = categoriiRunda();
    s.raspunsuri = {};
    s.gata = {};
    s.taiate = {};
    s.delta = {};
    s.detalii = {};
    s.opritDe = null;
    ctx.porneste(s, SEC_SCRIERE);
  }

  function cheie(catId, idJucator) { return catId + '|' + idJucator; }

  /** Răspunsul contează doar dacă începe cu litera rundei și n-a fost tăiat. */
  function valid(s, catId, idJucator) {
    if (s.taiate[cheie(catId, idJucator)]) return null;
    var r = (s.raspunsuri[idJucator] || {})[catId];
    var t = String(r || '').trim();
    if (t.length < 2) return null;
    var n = u.normCuvant(t);
    if (!n || n.charAt(0) !== u.normCuvant(s.litera)) return null;
    return { text: t, norm: n };
  }

  function calculeaza(s, ctx) {
    s.delta = {};
    s.detalii = {};

    s.categorii.forEach(function (cat) {
      var valide = {};
      ctx.jucatori.forEach(function (j) {
        var v = valid(s, cat.id, j.id);
        if (v) valide[j.id] = v;
      });

      var ids = Object.keys(valide);
      ids.forEach(function (id) {
        var pct;
        if (ids.length === 1) pct = PCT_SINGUR;
        else {
          var altulLaFel = ids.some(function (alt) {
            return alt !== id && valide[alt].norm === valide[id].norm;
          });
          pct = altulLaFel ? PCT_COMUN : PCT_UNIC;
        }
        s.delta[id] = (s.delta[id] || 0) + pct;
        (s.detalii[id] || (s.detalii[id] = {}))[cat.id] = pct;
        ctx.adaugaPuncte(id, pct);
      });
    });

    s.etapa = 'rezultate';
    ctx.opreste(s);
  }

  function urmatoareaRunda(s, ctx) {
    if (s.runda + 1 >= RUNDE) { s.etapa = 'gata'; ctx.opreste(s); return; }
    s.runda++;
    incepeRunda(s, ctx);
  }

  return {
    id: 'taraOras',
    nume: 'Țară, Oraș, Animal, Lucru',
    emoji: '✏️',
    origine: 'ro',
    descriere: 'Jocul din caiete, cu litere și categorii. Răspunsurile pe care nu le are nimeni altcineva valorează dublu.',
    minJucatori: 2,
    maxJucatori: 12,
    durata: '~12 min',

    init: function (ctx) {
      var s = {
        etapa: 'scriere', runda: 0,
        litera: '', categorii: [],
        raspunsuri: {}, gata: {}, taiate: {}, delta: {}, detalii: {},
        opritDe: null,
        pana: null, total: null, ramas: null
      };
      incepeRunda(s, ctx);
      return s;
    },

    actiune: function (s, id, a, ctx) {
      if (s.etapa !== 'scriere') return;

      if (a.tip === 'sincron' || a.tip === 'stop') {
        var v = a.valori || {};
        var pastrat = {};
        s.categorii.forEach(function (cat) {
          if (v[cat.id] != null) pastrat[cat.id] = String(v[cat.id]).trim().slice(0, 30);
        });
        s.raspunsuri[id] = pastrat;
      }

      if (a.tip !== 'stop') return;

      s.gata[id] = true;

      // primul „Stop!” taie timpul tuturor
      if (!s.opritDe) {
        s.opritDe = id;
        if (s.ramas != null && s.ramas > SEC_DUPA_STOP) ctx.porneste(s, SEC_DUPA_STOP);
      }

      if (ctx.jucatori.every(function (j) { return s.gata[j.id]; })) {
        s.etapa = 'verificare';
        ctx.opreste(s);
      }
    },

    actiuneGazda: function (s, a, ctx) {
      if (a.tip === 'taie' && s.etapa === 'verificare') {
        if (s.taiate[a.v]) delete s.taiate[a.v];
        else s.taiate[a.v] = true;
        return;
      }
      if (a.tip !== 'continua') return;
      if (s.etapa === 'scriere') { s.etapa = 'verificare'; ctx.opreste(s); }
      else if (s.etapa === 'verificare') calculeaza(s, ctx);
      else if (s.etapa === 'rezultate') urmatoareaRunda(s, ctx);
    },

    tic: function (s, ctx) {
      if (s.ramas === 0 && s.etapa === 'scriere') { s.etapa = 'verificare'; ctx.opreste(s); }
    },

    asteaptaDupa: function (s, ctx) {
      if (s.etapa !== 'scriere') return [];
      return ctx.jucatori.filter(function (j) { return !s.gata[j.id]; }).map(function (j) { return j.id; });
    },

    terminat: function (s) { return s.etapa === 'gata'; },

    vedere: function (s, id) {
      return {
        etapa: s.etapa,
        runda: s.runda, totalRunde: RUNDE,
        litera: s.litera,
        categorii: s.categorii,
        aleMele: s.raspunsuri[id] || {},
        amDatStop: !!s.gata[id],
        opritDe: s.opritDe,
        ramas: s.ramas, total: s.total,
        delta: s.etapa === 'rezultate' ? s.delta : {},
        detalii: s.etapa === 'rezultate' ? (s.detalii[id] || {}) : {}
      };
    },

    randHost: function (s, ctx) {
      var antet = ui.baraSus('Țară, Oraș, Animal, Lucru — runda ' + (s.runda + 1) + ' din ' + RUNDE,
        '<span class="eticheta-cod">' + u.esc(s.litera) + '</span>');

      if (s.etapa === 'scriere') {
        var gata = Object.keys(s.gata);
        return antet +
          ui.card('<div class="mare-central"><p class="slab">litera rundei</p>' +
            '<div class="urias" style="color:var(--auriu)">' + u.esc(s.litera) + '</div>' +
            '<div class="randbtn centrat" style="margin-top:10px">' + s.categorii.map(function (c) {
              return '<span class="pastila">' + u.esc(c.nume) + '</span>';
            }).join('') + '</div></div>' +
            (s.ramas != null ? ui.cronometru(s.ramas, s.total) : '') +
            (s.opritDe ? '<p class="centrat gros" style="color:var(--rosu);margin-top:12px">' +
              u.esc(ctx.nume(s.opritDe)) + ' a dat STOP!</p>' : '')) +
          ui.card(
            '<div class="card-titlu">au terminat ' + gata.length + ' / ' + ctx.jucatori.length + '</div>' +
            ui.listaJucatori(ctx.jucatori, { gata: gata }) +
            '<div class="randbtn" style="margin-top:16px"><button class="btn btn-secundar btn-mic" data-act="gazda-continua">Oprește runda</button></div>'
          );
      }

      if (s.etapa === 'verificare') {
        var tabele = s.categorii.map(function (cat) {
          var randuri = ctx.jucatori.map(function (j) {
            var text = (s.raspunsuri[j.id] || {})[cat.id] || '';
            var k = cheie(cat.id, j.id);
            var taiat = !!s.taiate[k];
            var literaGresita = text && u.normCuvant(text).charAt(0) !== u.normCuvant(s.litera);
            return '<tr><td>' + u.esc(j.avatar) + ' ' + u.esc(j.nume) + '</td>' +
              '<td><button class="btn btn-fantoma btn-mic" data-act="gazda-taie" data-val="' + u.esc(k) + '" ' +
              'style="' + (taiat || literaGresita ? 'text-decoration:line-through;color:var(--rosu)' : '') + '">' +
              (text ? u.esc(text) : '<span class="slab">—</span>') + '</button></td></tr>';
          }).join('');
          return '<div class="card strans"><div class="card-titlu">' + u.esc(cat.nume) + '</div>' +
            '<table class="tabel">' + randuri + '</table></div>';
        }).join('');

        return antet + ui.card(
          '<p class="slab">Citiți răspunsurile cu voce tare. Apasă pe orice răspuns nevalid ca să-l tai.</p>' +
          '<div class="randbtn"><button class="btn btn-primar" data-act="gazda-continua">Calculează punctele</button></div>'
        ) + tabele;
      }

      if (s.etapa === 'rezultate') {
        return antet + ui.card(
          '<div class="card-titlu">punctele rundei</div>' +
          ui.clasament(ctx.jucatori, s.delta) +
          '<div class="randbtn centrat" style="margin-top:16px"><button class="btn btn-primar" data-act="gazda-continua">' +
          (s.runda + 1 >= RUNDE ? 'Clasament final' : 'Runda următoare') + '</button></div>'
        );
      }
      return '';
    },

    randJucator: function (s, id, ctx) {
      // `aleMele` există doar în vederea trimisă către telefon; starea completă
      // a gazdei (modul local) trebuie întâi filtrată
      var v = s.aleMele !== undefined ? s : CP.jocuri.taraOras.vedere(s, id);

      if (v.etapa === 'scriere') {
        if (v.amDatStop) {
          return ui.card('<div class="mare-central"><div style="font-size:3rem">✋</div>' +
            '<h2>Ai dat STOP</h2><p class="slab">Așteptăm restul.</p></div>');
        }
        var campuri = v.categorii.map(function (cat) {
          return '<div class="grup">' +
            '<label class="eticheta">' + u.esc(cat.nume) + '</label>' +
            '<input class="camp" data-pastreaza="to-' + u.esc(cat.id) + '" data-sincron="sincron" ' +
            'autocomplete="off" autocapitalize="words" placeholder="' + u.esc(v.litera) + '…" ' +
            'value="' + u.esc(v.aleMele[cat.id] || '') + '">' +
            '</div>';
        }).join('');

        return ui.card(
          '<div class="mare-central" style="padding:8px"><p class="slab mic">litera</p>' +
          '<div style="font-size:3rem;font-weight:900;color:var(--auriu);line-height:1">' + u.esc(v.litera) + '</div></div>' +
          (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:14px"></div>' : '') +
          (v.opritDe ? '<p class="pastila rosu" style="margin-bottom:12px">Cineva a dat STOP — grăbește-te!</p>' : '') +
          campuri +
          '<div class="randbtn"><button class="btn btn-primar btn-bloc btn-mare" data-act="stop">STOP!</button></div>'
        );
      }

      if (v.etapa === 'verificare') {
        return ui.asteptare('Se verifică răspunsurile', 'Urmăriți ecranul mare.');
      }

      if (v.etapa === 'rezultate') {
        var castigat = v.delta && v.delta[id];
        return ui.card('<div class="mare-central">' +
          '<div style="font-size:3rem">' + (castigat ? '✏️' : '😶') + '</div>' +
          '<h2>+' + (castigat || 0) + ' puncte</h2></div>' +
          '<table class="tabel">' + v.categorii.map(function (cat) {
            return '<tr><td>' + u.esc(cat.nume) + '</td>' +
              '<td>' + u.esc(v.aleMele[cat.id] || '—') + '</td>' +
              '<td class="pct">' + (v.detalii[cat.id] || 0) + '</td></tr>';
          }).join('') + '</table>');
      }
      return '';
    },

    actiuniJucator: {
      stop: function () { return { tip: 'stop', valori: CP.ui.valoriCuPrefix('to-') }; },
      sincron: function () { return { tip: 'sincron', valori: CP.ui.valoriCuPrefix('to-') }; }
    }
  };
})();
