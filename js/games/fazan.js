/* ============================================================
   Gașca — Fazan
   Fiecare cuvânt începe cu ultimele două litere ale cuvântului dinainte.
   Cine nu poate continua ia o literă din F-A-Z-A-N. Cinci litere și ești
   afară. Ultimul rămas câștigă.

   Dicționarul e mare, dar nu conține toată limba română, așa că un cuvânt
   necunoscut nu e respins automat: îl votează ceilalți de la masă.
   ============================================================ */
CP.jocuri = CP.jocuri || {};

CP.jocuri.fazan = (function () {
  'use strict';

  var u = CP.util;
  var ui = CP.ui;
  var dict = CP.date.dictionar;

  var CUVANT = 'FAZAN';
  var SEC_RAND = 40;
  var SEC_VOT = 25;
  var MIN_LITERE = 3;

  /* ---------- ajutoare ---------- */

  function activi(s) {
    return s.ordine.filter(function (id) { return s.scosi.indexOf(id) === -1; });
  }

  function laRand(s) { return s.ordine[s.la]; }

  /** Ultimele două litere ale ultimului cuvânt — de aici pornește următorul. */
  function prefixCerut(s) {
    if (!s.lant.length) return null;
    var ultim = s.lant[s.lant.length - 1].cuvant;
    return ultim.slice(-2);
  }

  function treciLaUrmatorul(s) {
    var vii = activi(s);
    if (vii.length <= 1) return;
    var n = s.ordine.length;
    for (var pas = 1; pas <= n; pas++) {
      var i = (s.la + pas) % n;
      if (s.scosi.indexOf(s.ordine[i]) === -1) { s.la = i; return; }
    }
  }

  function incepeRandul(s, ctx) {
    s.etapa = 'rand';
    s.propunere = null;
    s.voturi = {};
    ctx.porneste(s, SEC_RAND);
  }

  /** Jucătorul ia o literă; dacă a strâns tot cuvântul, iese din joc. */
  function iaLitera(s, id, motiv, ctx) {
    s.litere[id] = (s.litere[id] || 0) + 1;
    var nume = ctx.nume(id);

    if (s.litere[id] >= CUVANT.length) {
      s.scosi.push(id);
      var puncte = 100 * (s.scosi.length - 1);
      if (puncte) ctx.adaugaPuncte(id, puncte);
      s.mesaj = nume + ' a completat FAZAN și iese din joc.';
    } else {
      s.mesaj = nume + ' ' + motiv + ' → ia litera „' + CUVANT.charAt(s.litere[id] - 1) + '”.';
    }

    // lanțul o ia de la capăt după fiecare ratare
    s.lant = [];
    s.folosite = [];

    if (activi(s).length <= 1) {
      var castigator = activi(s)[0];
      if (castigator) {
        ctx.adaugaPuncte(castigator, 100 * (s.ordine.length - 1) + 200);
        s.castigator = castigator;
      }
      s.etapa = 'gata';
      ctx.opreste(s);
      return;
    }

    treciLaUrmatorul(s);
    incepeRandul(s, ctx);
  }

  /** Cuvântul e primit: intră în lanț și trece rândul. */
  function accepta(s, id, cuvant, ctx) {
    s.lant.push({ cuvant: cuvant, id: id });
    s.folosite.push(cuvant);
    s.mesaj = ctx.nume(id) + ' a zis „' + cuvant + '”.';
    treciLaUrmatorul(s);
    incepeRandul(s, ctx);
  }

  function inchideVotul(s, ctx) {
    if (s.etapa !== 'vot') return;
    var p = s.propunere;
    var votanti = activi(s).filter(function (x) { return x !== p.id; });

    var pentru = 0, contra = 0;
    votanti.forEach(function (x) {
      if (s.voturi[x] === false) contra++;
      else pentru++;                       // cine n-a votat, lasă de la el
    });

    if (pentru >= contra) {
      accepta(s, p.id, p.cuvant, ctx);
    } else {
      s.respins = p.cuvant;
      iaLitera(s, p.id, 'a propus „' + p.cuvant + '”, respins la vot', ctx);
    }
  }

  /* ---------- verificarea cuvântului ---------- */

  function verifica(s, cuvant) {
    if (cuvant.length < MIN_LITERE) return 'Cuvântul trebuie să aibă cel puțin ' + MIN_LITERE + ' litere.';
    if (!/^[a-z]+$/.test(cuvant)) return 'Doar litere, fără cifre sau semne.';
    if (s.folosite.indexOf(cuvant) !== -1) return 'Cuvântul a fost deja folosit în lanțul ăsta.';
    var cerut = prefixCerut(s);
    if (cerut && cuvant.slice(0, 2) !== cerut) {
      return 'Trebuie să înceapă cu „' + cerut.toUpperCase() + '”.';
    }
    return null;
  }

  return {
    id: 'fazan',
    nume: 'Fazan',
    emoji: '🪶',
    origine: 'ro',
    descriere: 'Clasicul din pauze și din mașină. Fiecare cuvânt pornește de la ultimele două litere ale celui dinainte.',
    minJucatori: 2,
    maxJucatori: 10,
    durata: '~8 min',

    init: function (ctx) {
      var ordine = u.amesteca(ctx.jucatori.map(function (j) { return j.id; }));
      var litere = {};
      ordine.forEach(function (id) { litere[id] = 0; });

      var s = {
        etapa: 'rand',
        ordine: ordine,
        la: 0,
        lant: [],
        folosite: [],
        litere: litere,
        scosi: [],
        propunere: null,
        voturi: {},
        castigator: null,
        mesaj: 'Începe ' + ctx.nume(ordine[0]) + ' — poate zice orice cuvânt.',
        eroare: {},
        pana: null, total: null, ramas: null
      };
      ctx.porneste(s, SEC_RAND);
      return s;
    },

    actiune: function (s, id, a, ctx) {
      if (s.etapa === 'rand') {
        if (id !== laRand(s)) return;

        if (a.tip === 'nu-pot') {
          iaLitera(s, id, 'nu a mai putut continua', ctx);
          return;
        }

        if (a.tip === 'zi') {
          var cuvant = u.normCuvant(a.text || '');
          if (!cuvant) return;

          var problema = verifica(s, cuvant);
          if (problema) { s.eroare[id] = problema; return; }
          delete s.eroare[id];

          if (dict.contine(cuvant)) { accepta(s, id, cuvant, ctx); return; }

          // necunoscut în dicționar → hotărăște masa
          var votanti = activi(s).filter(function (x) { return x !== id; });
          if (!votanti.length) { accepta(s, id, cuvant, ctx); return; }

          s.propunere = { id: id, cuvant: cuvant };
          s.voturi = {};
          s.etapa = 'vot';
          ctx.porneste(s, SEC_VOT);
        }
        return;
      }

      if (s.etapa === 'vot' && a.tip === 'vot') {
        if (!s.propunere || id === s.propunere.id) return;
        if (s.scosi.indexOf(id) !== -1) return;
        s.voturi[id] = !!a.da;

        var votanti = activi(s).filter(function (x) { return x !== s.propunere.id; });
        if (votanti.every(function (x) { return s.voturi[x] !== undefined; })) inchideVotul(s, ctx);
      }
    },

    actiuneGazda: function (s, a, ctx) {
      if (a.tip === 'continua' && s.etapa === 'vot') inchideVotul(s, ctx);
      if (a.tip === 'sari' && s.etapa === 'rand') iaLitera(s, laRand(s), 'a fost sărit de gazdă', ctx);
    },

    tic: function (s, ctx) {
      if (s.ramas !== 0) return;
      if (s.etapa === 'rand') iaLitera(s, laRand(s), 'a rămas fără timp', ctx);
      else if (s.etapa === 'vot') inchideVotul(s, ctx);
    },

    asteaptaDupa: function (s, ctx) {
      if (s.etapa === 'rand') return [laRand(s)];
      if (s.etapa === 'vot') {
        return activi(s).filter(function (x) {
          return x !== s.propunere.id && s.voturi[x] === undefined;
        });
      }
      return [];
    },

    terminat: function (s) { return s.etapa === 'gata'; },

    vedere: function (s, id) {
      return {
        etapa: s.etapa,
        lant: s.lant,
        prefix: prefixCerut(s),
        litere: s.litere,
        scosi: s.scosi,
        laRand: laRand(s),
        eRandulMeu: laRand(s) === id,
        amIesit: s.scosi.indexOf(id) !== -1,
        propunere: s.propunere,
        amVotat: s.voturi ? s.voturi[id] !== undefined : false,
        mesaj: s.mesaj,
        eroare: s.eroare[id] || null,
        cuvant: CUVANT,
        minLitere: MIN_LITERE,
        ramas: s.ramas, total: s.total
      };
    },

    /* ---------- ecranul mare ---------- */

    randHost: function (s, ctx) {
      var vii = activi(s);
      var cerut = prefixCerut(s);

      var stareJucatori = '<div class="jucatori">' + s.ordine.map(function (id) {
        var j = ctx.jucator(id);
        if (!j) return '';
        var n = s.litere[id] || 0;
        var iesit = s.scosi.indexOf(id) !== -1;
        var randul = !iesit && id === laRand(s) && s.etapa === 'rand';
        var litere = CUVANT.split('').map(function (l, i) {
          return '<span style="color:' + (i < n ? 'var(--rosu)' : 'var(--linie)') + '">' + l + '</span>';
        }).join('');
        return '<div class="jucator' + (iesit ? ' plecat' : '') + (randul ? ' gata' : '') + '">' +
          ui.avatar(j) + '<span>' + u.esc(j.nume) + '</span>' +
          '<span class="gros" style="letter-spacing:.12em">' + litere + '</span>' +
          (randul ? '<span class="pastila auriu">la rând</span>' : '') +
          '</div>';
      }).join('') + '</div>';

      var lant = s.lant.length
        ? '<div class="lant">' + s.lant.map(function (v, i) {
            return (i ? '<span class="sageata">→</span>' : '') +
              '<span class="veriga' + (i === s.lant.length - 1 ? ' ultim' : '') + '">' + u.esc(v.cuvant) + '</span>';
          }).join('') + '</div>'
        : '<p class="slab">Lanț nou. Primul cuvânt poate fi orice.</p>';

      var antet = ui.baraSus('Fazan', '<span class="pastila">' + u.nrJucatori(vii.length) + ' în joc</span>');

      if (s.etapa === 'vot') {
        var p = s.propunere;
        var votanti = activi(s).filter(function (x) { return x !== p.id; });
        var pentru = votanti.filter(function (x) { return s.voturi[x] === true; }).length;
        var contra = votanti.filter(function (x) { return s.voturi[x] === false; }).length;

        return antet + ui.card(
          '<div class="card-titlu">cuvânt necunoscut — hotărăște masa</div>' +
          '<div class="mare-central"><div class="urias">' + u.esc(p.cuvant) + '</div>' +
          '<p class="slab">propus de ' + u.esc(ctx.nume(p.id)) + '</p></div>' +
          (s.ramas != null ? ui.cronometru(s.ramas, s.total) : '') +
          '<div class="randbtn centrat" style="margin-top:16px">' +
          '<span class="pastila verde">există: ' + pentru + '</span>' +
          '<span class="pastila rosu">nu există: ' + contra + '</span>' +
          '<button class="btn btn-secundar btn-mic" data-act="gazda-continua">Închide votul</button>' +
          '</div>' +
          '<p class="slab mic centrat" style="margin-top:10px">Cine nu votează, e considerat „de acord”.</p>'
        ) + ui.card(lant, 'lanțul');
      }

      if (s.etapa === 'gata') {
        return antet + ui.card('<div class="mare-central"><div style="font-size:4rem">🏆</div>' +
          '<h2>' + u.esc(ctx.nume(s.castigator)) + ' a câștigat</h2></div>');
      }

      return antet +
        ui.card(
          '<div class="mare-central">' +
          (cerut
            ? '<p class="slab">cuvântul următor începe cu</p><div class="urias" style="color:var(--auriu)">' + u.esc(cerut.toUpperCase()) + '</div>'
            : '<div class="urias">🪶</div><p class="slab">orice cuvânt, se pornește un lanț nou</p>') +
          '<h2 style="margin-top:10px">e rândul lui ' + u.esc(ctx.nume(laRand(s))) + '</h2>' +
          '</div>' +
          (s.ramas != null ? ui.cronometru(s.ramas, s.total) : '') +
          (s.mesaj ? '<p class="slab centrat mic" style="margin-top:12px">' + u.esc(s.mesaj) + '</p>' : '') +
          '<div class="randbtn centrat" style="margin-top:12px"><button class="btn btn-fantoma btn-mic" data-act="gazda-sari">Sari peste el</button></div>'
        ) +
        ui.card(lant, 'lanțul') +
        ui.card(stareJucatori, 'starea găștii');
    },

    /* ---------- telefonul ---------- */

    randJucator: function (s, id, ctx) {
      var v = s.cuvant !== undefined ? s : CP.jocuri.fazan.vedere(s, id);

      if (v.amIesit) return ui.asteptare('Ai ieșit din joc', 'Ai completat FAZAN. Rămâi la masă și comentează.');

      if (v.etapa === 'gata') return ui.asteptare('Gata', 'Vezi rezultatul pe ecranul mare.');

      if (v.etapa === 'vot') {
        var p = v.propunere;
        if (p.id === id) {
          return ui.card('<div class="mare-central"><div style="font-size:3rem" class="puls">⚖️</div>' +
            '<h2>„' + u.esc(p.cuvant) + '”</h2>' +
            '<p class="slab">Nu e în dicționarul jocului. Votează gașca dacă există.</p></div>');
        }
        if (v.amVotat) return ui.asteptare('Vot trimis', 'Așteptăm restul mesei.');

        return ui.card(
          '<div class="card-titlu">există cuvântul ăsta?</div>' +
          '<div class="mare-central"><div style="font-size:2.2rem" class="gros">' + u.esc(p.cuvant) + '</div>' +
          '<p class="slab mic">propus de ' + u.esc(ctx.nume ? ctx.nume(p.id) : '') + '</p></div>' +
          (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:12px"></div>' : '') +
          '<div class="randbtn"><button class="btn btn-verde btn-bloc" data-act="vot-da">Da, există</button></div>' +
          '<div class="randbtn" style="margin-top:10px"><button class="btn btn-secundar btn-bloc" data-act="vot-nu">Nu, inventat</button></div>'
        );
      }

      // etapa 'rand'
      if (!v.eRandulMeu) {
        return ui.card('<div class="mare-central">' +
          '<div style="font-size:2.6rem">🪶</div>' +
          '<h3>E rândul lui ' + u.esc(ctx.nume ? ctx.nume(v.laRand) : '…') + '</h3>' +
          (v.prefix ? '<p class="slab">următorul cuvânt începe cu <span class="gros">' + u.esc(v.prefix.toUpperCase()) + '</span></p>' : '') +
          '<p class="slab mic">Literele tale: ' + v.cuvant.slice(0, v.litere[id] || 0) + (v.litere[id] ? '' : '— curat') + '</p>' +
          '</div>');
      }

      return ui.card(
        '<div class="card-titlu">e rândul tău</div>' +
        (v.prefix
          ? '<div class="mare-central" style="padding:14px"><p class="slab mic">începe cu</p>' +
            '<div style="font-size:3rem;font-weight:900;color:var(--auriu)">' + u.esc(v.prefix.toUpperCase()) + '</div></div>'
          : '<p class="slab centrat">Lanț nou — zi orice cuvânt de cel puțin ' + v.minLitere + ' litere.</p>') +
        (v.ramas != null ? ui.cronometru(v.ramas, v.total) + '<div style="height:12px"></div>' : '') +
        (v.eroare ? '<p class="pastila rosu" style="margin-bottom:10px">' + u.esc(v.eroare) + '</p>' : '') +
        '<input class="camp" data-pastreaza="fazan" data-trimite="zi" autocapitalize="off" autocomplete="off" ' +
        'spellcheck="false" placeholder="' + (v.prefix ? u.esc(v.prefix) + '…' : 'cuvântul tău') + '">' +
        '<div class="randbtn" style="margin-top:12px"><button class="btn btn-primar btn-bloc" data-act="zi">Zic!</button></div>' +
        '<div class="randbtn" style="margin-top:10px"><button class="btn btn-fantoma btn-bloc" data-act="nu-pot">Nu pot continua</button></div>'
      );
    },

    actiuniJucator: {
      zi: function () { return { tip: 'zi', text: CP.ui.valoarea('fazan') }; },
      'nu-pot': function () { return { tip: 'nu-pot' }; },
      'vot-da': function () { return { tip: 'vot', da: true }; },
      'vot-nu': function () { return { tip: 'vot', da: false }; }
    },

    campuri: ['fazan']
  };
})();
