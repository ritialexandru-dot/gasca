/* ============================================================
   Gașca — Proverbe Românești
   Se dă începutul unui proverb, tu îi completezi sfârșitul. Potrivirea
   e îngăduitoare: nu contează diacriticele, punctuația sau o literă
   greșită ici-colo.
   ============================================================ */
CP.jocuri = CP.jocuri || {};

CP.jocuri.proverbe = (function () {
  'use strict';

  var u = CP.util;
  var ui = CP.ui;

  var RUNDE = 8;
  var SEC_SCRIERE = 30;
  var SEC_REZULTAT = 9;

  var PCT_CORECT = 100;
  var PCT_VITEZA = 100;   // bonus maxim pentru cine răspunde repede

  function proverbul(s) { return s.proverbe[s.runda]; }

  /** Acceptăm și variantele regionale trecute în `alt`. */
  function ePotrivit(p, text) {
    if (u.cvasiEgale(text, p.s)) return true;
    return (p.alt || []).some(function (v) { return u.cvasiEgale(text, v); });
  }

  function incepeRunda(s, ctx) {
    s.etapa = 'scriere';
    s.raspunsuri = {};
    s.delta = {};
    ctx.porneste(s, SEC_SCRIERE);
  }

  function inchideRunda(s, ctx) {
    if (s.etapa !== 'scriere') return;
    s.delta = {};

    ctx.jucatori.forEach(function (j) {
      var r = s.raspunsuri[j.id];
      if (!r || !r.corect) return;
      var bonus = (r.ramas != null && s.total) ? Math.round(PCT_VITEZA * (r.ramas / s.total)) : 60;
      var pct = PCT_CORECT + bonus;
      s.delta[j.id] = pct;
      ctx.adaugaPuncte(j.id, pct);
    });

    s.etapa = 'rezultat';
    ctx.porneste(s, SEC_REZULTAT);
  }

  function urmatoarea(s, ctx) {
    if (s.runda + 1 >= s.proverbe.length) { s.etapa = 'gata'; ctx.opreste(s); return; }
    s.runda++;
    incepeRunda(s, ctx);
  }

  return {
    id: 'proverbe',
    nume: 'Proverbe Românești',
    emoji: '🧓',
    origine: 'ro',
    descriere: 'Îți dăm începutul, tu pui sfârșitul. Opt proverbe pe care le-ai auzit de la bunici.',
    minJucatori: 1,
    maxJucatori: 12,
    durata: '~6 min',

    init: function (ctx) {
      var s = {
        etapa: 'scriere',
        runda: 0,
        proverbe: u.alegeN(CP.date.proverbe, RUNDE),
        raspunsuri: {}, delta: {},
        pana: null, total: null, ramas: null
      };
      ctx.porneste(s, SEC_SCRIERE);
      return s;
    },

    actiune: function (s, id, a, ctx) {
      if (s.etapa !== 'scriere' || a.tip !== 'raspunde') return;
      if (s.raspunsuri[id]) return;
      var text = String(a.text || '').trim().slice(0, 60);
      if (!text) return;

      s.raspunsuri[id] = {
        text: text,
        corect: ePotrivit(proverbul(s), text),
        ramas: s.ramas
      };

      if (ctx.jucatori.every(function (j) { return s.raspunsuri[j.id]; })) inchideRunda(s, ctx);
    },

    actiuneGazda: function (s, a, ctx) {
      if (a.tip !== 'continua') return;
      if (s.etapa === 'scriere') inchideRunda(s, ctx);
      else if (s.etapa === 'rezultat') urmatoarea(s, ctx);
    },

    tic: function (s, ctx) {
      if (s.ramas !== 0) return;
      if (s.etapa === 'scriere') inchideRunda(s, ctx);
      else if (s.etapa === 'rezultat') urmatoarea(s, ctx);
    },

    asteaptaDupa: function (s, ctx) {
      if (s.etapa !== 'scriere') return [];
      return ctx.jucatori.filter(function (j) { return !s.raspunsuri[j.id]; }).map(function (j) { return j.id; });
    },

    terminat: function (s) { return s.etapa === 'gata'; },

    vedere: function (s, id) {
      var p = proverbul(s);
      var al = s.raspunsuri[id];
      return {
        etapa: s.etapa,
        runda: s.runda, totalRunde: s.proverbe.length,
        inceput: p.i,
        sfarsit: s.etapa === 'rezultat' ? p.s : null,
        ramas: s.ramas, total: s.total,
        raspunsulMeu: al ? al.text : null,
        amNimerit: s.etapa === 'rezultat' && al ? al.corect : null,
        cati: Object.keys(s.raspunsuri).length,
        delta: s.etapa === 'rezultat' ? s.delta : {}
      };
    },

    randHost: function (s, ctx) {
      var p = proverbul(s);
      var antet = ui.baraSus('Proverbe Românești — ' + (s.runda + 1) + ' din ' + s.proverbe.length,
        '<span class="stegulet ro">românesc</span>');

      var inceput = '<div class="card"><div class="card-titlu">completează proverbul</div>' +
        '<h2>' + u.esc(p.i) + ' <span style="color:var(--auriu)">…</span></h2></div>';

      if (s.etapa === 'scriere') {
        var gata = ctx.jucatori.filter(function (j) { return s.raspunsuri[j.id]; }).map(function (j) { return j.id; });
        return antet + inceput + ui.card(
          (s.ramas != null ? ui.cronometru(s.ramas, s.total) + '<div class="hr"></div>' : '') +
          '<div class="card-titlu">au răspuns ' + gata.length + ' / ' + ctx.jucatori.length + '</div>' +
          ui.listaJucatori(ctx.jucatori, { gata: gata }) +
          '<div class="randbtn" style="margin-top:16px"><button class="btn btn-secundar btn-mic" data-act="gazda-continua">Închide runda</button></div>'
        );
      }

      if (s.etapa === 'rezultat') {
        var lista = ctx.jucatori.map(function (j) {
          var r = s.raspunsuri[j.id];
          return '<div class="raspuns' + (r && r.corect ? ' adevar' : '') + '">' +
            '<div class="autor">' + u.esc(j.avatar) + ' ' + u.esc(j.nume) + '</div>' +
            (r ? (r.corect ? '✅ ' : '❌ ') + u.esc(r.text) : '<span class="slab">n-a răspuns</span>') +
            '</div>';
        }).join('');

        return antet +
          ui.card('<div class="card-titlu">proverbul întreg</div>' +
            '<h2>' + u.esc(p.i) + ' <span style="color:var(--verde)">' + u.esc(p.s) + '</span>.</h2>') +
          ui.card('<div class="raspunsuri">' + lista + '</div>') +
          ui.card(ui.clasament(ctx.jucatori, s.delta) +
            '<div class="randbtn centrat" style="margin-top:16px"><button class="btn btn-primar" data-act="gazda-continua">' +
            (s.runda + 1 >= s.proverbe.length ? 'Clasament final' : 'Următorul proverb') +
            (s.ramas != null ? ' (' + s.ramas + ')' : '') + '</button></div>');
      }
      return '';
    },

    randJucator: function (s, id, ctx) {
      var v = s.inceput !== undefined ? s : CP.jocuri.proverbe.vedere(s, id);

      if (v.etapa === 'rezultat') {
        return ui.card('<div class="mare-central">' +
          '<div style="font-size:3.4rem">' + (v.amNimerit ? '🎉' : '🧓') + '</div>' +
          '<h2>' + (v.amNimerit ? '+' + (v.delta[id] || 0) + ' puncte' : 'Nu chiar') + '</h2>' +
          '<p class="slab">„' + u.esc(v.inceput) + ' <span class="gros">' + u.esc(v.sfarsit) + '</span>”</p>' +
          (v.raspunsulMeu && !v.amNimerit ? '<p class="slab mic">Tu ai zis: ' + u.esc(v.raspunsulMeu) + '</p>' : '') +
          '</div>');
      }

      if (v.raspunsulMeu) {
        return ui.card('<div class="mare-central"><div style="font-size:3rem" class="puls">📜</div>' +
          '<h2>Trimis</h2><p class="slab">„' + u.esc(v.raspunsulMeu) + '”</p>' +
          '<p class="slab mic">Așteptăm restul găștii…</p></div>');
      }

      return ui.card(
        '<div class="card-titlu">completează</div>' +
        '<h3 style="margin-bottom:14px">' + u.esc(v.inceput) + ' <span style="color:var(--auriu)">…</span></h3>' +
        (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:12px"></div>' : '') +
        '<input class="camp" data-pastreaza="proverb" data-trimite="raspunde" autocomplete="off" ' +
        'placeholder="…sfârșitul proverbului">' +
        '<div class="randbtn" style="margin-top:12px"><button class="btn btn-primar btn-bloc" data-act="raspunde">Trimite</button></div>'
      );
    },

    actiuniJucator: {
      raspunde: function () { return { tip: 'raspunde', text: CP.ui.valoarea('proverb') }; }
    },

    campuri: ['proverb']
  };
})();
