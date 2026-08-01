/* Gașca — utilitare generale */
window.CP = window.CP || {};

CP.util = (function () {
  'use strict';

  var HARTA_DIACRITICE = {
    'ă': 'a', 'â': 'a', 'î': 'i', 'ș': 's', 'ş': 's', 'ț': 't', 'ţ': 't',
    'Ă': 'A', 'Â': 'A', 'Î': 'I', 'Ș': 'S', 'Ş': 'S', 'Ț': 'T', 'Ţ': 'T',
    'á': 'a', 'à': 'a', 'é': 'e', 'è': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ü': 'u', 'ö': 'o'
  };

  /** Scoate diacriticele românești (și câteva străine uzuale). */
  function faraDiacritice(s) {
    return String(s == null ? '' : s).replace(/[ăâîșşțţĂÂÎȘŞȚŢáàéèíóúüö]/g, function (c) {
      return HARTA_DIACRITICE[c] || c;
    });
  }

  /**
   * Formă canonică pentru comparat răspunsuri: fără diacritice, litere mici,
   * fără punctuație, spații normalizate.
   */
  function norm(s) {
    return faraDiacritice(s)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Ca `norm`, dar scoate și spațiile — pentru cuvinte simple. */
  function normCuvant(s) {
    return norm(s).replace(/\s+/g, '');
  }

  /** Distanța Levenshtein, folosită la potrivirea aproximativă. */
  function distanta(a, b) {
    a = String(a); b = String(b);
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;

    var rand = [], i, j;
    for (j = 0; j <= b.length; j++) rand[j] = j;

    for (i = 1; i <= a.length; i++) {
      var prec = rand[0];
      rand[0] = i;
      for (j = 1; j <= b.length; j++) {
        var temp = rand[j];
        rand[j] = Math.min(
          rand[j] + 1,          // ștergere
          rand[j - 1] + 1,      // inserare
          prec + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)
        );
        prec = temp;
      }
    }
    return rand[b.length];
  }

  /**
   * Două texte sunt „practic la fel”? Toleranța crește cu lungimea,
   * ca să iertăm greșelile de tastare fără să acceptăm orice.
   */
  function cvasiEgale(a, b) {
    var x = norm(a), y = norm(b);
    if (!x || !y) return false;
    if (x === y) return true;
    var lung = Math.max(x.length, y.length);
    var tolerata = lung <= 4 ? 0 : lung <= 8 ? 1 : lung <= 14 ? 2 : 3;
    return distanta(x, y) <= tolerata;
  }

  /** Amestecă o copie a listei (Fisher–Yates). */
  function amesteca(lista) {
    var a = lista.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function alege(lista) {
    return lista[Math.floor(Math.random() * lista.length)];
  }

  /** n elemente distincte, la întâmplare. */
  function alegeN(lista, n) {
    return amesteca(lista).slice(0, n);
  }

  var LITERE_COD = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // fără I și O, se confundă cu 1 și 0

  /**
   * Cod de cameră. Patru litere ajung în rețeaua locală; pe un broker public
   * folosim șase, ca să nu pice cineva peste camera voastră din întâmplare.
   */
  function codCamera(lungime) {
    var c = '';
    for (var i = 0; i < (lungime || 4); i++) {
      c += LITERE_COD.charAt(Math.floor(Math.random() * LITERE_COD.length));
    }
    return c;
  }

  var contorId = 0;
  function uid(prefix) {
    contorId++;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + contorId;
  }

  /** Escapare HTML — tot ce vine de la jucători trece pe aici. */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  var AVATARE = [
    '🦊', '🐼', '🐸', '🦄', '🐙', '🦁', '🐧', '🐨', '🦉', '🐯',
    '🦖', '🐝', '🦋', '🐬', '🦔', '🐢', '🦩', '🐻', '🦇', '🐴',
    '🍕', '🌮', '🍩', '🥑', '🌶️', '🍉'
  ];

  /** Un avatar liber, ca să nu apară doi vulpoi în aceeași cameră. */
  function avatarLiber(folosite) {
    var libere = AVATARE.filter(function (a) { return folosite.indexOf(a) === -1; });
    return libere.length ? alege(libere) : alege(AVATARE);
  }

  /** „3 jucători” / „un jucător” */
  function nrJucatori(n) {
    return n === 1 ? 'un jucător' : n + ' jucători';
  }

  /** „2 puncte” / „un punct” */
  function puncte(n) {
    return n === 1 ? '1 punct' : n + ' puncte';
  }

  /** Listă în română: „a, b și c” */
  function enumera(lista) {
    if (!lista.length) return '';
    if (lista.length === 1) return lista[0];
    return lista.slice(0, -1).join(', ') + ' și ' + lista[lista.length - 1];
  }

  /** Împarte un text lung într-o listă de cuvinte curate. */
  function cuvinteDin(text) {
    return String(text).split(/\s+/).map(function (c) { return c.trim(); }).filter(Boolean);
  }

  function limiteaza(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  /** Copie adâncă simplă (doar JSON — suficient pentru stările jocurilor). */
  function clona(o) {
    return JSON.parse(JSON.stringify(o));
  }

  return {
    faraDiacritice: faraDiacritice,
    norm: norm,
    normCuvant: normCuvant,
    distanta: distanta,
    cvasiEgale: cvasiEgale,
    amesteca: amesteca,
    alege: alege,
    alegeN: alegeN,
    codCamera: codCamera,
    uid: uid,
    esc: esc,
    AVATARE: AVATARE,
    avatarLiber: avatarLiber,
    nrJucatori: nrJucatori,
    puncte: puncte,
    enumera: enumera,
    cuvinteDin: cuvinteDin,
    limiteaza: limiteaza,
    clona: clona
  };
})();
