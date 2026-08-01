/* ============================================================
   Gașca — randare și componente de interfață

   Ecranele sunt simple șiruri de HTML. Se re-randează des (jocurile
   au cronometre care bat o dată pe secundă), așa că:

     * nu re-scriem DOM-ul dacă HTML-ul e identic;
     * salvăm și punem la loc conținutul câmpurilor marcate cu
       data-pastreaza, plus focusul și poziția cursorului — altfel
       jucătorului i-ar dispărea textul în timp ce scrie;
     * evenimentele merg prin delegare pe #app, deci nu se pierd.
   ============================================================ */

CP.ui = (function () {
  'use strict';

  var esc = CP.util.esc;
  var radacina = null;
  var ultimHtml = null;
  var actiuni = {};

  function app() {
    if (!radacina) radacina = document.getElementById('app');
    return radacina;
  }

  /* ---------- delegarea evenimentelor ---------- */

  function porneste() {
    var el = app();

    el.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-act]');
      if (!t || t.disabled) return;
      // butonul de submit dintr-un formular urcă până la <form data-act>;
      // pe acela îl tratează handlerul de submit, altfel acțiunea ar pleca de două ori
      if (t.tagName === 'FORM') return;
      var fn = actiuni[t.getAttribute('data-act')];
      if (!fn) return;
      ev.preventDefault();
      fn(t.getAttribute('data-val'), t);
    });

    // Enter în câmpurile marcate cu data-trimite declanșează acțiunea numită
    el.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' || ev.shiftKey) return;
      var t = ev.target;
      if (!t.matches || !t.matches('[data-trimite]')) return;
      var fn = actiuni[t.getAttribute('data-trimite')];
      if (!fn) return;
      ev.preventDefault();
      fn(t.value, t);
    });

    // câmpurile marcate cu data-sincron își trimit conținutul din mers, ca să
    // nu se piardă ce a scris jucătorul dacă expiră cronometrul
    var ceasSincron = null;
    el.addEventListener('input', function (ev) {
      var t = ev.target;
      if (!t.matches || !t.matches('[data-sincron]')) return;
      var nume = t.getAttribute('data-sincron');
      clearTimeout(ceasSincron);
      ceasSincron = setTimeout(function () {
        var fn = actiuni[nume];
        if (fn) fn(null, t);
      }, 500);
    });

    el.addEventListener('submit', function (ev) {
      var f = ev.target.closest('form[data-act]');
      if (!f) return;
      ev.preventDefault();
      var fn = actiuni[f.getAttribute('data-act')];
      if (fn) fn(null, f);
    });
  }

  /* ---------- randarea ---------- */

  function starePastrata() {
    var el = app();
    var val = {};
    el.querySelectorAll('[data-pastreaza]').forEach(function (c) {
      val[c.getAttribute('data-pastreaza')] = c.value;
    });
    var activ = document.activeElement;
    var cheieFocus = activ && activ.getAttribute && activ.getAttribute('data-pastreaza');
    return {
      valori: val,
      focus: cheieFocus || null,
      start: cheieFocus ? activ.selectionStart : null,
      end: cheieFocus ? activ.selectionEnd : null
    };
  }

  function restaureaza(stare) {
    var el = app();
    el.querySelectorAll('[data-pastreaza]').forEach(function (c) {
      var cheie = c.getAttribute('data-pastreaza');
      if (Object.prototype.hasOwnProperty.call(stare.valori, cheie)) c.value = stare.valori[cheie];
    });
    if (stare.focus) {
      var t = el.querySelector('[data-pastreaza="' + stare.focus + '"]');
      if (t) {
        t.focus();
        try { t.setSelectionRange(stare.start, stare.end); } catch (e) { /* input fără selecție */ }
      }
    }
  }

  var ultimaCheie = null;

  /**
   * randeaza(html, handlers, cheieEcran)
   *
   * handlers: { numeActiune: function(valoare, element) {} }
   *
   * cheieEcran identifică ecranul logic (joc + etapă + rundă). Cât timp nu se
   * schimbă, ce a scris jucătorul în câmpuri supraviețuiește re-randărilor.
   * Când se schimbă — rundă nouă, altă etapă — câmpurile pornesc goale, ca să
   * nu rămână răspunsul de la runda trecută.
   */
  function randeaza(html, handlers, cheieEcran) {
    actiuni = handlers || {};
    if (html === ultimHtml) return;

    var acelasiEcran = cheieEcran === undefined || cheieEcran === ultimaCheie;
    var pastrat = acelasiEcran ? starePastrata() : null;

    ultimHtml = html;
    ultimaCheie = cheieEcran;
    app().innerHTML = html;
    if (pastrat) restaureaza(pastrat);
  }

  /** Forțează o re-randare completă (folosit la schimbarea de ecran). */
  function reseteaza() {
    ultimHtml = null;
    ultimaCheie = null;
  }

  /** Valoarea curentă a unui câmp păstrat. */
  function valoarea(cheie) {
    var c = app().querySelector('[data-pastreaza="' + cheie + '"]');
    return c ? c.value : '';
  }

  function goleste(cheie) {
    var c = app().querySelector('[data-pastreaza="' + cheie + '"]');
    if (c) c.value = '';
  }

  /** Toate câmpurile păstrate al căror nume începe cu prefixul dat. */
  function valoriCuPrefix(prefix) {
    var out = {};
    app().querySelectorAll('[data-pastreaza^="' + prefix + '"]').forEach(function (c) {
      out[c.getAttribute('data-pastreaza').slice(prefix.length)] = c.value;
    });
    return out;
  }

  /* ---------- toast ---------- */

  var ceasToast = null;
  function toast(text, ms) {
    var t = document.getElementById('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(ceasToast);
    ceasToast = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }

  /* ---------- componente ---------- */

  function avatar(jucator, mare) {
    return '<span class="avatar' + (mare ? ' mare' : '') + '">' + esc(jucator.avatar) + '</span>';
  }

  function pastilaJucator(j, optiuni) {
    optiuni = optiuni || {};
    var clase = ['jucator'];
    if (optiuni.gata) clase.push('gata');
    if (j.conectat === false) clase.push('plecat');
    return '<div class="' + clase.join(' ') + '">' +
      avatar(j) +
      '<span>' + esc(j.nume) + '</span>' +
      (optiuni.scor ? '<span class="scor">' + j.scor + '</span>' : '') +
      (optiuni.eticheta ? ' <span class="pastila">' + esc(optiuni.eticheta) + '</span>' : '') +
      '</div>';
  }

  /**
   * Lista de jucători. `gata` e o listă de id-uri evidențiate cu verde.
   */
  function listaJucatori(jucatori, optiuni) {
    optiuni = optiuni || {};
    var gata = optiuni.gata || [];
    return '<div class="jucatori">' + jucatori.map(function (j) {
      return pastilaJucator(j, { gata: gata.indexOf(j.id) !== -1, scor: optiuni.scor });
    }).join('') + '</div>';
  }

  function cronometru(ramas, total, eticheta) {
    var proc = total > 0 ? CP.util.limiteaza((ramas / total) * 100, 0, 100) : 0;
    var urgent = ramas <= 5;
    return '<div class="cronometru">' +
      '<span>' + (eticheta ? esc(eticheta) + ' ' : '') + '⏱ ' + Math.max(0, Math.ceil(ramas)) + 's</span>' +
      '<span class="bara' + (urgent ? ' urgent' : '') + '"><i style="width:' + proc + '%"></i></span>' +
      '</div>';
  }

  /**
   * Clasament ordonat descrescător. `delta` = puncte câștigate în runda curentă.
   */
  function clasament(jucatori, delta) {
    var medalii = ['🥇', '🥈', '🥉'];
    var sortati = jucatori.slice().sort(function (a, b) { return b.scor - a.scor; });
    return '<ol class="clasament">' + sortati.map(function (j, i) {
      var d = delta && delta[j.id];
      return '<li class="apare" style="animation-delay:' + (i * 60) + 'ms">' +
        '<span class="loc">' + (medalii[i] || (i + 1) + '.') + '</span>' +
        avatar(j) +
        '<span class="nume">' + esc(j.nume) + '</span>' +
        (d ? '<span class="delta">+' + d + '</span>' : '') +
        '<span class="pct">' + j.scor + '</span>' +
        '</li>';
    }).join('') + '</ol>';
  }

  /**
   * Grilă de variante de răspuns.
   * optiuni: { act, alesa, corecta, dezactivat, litere }
   */
  function variante(lista, optiuni) {
    optiuni = optiuni || {};
    var abc = 'ABCDEFGH';
    return '<div class="variante">' + lista.map(function (v, i) {
      var val = v.val != null ? v.val : i;
      var clase = ['varianta'];
      if (optiuni.corecta != null) {
        if (String(val) === String(optiuni.corecta)) clase.push('corecta');
        else if (String(val) === String(optiuni.alesa)) clase.push('gresita');
      } else if (String(val) === String(optiuni.alesa)) {
        clase.push('aleasa');
      }
      var dezactivat = optiuni.dezactivat || optiuni.corecta != null;
      return '<button class="' + clase.join(' ') + '"' +
        ' data-act="' + esc(optiuni.act || 'alege') + '" data-val="' + esc(val) + '"' +
        (dezactivat ? ' disabled' : '') + '>' +
        (optiuni.litere === false ? '' : '<span class="litera">' + abc.charAt(i) + '</span>') +
        '<span>' + esc(v.text != null ? v.text : v) + '</span>' +
        (v.sufix ? '<span class="slab mic">' + esc(v.sufix) + '</span>' : '') +
        '</button>';
    }).join('') + '</div>';
  }

  function baraSus(titlu, dreapta) {
    return '<div class="bara-sus">' +
      '<span class="titlu">' + esc(titlu) + '</span>' +
      '<span class="spatiu"></span>' +
      (dreapta || '') +
      '</div>';
  }

  function card(continut, titlu, clase) {
    return '<div class="card ' + (clase || '') + '">' +
      (titlu ? '<div class="card-titlu">' + esc(titlu) + '</div>' : '') +
      continut + '</div>';
  }

  /** Ecran de așteptare pentru telefonul jucătorului. */
  function asteptare(titlu, subtitlu) {
    return card(
      '<div class="mare-central">' +
      '<div style="font-size:3rem" class="puls">⏳</div>' +
      '<h2>' + esc(titlu) + '</h2>' +
      (subtitlu ? '<p class="slab">' + esc(subtitlu) + '</p>' : '') +
      '</div>'
    );
  }

  return {
    porneste: porneste,
    randeaza: randeaza,
    reseteaza: reseteaza,
    valoarea: valoarea,
    valoriCuPrefix: valoriCuPrefix,
    goleste: goleste,
    toast: toast,
    avatar: avatar,
    pastilaJucator: pastilaJucator,
    listaJucatori: listaJucatori,
    cronometru: cronometru,
    clasament: clasament,
    variante: variante,
    baraSus: baraSus,
    card: card,
    asteptare: asteptare
  };
})();
