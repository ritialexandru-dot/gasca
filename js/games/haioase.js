/* ============================================================
   Gașca — Răspunsuri Haioase
   O temă, toată lumea scrie un răspuns, apoi toată lumea votează.
   Fiecare vot primit înseamnă puncte.
   ============================================================ */
CP.jocuri = CP.jocuri || {};

CP.jocuri.haioase = (function () {
  'use strict';

  var u = CP.util;
  var ui = CP.ui;

  var RUNDE = 4;
  var SEC_SCRIERE = 70;
  var SEC_VOTARE = 35;
  var SEC_REZULTATE = 12;
  var PCT_VOT = 100;
  var MAX_CARACTERE = 90;

  function temaCurenta(s) { return s.teme[s.runda]; }

  function incepeScrierea(s, ctx) {
    s.etapa = 'scriere';
    s.texte = {};
    s.lot = [];
    s.voturi = {};
    s.delta = {};
    ctx.porneste(s, SEC_SCRIERE);
  }

  function incepeVotarea(s, ctx) {
    if (s.etapa !== 'scriere') return;

    s.lot = u.amesteca(Object.keys(s.texte).map(function (id, i) {
      return { aid: 'r' + i, autor: id, text: s.texte[id] };
    }));

    if (s.lot.length < 2) {          // nu are rost să votăm un singur răspuns
      arataRezultate(s, ctx);
      return;
    }
    s.etapa = 'votare';
    ctx.porneste(s, SEC_VOTARE);
  }

  function arataRezultate(s, ctx) {
    s.delta = {};
    s.numarVoturi = {};

    Object.keys(s.voturi).forEach(function (idVotant) {
      var aid = s.voturi[idVotant];
      s.numarVoturi[aid] = (s.numarVoturi[aid] || 0) + 1;
    });

    s.lot.forEach(function (r) {
      var n = s.numarVoturi[r.aid] || 0;
      if (!n) return;
      s.delta[r.autor] = (s.delta[r.autor] || 0) + n * PCT_VOT;
      ctx.adaugaPuncte(r.autor, n * PCT_VOT);
    });

    s.etapa = 'rezultate';
    ctx.porneste(s, SEC_REZULTATE);
  }

  function urmatoareaRunda(s, ctx) {
    if (s.runda + 1 >= s.teme.length) {
      s.etapa = 'gata';
      ctx.opreste(s);
      return;
    }
    s.runda++;
    incepeScrierea(s, ctx);
  }

  /** Cine mai are drept de vot: toți în afară de autorii… de fapt toți, dar nu pe ei înșiși. */
  function poateVota(s, id) {
    return s.lot.some(function (r) { return r.autor !== id; });
  }

  return {
    id: 'haioase',
    nume: 'Răspunsuri Haioase',
    emoji: '😂',
    origine: 'int',
    descriere: 'Primești o temă absurdă, scrii cel mai bun răspuns și speri să adune voturi.',
    minJucatori: 2,
    maxJucatori: 12,
    durata: '~10 min',

    init: function (ctx) {
      var s = {
        etapa: 'scriere',
        runda: 0,
        teme: u.alegeN(CP.date.haioase, RUNDE),
        texte: {}, lot: [], voturi: {}, delta: {}, numarVoturi: {},
        pana: null, total: null, ramas: null
      };
      ctx.porneste(s, SEC_SCRIERE);
      return s;
    },

    actiune: function (s, id, a, ctx) {
      if (a.tip === 'scrie' && s.etapa === 'scriere') {
        var t = String(a.text || '').trim().slice(0, MAX_CARACTERE);
        if (!t) return;
        s.texte[id] = t;
        if (ctx.jucatori.every(function (j) { return s.texte[j.id]; })) incepeVotarea(s, ctx);
        return;
      }

      if (a.tip === 'voteaza' && s.etapa === 'votare') {
        if (s.voturi[id]) return;
        var ales = s.lot.filter(function (r) { return r.aid === a.aid; })[0];
        if (!ales || ales.autor === id) return;      // nu votezi propriul răspuns
        s.voturi[id] = ales.aid;

        var toti = ctx.jucatori.every(function (j) {
          return s.voturi[j.id] || !poateVota(s, j.id);
        });
        if (toti) arataRezultate(s, ctx);
      }
    },

    actiuneGazda: function (s, a, ctx) {
      if (a.tip !== 'continua') return;
      if (s.etapa === 'scriere') incepeVotarea(s, ctx);
      else if (s.etapa === 'votare') arataRezultate(s, ctx);
      else if (s.etapa === 'rezultate') urmatoareaRunda(s, ctx);
    },

    tic: function (s, ctx) {
      if (s.ramas !== 0) return;
      if (s.etapa === 'scriere') incepeVotarea(s, ctx);
      else if (s.etapa === 'votare') arataRezultate(s, ctx);
      else if (s.etapa === 'rezultate') urmatoareaRunda(s, ctx);
    },

    asteaptaDupa: function (s, ctx) {
      if (s.etapa === 'scriere') {
        return ctx.jucatori.filter(function (j) { return !s.texte[j.id]; }).map(function (j) { return j.id; });
      }
      if (s.etapa === 'votare') {
        return ctx.jucatori
          .filter(function (j) { return !s.voturi[j.id] && poateVota(s, j.id); })
          .map(function (j) { return j.id; });
      }
      return [];
    },

    terminat: function (s) { return s.etapa === 'gata'; },

    vedere: function (s, id) {
      return {
        etapa: s.etapa,
        runda: s.runda,
        totalRunde: s.teme.length,
        tema: temaCurenta(s),
        ramas: s.ramas, total: s.total,
        maxCaractere: MAX_CARACTERE,
        textulMeu: s.texte[id] || null,
        // în timpul scrierii nu se vede nimic de la ceilalți
        lot: s.etapa === 'scriere' ? [] : s.lot.map(function (r) {
          return {
            aid: r.aid,
            text: r.text,
            alMeu: r.autor === id,
            autor: s.etapa === 'rezultate' ? r.autor : null,
            voturi: s.etapa === 'rezultate' ? (s.numarVoturi[r.aid] || 0) : null
          };
        }),
        votulMeu: s.voturi[id] || null,
        delta: s.etapa === 'rezultate' ? s.delta : {}
      };
    },

    randHost: function (s, ctx) {
      var antet = ui.baraSus('Răspunsuri Haioase — runda ' + (s.runda + 1) + ' din ' + s.teme.length);
      var tema = '<div class="card"><div class="card-titlu">tema rundei</div><h2>' + u.esc(temaCurenta(s)) + '</h2></div>';

      if (s.etapa === 'scriere') {
        var gata = ctx.jucatori.filter(function (j) { return s.texte[j.id]; }).map(function (j) { return j.id; });
        return antet + tema + ui.card(
          (s.ramas != null ? ui.cronometru(s.ramas, s.total) + '<div class="hr"></div>' : '') +
          '<div class="card-titlu">au scris ' + gata.length + ' / ' + ctx.jucatori.length + '</div>' +
          ui.listaJucatori(ctx.jucatori, { gata: gata }) +
          '<div class="randbtn" style="margin-top:16px"><button class="btn btn-secundar btn-mic" data-act="gazda-continua">Trecem la vot</button></div>'
        );
      }

      if (s.etapa === 'votare') {
        var auVotat = ctx.jucatori.filter(function (j) { return s.voturi[j.id]; }).map(function (j) { return j.id; });
        return antet + tema + ui.card(
          (s.ramas != null ? ui.cronometru(s.ramas, s.total) + '<div class="hr"></div>' : '') +
          '<div class="card-titlu">votați pe telefon</div>' +
          '<div class="raspunsuri">' + s.lot.map(function (r, i) {
            return '<div class="raspuns"><span class="pastila">' + (i + 1) + '</span> ' + u.esc(r.text) + '</div>';
          }).join('') + '</div>' +
          '<div class="hr"></div>' +
          '<div class="card-titlu">au votat ' + auVotat.length + ' / ' + ctx.jucatori.length + '</div>' +
          ui.listaJucatori(ctx.jucatori, { gata: auVotat }) +
          '<div class="randbtn" style="margin-top:16px"><button class="btn btn-secundar btn-mic" data-act="gazda-continua">Închide votul</button></div>'
        );
      }

      if (s.etapa === 'rezultate') {
        var sortat = s.lot.slice().sort(function (a, b) {
          return (s.numarVoturi[b.aid] || 0) - (s.numarVoturi[a.aid] || 0);
        });
        return antet + tema + ui.card(
          '<div class="card-titlu">rezultate</div>' +
          '<div class="raspunsuri">' + sortat.map(function (r, i) {
            var n = s.numarVoturi[r.aid] || 0;
            var j = ctx.jucator(r.autor);
            return '<div class="raspuns apare" style="animation-delay:' + (i * 120) + 'ms">' +
              '<div style="font-size:1.1rem">' + u.esc(r.text) + '</div>' +
              '<div class="autor" style="margin-top:6px">' +
              (j ? u.esc(j.avatar) + ' ' + u.esc(j.nume) : 'necunoscut') +
              ' · ' + (n ? '<span class="pastila auriu">' + n + ' vot' + (n === 1 ? '' : 'uri') + ' · +' + (n * PCT_VOT) + '</span>' : 'niciun vot') +
              '</div></div>';
          }).join('') + '</div>' +
          '<div class="hr"></div>' + ui.clasament(ctx.jucatori, s.delta) +
          '<div class="randbtn centrat" style="margin-top:16px"><button class="btn btn-primar" data-act="gazda-continua">' +
          (s.runda + 1 >= s.teme.length ? 'Clasament final' : 'Runda următoare') +
          (s.ramas != null ? ' (' + s.ramas + ')' : '') + '</button></div>'
        );
      }
      return '';
    },

    randJucator: function (s, id, ctx) {
      var v = s.tema !== undefined ? s : CP.jocuri.haioase.vedere(s, id);
      var tema = '<div class="card-titlu">tema</div><h3 style="margin-bottom:16px">' + u.esc(v.tema) + '</h3>';

      if (v.etapa === 'scriere') {
        if (v.textulMeu) {
          return ui.card(tema +
            '<div class="raspuns"><div class="autor">răspunsul tău</div>' + u.esc(v.textulMeu) + '</div>' +
            '<p class="slab mic centrat" style="margin-top:14px">Trimis. Așteptăm restul găștii…</p>');
        }
        return ui.card(tema +
          (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:12px"></div>' : '') +
          '<textarea class="camp" data-pastreaza="haioase" maxlength="' + v.maxCaractere + '" ' +
          'placeholder="Scrie ceva de care să râdă toți…"></textarea>' +
          '<div class="randbtn" style="margin-top:12px"><button class="btn btn-primar btn-bloc" data-act="scrie">Trimite răspunsul</button></div>');
      }

      if (v.etapa === 'votare') {
        var deVotat = v.lot.filter(function (r) { return !r.alMeu; });
        if (v.votulMeu) {
          var ales = v.lot.filter(function (r) { return r.aid === v.votulMeu; })[0];
          return ui.card(tema + '<div class="raspuns"><div class="autor">ai votat</div>' +
            u.esc(ales ? ales.text : '') + '</div>' +
            '<p class="slab mic centrat" style="margin-top:14px">Așteptăm restul voturilor…</p>');
        }
        if (!deVotat.length) return ui.asteptare('Nu ai pe cine vota', 'Ești singurul cu răspuns în runda asta.');

        return ui.card(tema +
          (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:12px"></div>' : '') +
          '<div class="card-titlu">votează cel mai bun</div>' +
          ui.variante(deVotat.map(function (r) { return { text: r.text, val: r.aid }; }),
            { act: 'voteaza', litere: false }));
      }

      if (v.etapa === 'rezultate') {
        var castigat = v.delta && v.delta[id];
        return ui.card('<div class="mare-central">' +
          '<div style="font-size:3.4rem">' + (castigat ? '🏆' : '🙃') + '</div>' +
          '<h2>' + (castigat ? '+' + castigat + ' puncte' : 'Zero voturi') + '</h2>' +
          '<p class="slab">' + (castigat ? 'Gașca te-a apreciat.' : 'Data viitoare, mai absurd.') + '</p>' +
          '</div>');
      }
      return '';
    },

    actiuniJucator: {
      scrie: function (val, el, ui_) { return { tip: 'scrie', text: CP.ui.valoarea('haioase') }; },
      voteaza: function (val) { return { tip: 'voteaza', aid: val }; }
    },

    /** Câmpuri de golit după ce acțiunea a plecat. */
    campuri: ['haioase']
  };
})();
