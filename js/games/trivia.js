/* ============================================================
   Gașca — Trivia România & Lume
   Opt întrebări cu patru variante. Cine răspunde corect și repede,
   ia mai multe puncte.
   ============================================================ */
CP.jocuri = CP.jocuri || {};

CP.jocuri.trivia = (function () {
  'use strict';

  var u = CP.util;
  var ui = CP.ui;

  var RUNDE = 8;
  var SEC_INTREBARE = 20;
  var SEC_REZULTAT = 7;

  /** Amestecă variantele, ca răspunsul corect să nu fie mereu primul. */
  function pregatesteIntrebare(q) {
    var v = u.amesteca(q.v.map(function (text, i) {
      return { text: text, corect: i === q.c };
    }));
    var corect = 0;
    v.forEach(function (o, i) { if (o.corect) corect = i; });
    return {
      i: q.i,
      cat: q.cat,
      ro: !!q.ro,
      v: v.map(function (o) { return o.text; }),
      c: corect
    };
  }

  function intrebareaCurenta(s) {
    return s.intrebari[s.runda];
  }

  function treciLaIntrebare(s, ctx) {
    s.etapa = 'intrebare';
    s.raspunsuri = {};
    s.delta = {};
    ctx.porneste(s, SEC_INTREBARE);
  }

  function inchideIntrebarea(s, ctx) {
    if (s.etapa !== 'intrebare') return;
    var q = intrebareaCurenta(s);
    s.delta = {};

    ctx.jucatori.forEach(function (j) {
      var r = s.raspunsuri[j.id];
      if (!r || r.v !== q.c) return;
      // 100 pentru răspuns corect + până la 100 pentru viteză
      var bonus = (r.ramas != null && s.total) ? Math.round(100 * (r.ramas / s.total)) : 60;
      var pct = 100 + bonus;
      s.delta[j.id] = pct;
      ctx.adaugaPuncte(j.id, pct);
    });

    s.etapa = 'rezultat';
    ctx.porneste(s, SEC_REZULTAT);
  }

  function urmatoarea(s, ctx) {
    if (s.runda + 1 >= s.intrebari.length) {
      s.etapa = 'gata';
      ctx.opreste(s);
      return;
    }
    s.runda++;
    treciLaIntrebare(s, ctx);
  }

  return {
    id: 'trivia',
    nume: 'Trivia România & Lume',
    emoji: '🧠',
    origine: 'mixt',
    descriere: 'Opt întrebări din cultură generală și din România. Contează și cât de repede răspunzi.',
    minJucatori: 1,
    maxJucatori: 12,
    durata: '~6 min',

    init: function (ctx) {
      var s = {
        etapa: 'intrebare',
        runda: 0,
        intrebari: u.alegeN(CP.date.trivia, RUNDE).map(pregatesteIntrebare),
        raspunsuri: {},
        delta: {},
        pana: null, total: null, ramas: null
      };
      ctx.porneste(s, SEC_INTREBARE);
      return s;
    },

    actiune: function (s, id, a, ctx) {
      if (s.etapa !== 'intrebare' || a.tip !== 'raspunde') return;
      if (s.raspunsuri[id]) return;                       // un singur răspuns
      var v = parseInt(a.v, 10);
      if (isNaN(v) || v < 0 || v > 3) return;
      s.raspunsuri[id] = { v: v, ramas: s.ramas };

      // dacă au răspuns toți, nu mai așteptăm cronometrul
      if (ctx.jucatori.every(function (j) { return s.raspunsuri[j.id]; })) inchideIntrebarea(s, ctx);
    },

    actiuneGazda: function (s, a, ctx) {
      if (a.tip === 'continua') {
        if (s.etapa === 'intrebare') inchideIntrebarea(s, ctx);
        else if (s.etapa === 'rezultat') urmatoarea(s, ctx);
      }
    },

    tic: function (s, ctx) {
      if (s.ramas !== 0) return;
      if (s.etapa === 'intrebare') inchideIntrebarea(s, ctx);
      else if (s.etapa === 'rezultat') urmatoarea(s, ctx);
    },

    asteaptaDupa: function (s, ctx) {
      if (s.etapa !== 'intrebare') return [];
      return ctx.jucatori
        .filter(function (j) { return !s.raspunsuri[j.id]; })
        .map(function (j) { return j.id; });
    },

    terminat: function (s) { return s.etapa === 'gata'; },

    vedere: function (s, id) {
      var q = intrebareaCurenta(s);
      var vazut = {
        etapa: s.etapa,
        runda: s.runda,
        totalRunde: s.intrebari.length,
        ramas: s.ramas,
        total: s.total,
        q: {
          i: q.i, cat: q.cat, ro: q.ro, v: q.v,
          c: s.etapa === 'rezultat' ? q.c : null
        },
        alRau: s.raspunsuri[id] ? s.raspunsuri[id].v : null,
        aRaspuns: !!s.raspunsuri[id],
        cati: Object.keys(s.raspunsuri).length,
        delta: s.etapa === 'rezultat' ? s.delta : {}
      };
      return vazut;
    },

    randHost: function (s, ctx) {
      var q = intrebareaCurenta(s);
      var antet = ui.baraSus('Trivia — întrebarea ' + (s.runda + 1) + ' din ' + s.intrebari.length,
        '<span class="pastila' + (q.ro ? ' auriu' : '') + '">' + u.esc(q.cat) + (q.ro ? ' 🇷🇴' : '') + '</span>');

      if (s.etapa === 'intrebare') {
        var raspuns = ctx.jucatori.filter(function (j) { return s.raspunsuri[j.id]; }).map(function (j) { return j.id; });
        return antet +
          ui.card('<h2>' + u.esc(q.i) + '</h2>' +
            ui.variante(q.v, { dezactivat: true, act: 'nimic' })) +
          ui.card(
            (s.ramas != null ? ui.cronometru(s.ramas, s.total) + '<div class="hr"></div>' : '') +
            '<div class="card-titlu">au răspuns ' + raspuns.length + ' / ' + ctx.jucatori.length + '</div>' +
            ui.listaJucatori(ctx.jucatori, { gata: raspuns }) +
            '<div class="randbtn" style="margin-top:16px"><button class="btn btn-secundar btn-mic" data-act="gazda-continua">Închide întrebarea</button></div>'
          );
      }

      if (s.etapa === 'rezultat') {
        var numarat = [0, 0, 0, 0];
        Object.keys(s.raspunsuri).forEach(function (k) { numarat[s.raspunsuri[k].v]++; });
        var lista = q.v.map(function (t, i) {
          return { text: t, val: i, sufix: numarat[i] ? numarat[i] + '×' : '' };
        });
        var castigatori = Object.keys(s.delta);

        return antet +
          ui.card('<h2>' + u.esc(q.i) + '</h2>' +
            ui.variante(lista, { corecta: q.c }) +
            '<p class="slab" style="margin-top:14px">Răspuns corect: <span class="gros">' + u.esc(q.v[q.c]) + '</span></p>') +
          ui.card(
            (castigatori.length
              ? '<div class="card-titlu">au punctat</div>' + ui.clasament(ctx.jucatori, s.delta)
              : '<p class="centrat slab">Nimeni n-a nimerit. Se întâmplă.</p>' + ui.clasament(ctx.jucatori, s.delta)) +
            '<div class="randbtn centrat" style="margin-top:16px"><button class="btn btn-primar" data-act="gazda-continua">' +
            (s.runda + 1 >= s.intrebari.length ? 'Vezi clasamentul final' : 'Următoarea întrebare') +
            (s.ramas != null ? ' (' + s.ramas + ')' : '') + '</button></div>'
          );
      }

      return '';
    },

    randJucator: function (s, id, ctx) {
      // primește vederea trimisă de gazdă (sau starea completă, în modul local)
      var v = s.q ? s : CP.jocuri.trivia.vedere(s, id);
      var q = v.q;

      if (v.etapa === 'rezultat') {
        var castigat = v.delta && v.delta[id];
        return ui.card(
          '<div class="mare-central">' +
          '<div style="font-size:3.4rem">' + (castigat ? '🎉' : '😬') + '</div>' +
          '<h2>' + (castigat ? '+' + castigat + ' puncte' : 'Nu de data asta') + '</h2>' +
          '<p class="slab">Corect era: <span class="gros">' + u.esc(q.v[q.c]) + '</span></p>' +
          '</div>'
        );
      }

      if (v.aRaspuns) {
        return ui.card('<div class="mare-central">' +
          '<div style="font-size:3rem" class="puls">✅</div>' +
          '<h2>Răspuns trimis</h2>' +
          '<p class="slab">Ai ales: <span class="gros">' + u.esc(q.v[v.alRau]) + '</span></p>' +
          '<p class="slab mic">Așteptăm restul găștii…</p>' +
          '</div>');
      }

      return ui.card(
        '<div class="card-titlu">Întrebarea ' + (v.runda + 1) + ' / ' + v.totalRunde + '</div>' +
        '<h2>' + u.esc(q.i) + '</h2>' +
        (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:14px"></div>' : '') +
        ui.variante(q.v, { act: 'raspunde' })
      );
    },

    /** Ce trimite telefonul când jucătorul apasă o variantă. */
    actiuniJucator: {
      raspunde: function (val) { return { tip: 'raspunde', v: val }; }
    }
  };
})();
