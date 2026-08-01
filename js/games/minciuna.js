/* ============================================================
   Gașca — Minciuna
   O întrebare cu răspuns obscur. Fiecare inventează un răspuns fals,
   apoi toți caută adevărul printre minciuni. Iei puncte dacă găsești
   adevărul și dacă păcălești pe alții.
   ============================================================ */
CP.jocuri = CP.jocuri || {};

CP.jocuri.minciuna = (function () {
  'use strict';

  var u = CP.util;
  var ui = CP.ui;

  var RUNDE = 4;
  var SEC_INVENTARE = 70;
  var SEC_GHICIRE = 40;
  var SEC_REZULTATE = 14;

  var PCT_ADEVAR = 200;   // ai găsit adevărul
  var PCT_PACALIT = 100;  // pentru fiecare om păcălit de minciuna ta
  var PCT_NIMERIT = 150;  // ai scris din greșeală chiar adevărul

  var ADEVAR = '_adevar';
  var MAX_CARACTERE = 70;

  function intrebarea(s) { return s.intrebari[s.runda]; }

  function incepeInventarea(s, ctx) {
    s.etapa = 'inventare';
    s.minciuni = {};
    s.nimerit = {};
    s.lot = [];
    s.alegeri = {};
    s.delta = {};
    ctx.porneste(s, SEC_INVENTARE);
  }

  function incepeGhicirea(s, ctx) {
    if (s.etapa !== 'inventare') return;
    var q = intrebarea(s);

    var lot = Object.keys(s.minciuni).map(function (id, i) {
      return { aid: 'm' + i, autor: id, text: s.minciuni[id] };
    });
    lot.push({ aid: ADEVAR, autor: null, text: q.a });

    s.lot = u.amesteca(lot);
    s.etapa = 'ghicire';
    ctx.porneste(s, SEC_GHICIRE);
  }

  function arataRezultate(s, ctx) {
    s.delta = {};
    s.pacaliti = {};   // aid -> [id-uri care au picat în plasă]

    Object.keys(s.alegeri).forEach(function (idJucator) {
      var aid = s.alegeri[idJucator];
      if (aid === ADEVAR) {
        s.delta[idJucator] = (s.delta[idJucator] || 0) + PCT_ADEVAR;
        ctx.adaugaPuncte(idJucator, PCT_ADEVAR);
      } else {
        (s.pacaliti[aid] || (s.pacaliti[aid] = [])).push(idJucator);
      }
    });

    s.lot.forEach(function (r) {
      if (!r.autor) return;
      var n = (s.pacaliti[r.aid] || []).length;
      if (!n) return;
      s.delta[r.autor] = (s.delta[r.autor] || 0) + n * PCT_PACALIT;
      ctx.adaugaPuncte(r.autor, n * PCT_PACALIT);
    });

    Object.keys(s.nimerit).forEach(function (id) {
      s.delta[id] = (s.delta[id] || 0) + PCT_NIMERIT;
      ctx.adaugaPuncte(id, PCT_NIMERIT);
    });

    s.etapa = 'rezultate';
    ctx.porneste(s, SEC_REZULTATE);
  }

  function urmatoareaRunda(s, ctx) {
    if (s.runda + 1 >= s.intrebari.length) {
      s.etapa = 'gata';
      ctx.opreste(s);
      return;
    }
    s.runda++;
    incepeInventarea(s, ctx);
  }

  return {
    id: 'minciuna',
    nume: 'Minciuna',
    emoji: '🤥',
    origine: 'int',
    descriere: 'Inventează un răspuns fals care sună credibil, apoi găsește adevărul printre minciunile celorlalți.',
    minJucatori: 2,
    maxJucatori: 12,
    durata: '~10 min',

    init: function (ctx) {
      var s = {
        etapa: 'inventare',
        runda: 0,
        intrebari: u.alegeN(CP.date.minciuna, RUNDE),
        minciuni: {}, nimerit: {}, lot: [], alegeri: {}, delta: {}, pacaliti: {},
        pana: null, total: null, ramas: null
      };
      ctx.porneste(s, SEC_INVENTARE);
      return s;
    },

    actiune: function (s, id, a, ctx) {
      if (a.tip === 'minte' && s.etapa === 'inventare') {
        var t = String(a.text || '').trim().slice(0, MAX_CARACTERE);
        if (!t) return;
        var q = intrebarea(s);

        // dacă a nimerit chiar adevărul, îl premiem și îl punem să scrie altceva
        if (u.cvasiEgale(t, q.a)) {
          s.nimerit[id] = true;
          return;
        }
        // două minciuni identice ar fi confuze la vot
        var duplicat = Object.keys(s.minciuni).some(function (alt) {
          return alt !== id && u.cvasiEgale(s.minciuni[alt], t);
        });
        if (duplicat) { s.duplicat = s.duplicat || {}; s.duplicat[id] = true; return; }
        if (s.duplicat) delete s.duplicat[id];

        s.minciuni[id] = t;
        if (ctx.jucatori.every(function (j) { return s.minciuni[j.id]; })) incepeGhicirea(s, ctx);
        return;
      }

      if (a.tip === 'ghiceste' && s.etapa === 'ghicire') {
        if (s.alegeri[id]) return;
        var ales = s.lot.filter(function (r) { return r.aid === a.aid; })[0];
        if (!ales || ales.autor === id) return;     // nu-ți alegi propria minciună
        s.alegeri[id] = ales.aid;
        if (ctx.jucatori.every(function (j) { return s.alegeri[j.id]; })) arataRezultate(s, ctx);
      }
    },

    actiuneGazda: function (s, a, ctx) {
      if (a.tip !== 'continua') return;
      if (s.etapa === 'inventare') incepeGhicirea(s, ctx);
      else if (s.etapa === 'ghicire') arataRezultate(s, ctx);
      else if (s.etapa === 'rezultate') urmatoareaRunda(s, ctx);
    },

    tic: function (s, ctx) {
      if (s.ramas !== 0) return;
      if (s.etapa === 'inventare') incepeGhicirea(s, ctx);
      else if (s.etapa === 'ghicire') arataRezultate(s, ctx);
      else if (s.etapa === 'rezultate') urmatoareaRunda(s, ctx);
    },

    asteaptaDupa: function (s, ctx) {
      if (s.etapa === 'inventare') {
        return ctx.jucatori.filter(function (j) { return !s.minciuni[j.id]; }).map(function (j) { return j.id; });
      }
      if (s.etapa === 'ghicire') {
        return ctx.jucatori.filter(function (j) { return !s.alegeri[j.id]; }).map(function (j) { return j.id; });
      }
      return [];
    },

    terminat: function (s) { return s.etapa === 'gata'; },

    vedere: function (s, id) {
      var q = intrebarea(s);
      return {
        etapa: s.etapa,
        runda: s.runda,
        totalRunde: s.intrebari.length,
        intrebare: q.i,
        adevarul: s.etapa === 'rezultate' ? q.a : null,
        ramas: s.ramas, total: s.total,
        maxCaractere: MAX_CARACTERE,
        minciunaMea: s.minciuni[id] || null,
        amNimerit: !!s.nimerit[id],
        eDuplicat: !!(s.duplicat && s.duplicat[id]),
        lot: s.etapa === 'inventare' ? [] : s.lot.map(function (r) {
          return {
            aid: r.aid,
            text: r.text,
            alMeu: r.autor === id,
            eAdevarul: s.etapa === 'rezultate' ? (r.aid === ADEVAR) : null,
            autor: s.etapa === 'rezultate' ? r.autor : null,
            pacaliti: s.etapa === 'rezultate' ? (s.pacaliti[r.aid] || []).length : null
          };
        }),
        alegereaMea: s.alegeri[id] || null,
        amGasit: s.etapa === 'rezultate' ? s.alegeri[id] === ADEVAR : null,
        delta: s.etapa === 'rezultate' ? s.delta : {}
      };
    },

    randHost: function (s, ctx) {
      var q = intrebarea(s);
      var antet = ui.baraSus('Minciuna — runda ' + (s.runda + 1) + ' din ' + s.intrebari.length,
        q.ro ? '<span class="pastila auriu">românește 🇷🇴</span>' : '');
      var intrebare = '<div class="card"><div class="card-titlu">întrebarea</div><h2>' + u.esc(q.i) + '</h2></div>';

      if (s.etapa === 'inventare') {
        var gata = ctx.jucatori.filter(function (j) { return s.minciuni[j.id]; }).map(function (j) { return j.id; });
        return antet + intrebare + ui.card(
          (s.ramas != null ? ui.cronometru(s.ramas, s.total) + '<div class="hr"></div>' : '') +
          '<p class="slab">Fiecare scrie pe telefon un răspuns fals, dar credibil.</p>' +
          '<div class="card-titlu">au mințit ' + gata.length + ' / ' + ctx.jucatori.length + '</div>' +
          ui.listaJucatori(ctx.jucatori, { gata: gata }) +
          '<div class="randbtn" style="margin-top:16px"><button class="btn btn-secundar btn-mic" data-act="gazda-continua">Gata cu minciunile</button></div>'
        );
      }

      if (s.etapa === 'ghicire') {
        var auAles = ctx.jucatori.filter(function (j) { return s.alegeri[j.id]; }).map(function (j) { return j.id; });
        return antet + intrebare + ui.card(
          (s.ramas != null ? ui.cronometru(s.ramas, s.total) + '<div class="hr"></div>' : '') +
          '<div class="card-titlu">unul singur e adevărat</div>' +
          '<div class="raspunsuri">' + s.lot.map(function (r, i) {
            return '<div class="raspuns"><span class="pastila">' + (i + 1) + '</span> ' + u.esc(r.text) + '</div>';
          }).join('') + '</div>' +
          '<div class="hr"></div>' +
          '<div class="card-titlu">au ales ' + auAles.length + ' / ' + ctx.jucatori.length + '</div>' +
          ui.listaJucatori(ctx.jucatori, { gata: auAles }) +
          '<div class="randbtn" style="margin-top:16px"><button class="btn btn-secundar btn-mic" data-act="gazda-continua">Dezvăluie adevărul</button></div>'
        );
      }

      if (s.etapa === 'rezultate') {
        return antet + intrebare + ui.card(
          '<div class="raspunsuri">' + s.lot.map(function (r, i) {
            var pacaliti = (s.pacaliti[r.aid] || []).map(function (x) { return ctx.nume(x); });
            var autor = r.autor ? ctx.jucator(r.autor) : null;
            return '<div class="raspuns' + (r.aid === ADEVAR ? ' adevar' : '') + ' apare" style="animation-delay:' + (i * 120) + 'ms">' +
              '<div style="font-size:1.1rem">' +
              (r.aid === ADEVAR ? '✅ ' : '') + u.esc(r.text) + '</div>' +
              '<div class="autor" style="margin-top:6px">' +
              (r.aid === ADEVAR
                ? 'adevărul' + (pacaliti.length ? '' : '')
                : 'minciuna lui ' + (autor ? u.esc(autor.avatar) + ' ' + u.esc(autor.nume) : '?')) +
              (pacaliti.length ? ' · a păcălit pe ' + u.esc(u.enumera(pacaliti)) : (r.aid === ADEVAR ? ' · nimeni nu l-a găsit' : ' · n-a păcălit pe nimeni')) +
              '</div></div>';
          }).join('') + '</div>' +
          '<div class="hr"></div>' + ui.clasament(ctx.jucatori, s.delta) +
          '<div class="randbtn centrat" style="margin-top:16px"><button class="btn btn-primar" data-act="gazda-continua">' +
          (s.runda + 1 >= s.intrebari.length ? 'Clasament final' : 'Runda următoare') +
          (s.ramas != null ? ' (' + s.ramas + ')' : '') + '</button></div>'
        );
      }
      return '';
    },

    randJucator: function (s, id, ctx) {
      var v = s.intrebare !== undefined ? s : CP.jocuri.minciuna.vedere(s, id);
      var cap = '<div class="card-titlu">întrebarea</div><h3 style="margin-bottom:16px">' + u.esc(v.intrebare) + '</h3>';

      if (v.etapa === 'inventare') {
        if (v.minciunaMea) {
          return ui.card(cap + '<div class="raspuns"><div class="autor">minciuna ta</div>' + u.esc(v.minciunaMea) + '</div>' +
            '<p class="slab mic centrat" style="margin-top:14px">Așteptăm restul mincinoșilor…</p>');
        }
        var avertisment = '';
        if (v.amNimerit) avertisment = '<p class="pastila verde" style="margin-bottom:12px">Ai nimerit chiar adevărul! +' + PCT_NIMERIT + ' puncte. Acum scrie ceva fals.</p>';
        else if (v.eDuplicat) avertisment = '<p class="pastila rosu" style="margin-bottom:12px">Cineva a scris deja exact asta. Încearcă altceva.</p>';

        return ui.card(cap + avertisment +
          (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:12px"></div>' : '') +
          '<input class="camp" data-pastreaza="minciuna" data-trimite="minte" maxlength="' + v.maxCaractere + '" ' +
          'placeholder="Un răspuns fals, dar credibil…">' +
          '<div class="randbtn" style="margin-top:12px"><button class="btn btn-primar btn-bloc" data-act="minte">Trimite minciuna</button></div>');
      }

      if (v.etapa === 'ghicire') {
        var deAles = v.lot.filter(function (r) { return !r.alMeu; });
        if (v.alegereaMea) {
          var ales = v.lot.filter(function (r) { return r.aid === v.alegereaMea; })[0];
          return ui.card(cap + '<div class="raspuns"><div class="autor">ai ales</div>' + u.esc(ales ? ales.text : '') + '</div>' +
            '<p class="slab mic centrat" style="margin-top:14px">Așteptăm restul…</p>');
        }
        return ui.card(cap +
          (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:12px"></div>' : '') +
          '<div class="card-titlu">care e adevărul?</div>' +
          ui.variante(deAles.map(function (r) { return { text: r.text, val: r.aid }; }),
            { act: 'ghiceste', litere: false }));
      }

      if (v.etapa === 'rezultate') {
        var castigat = v.delta && v.delta[id];
        return ui.card('<div class="mare-central">' +
          '<div style="font-size:3.4rem">' + (v.amGasit ? '🎯' : '🤥') + '</div>' +
          '<h2>' + (castigat ? '+' + castigat + ' puncte' : 'Runda asta, nimic') + '</h2>' +
          '<p class="slab">Adevărul era: <span class="gros">' + u.esc(v.adevarul) + '</span></p>' +
          '</div>');
      }
      return '';
    },

    actiuniJucator: {
      minte: function () { return { tip: 'minte', text: CP.ui.valoarea('minciuna') }; },
      ghiceste: function (val) { return { tip: 'ghiceste', aid: val }; }
    },

    campuri: ['minciuna']
  };
})();
