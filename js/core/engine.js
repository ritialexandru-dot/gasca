/* ============================================================
   Gașca — motorul de joc (rulează pe dispozitivul-gazdă)

   Motorul deține adevărul: lista de jucători, scorurile, starea jocului
   curent. Telefoanele nu fac decât să trimită acțiuni și să deseneze ce
   primesc.

   Un modul de joc arată așa:

     {
       id, nume, emoji, descriere, origine, minJucatori, maxJucatori, durata,
       init(ctx)                       -> starea inițială
       actiune(stare, idJucator, a, ctx)
       actiuneGazda(stare, a, ctx)     -> opțional
       tic(stare, ctx)                 -> o dată pe secundă
       asteaptaDupa(stare, ctx)        -> [id-uri care mai au de acționat]
       randHost(stare, ctx)            -> HTML pentru ecranul mare
       randJucator(stare, id, ctx)     -> HTML pentru telefon
       vedere(stare, id)               -> opțional: starea curățată de secrete
       terminat(stare)                 -> bool
     }
   ============================================================ */

CP.Motor = (function () {
  'use strict';

  var u = CP.util;

  function Motor(optiuni) {
    this.mod = optiuni.mod;                 // 'local' | 'canal' | 'ws' | 'public'
    this.cod = optiuni.cod || u.codCamera(optiuni.mod === 'public' ? 6 : 4);
    this.laSchimbare = optiuni.laSchimbare || function () {};
    this.laEroare = optiuni.laEroare || function () {};

    this.faza = 'lobby';                    // lobby | alegere | joc | final
    this.jucatori = [];
    this.joc = null;
    this.stare = null;
    this.conexiuni = {};                    // idConexiune -> idJucator

    this.local = { tinta: null, confirmat: false };

    this.gazda = null;
    this.ceas = null;
  }

  /* ---------- pornire / oprire ---------- */

  Motor.prototype.porneste = function () {
    var self = this;

    if (this.mod !== 'local') {
      this.gazda = CP.net.gazduieste({
        mod: this.mod,
        cod: this.cod,
        laConectare: function (idCon, info) { self.conecteazaJucator(idCon, info); },
        laMesaj: function (idCon, msg) { self.mesajDeLaJucator(idCon, msg); },
        laDeconectare: function (idCon) { self.deconecteazaJucator(idCon); },
        laEroare: function (t) { self.laEroare(t); }
      });
    }

    this.ceas = setInterval(function () { self.bate(); }, 1000);
    this.laSchimbare();
  };

  Motor.prototype.opreste = function () {
    clearInterval(this.ceas);
    if (this.gazda) this.gazda.inchide();
    this.gazda = null;
  };

  /* ---------- jucători ---------- */

  Motor.prototype.gaseste = function (id) {
    for (var i = 0; i < this.jucatori.length; i++) if (this.jucatori[i].id === id) return this.jucatori[i];
    return null;
  };

  Motor.prototype.activi = function () {
    return this.jucatori.filter(function (j) { return j.conectat; });
  };

  Motor.prototype.numeLiber = function (nume) {
    var curat = String(nume || '').trim().slice(0, 14) || 'Anonim';
    var luate = this.jucatori.map(function (j) { return j.nume.toLowerCase(); });
    if (luate.indexOf(curat.toLowerCase()) === -1) return curat;
    var n = 2;
    while (luate.indexOf((curat + ' ' + n).toLowerCase()) !== -1) n++;
    return curat + ' ' + n;
  };

  /** Adaugă un jucător. Folosit și în modul local (fără conexiune). */
  Motor.prototype.adaugaJucator = function (nume, avatar) {
    if (this.jucatori.length >= 12) return null;
    var folosite = this.jucatori.map(function (j) { return j.avatar; });
    var j = {
      id: u.uid('j'),
      nume: this.numeLiber(nume),
      avatar: avatar || u.avatarLiber(folosite),
      scor: 0,
      conectat: true
    };
    this.jucatori.push(j);
    this.schimbat();
    return j;
  };

  Motor.prototype.scoateJucator = function (id) {
    this.jucatori = this.jucatori.filter(function (j) { return j.id !== id; });
    Object.keys(this.conexiuni).forEach(function (c) {
      if (this.conexiuni[c] === id) delete this.conexiuni[c];
    }, this);
    this.schimbat();
  };

  Motor.prototype.conecteazaJucator = function (idCon, info) {
    if (this.faza !== 'lobby' && this.faza !== 'final') {
      // reintrare în timpul jocului: acceptăm doar dacă numele e cunoscut
      var vechi = this.jucatori.filter(function (j) {
        return u.norm(j.nume) === u.norm(info.nume);
      })[0];
      if (vechi) {
        vechi.conectat = true;
        this.conexiuni[idCon] = vechi.id;
        this.gazda.catre(idCon, { tip: 'esti', id: vechi.id });
        this.schimbat();
        return;
      }
      this.gazda.catre(idCon, { tip: 'respins', motiv: 'Jocul a început deja. Așteaptă runda următoare.' });
      return;
    }

    var j = this.adaugaJucator(info.nume, info.avatar);
    if (!j) {
      this.gazda.catre(idCon, { tip: 'respins', motiv: 'Camera e plină (maximum 12 jucători).' });
      return;
    }
    this.conexiuni[idCon] = j.id;
    this.gazda.catre(idCon, { tip: 'esti', id: j.id });
    CP.ui.toast(j.nume + ' a intrat în joc');
    this.schimbat();
  };

  Motor.prototype.deconecteazaJucator = function (idCon) {
    var id = this.conexiuni[idCon];
    if (!id) return;
    delete this.conexiuni[idCon];
    var j = this.gaseste(id);
    if (!j) return;
    if (this.faza === 'lobby') this.scoateJucator(id);
    else { j.conectat = false; this.schimbat(); }
  };

  Motor.prototype.mesajDeLaJucator = function (idCon, msg) {
    var id = this.conexiuni[idCon];
    if (!id) return;
    if (msg.tip === 'actiune') this.actiune(id, msg.a);
  };

  /* ---------- contextul dat jocurilor ---------- */

  Motor.prototype.ctx = function () {
    var self = this;
    return {
      local: this.mod === 'local',
      jucatori: this.activi(),
      toti: this.jucatori,
      jucator: function (id) { return self.gaseste(id); },
      nume: function (id) { var j = self.gaseste(id); return j ? j.nume : '?'; },
      adaugaPuncte: function (id, n) {
        var j = self.gaseste(id);
        if (j) j.scor += n;
      },
      /** Pornește cronometrul rundei. În modul local nu există timp limită. */
      porneste: function (stare, secunde) {
        if (self.mod === 'local') { stare.pana = null; stare.total = null; stare.ramas = null; return; }
        stare.total = secunde;
        stare.pana = Date.now() + secunde * 1000;
        stare.ramas = secunde;
      },
      opreste: function (stare) { stare.pana = null; stare.total = null; stare.ramas = null; },
      ui: CP.ui,
      u: u
    };
  };

  /* ---------- ciclul de joc ---------- */

  Motor.prototype.alegeJoc = function (jocId) {
    var joc = CP.jocuri[jocId];
    if (!joc) return;
    var activi = this.activi();
    if (activi.length < joc.minJucatori) {
      CP.ui.toast('„' + joc.nume + '” are nevoie de cel puțin ' + u.nrJucatori(joc.minJucatori) + '.');
      return;
    }
    this.joc = joc;
    this.stare = joc.init(this.ctx());
    this.faza = 'joc';
    this.local.tinta = null;
    this.local.confirmat = false;
    this.actualizeazaLocal();   // altfel tabla ar clipi o secundă înaintea porții
    this.schimbat();
  };

  Motor.prototype.actiune = function (idJucator, a) {
    if (this.faza !== 'joc' || !this.joc) return;
    var j = this.gaseste(idJucator);
    if (!j) return;
    this.joc.actiune(this.stare, idJucator, a, this.ctx());
    this.dupaJoc();
  };

  Motor.prototype.actiuneGazda = function (a) {
    if (this.faza !== 'joc' || !this.joc || !this.joc.actiuneGazda) return;
    this.joc.actiuneGazda(this.stare, a, this.ctx());
    this.dupaJoc();
  };

  Motor.prototype.dupaJoc = function () {
    if (this.joc.terminat(this.stare)) {
      this.faza = 'final';
      this.stare = null;
      this.joc = null;
    }
    this.actualizeazaLocal();
    this.schimbat();
  };

  Motor.prototype.bate = function () {
    if (this.faza === 'joc' && this.joc) {
      if (this.stare.pana) {
        this.stare.ramas = Math.max(0, Math.ceil((this.stare.pana - Date.now()) / 1000));
      }
      if (this.joc.tic) this.joc.tic(this.stare, this.ctx());
      if (this.joc.terminat(this.stare)) {
        this.faza = 'final';
        this.stare = null;
        this.joc = null;
      }
    }
    this.actualizeazaLocal();
    this.schimbat();
  };

  Motor.prototype.inapoiLaLobby = function () {
    this.faza = 'alegere';
    this.joc = null;
    this.stare = null;
    this.local.tinta = null;
    this.local.confirmat = false;
    this.schimbat();
  };

  Motor.prototype.jocNou = function () {
    this.jucatori.forEach(function (j) { j.scor = 0; });
    this.inapoiLaLobby();
  };

  /* ---------- modul „un singur dispozitiv” ---------- */

  Motor.prototype.asteapta = function () {
    if (this.faza !== 'joc' || !this.joc || !this.joc.asteaptaDupa) return [];
    var self = this;
    return (this.joc.asteaptaDupa(this.stare, this.ctx()) || []).filter(function (id) {
      var j = self.gaseste(id);
      return !!j && j.conectat;
    });
  };

  Motor.prototype.actualizeazaLocal = function () {
    if (this.mod !== 'local') return;
    var lista = this.asteapta();
    if (!lista.length) { this.local.tinta = null; this.local.confirmat = false; return; }
    if (lista.indexOf(this.local.tinta) === -1) {
      this.local.tinta = lista[0];
      this.local.confirmat = false;
    }
  };

  /**
   * Ce trebuie desenat acum pe singurul ecran disponibil:
   *   { tip: 'gazda' }                       — tabla de joc
   *   { tip: 'poarta', jucator }             — „dă dispozitivul lui X”
   *   { tip: 'jucator', id }                 — ecranul privat al lui X
   */
  Motor.prototype.ecranLocal = function () {
    if (this.mod !== 'local' || !this.local.tinta) return { tip: 'gazda' };
    if (!this.local.confirmat) return { tip: 'poarta', jucator: this.gaseste(this.local.tinta) };
    return { tip: 'jucator', id: this.local.tinta };
  };

  Motor.prototype.confirmaLocal = function () {
    this.local.confirmat = true;
    this.schimbat();
  };

  /* ---------- difuzare către telefoane ---------- */

  Motor.prototype.instantaneu = function (idJucator) {
    var s = null;
    if (this.stare) {
      s = this.joc.vedere ? this.joc.vedere(this.stare, idJucator) : this.stare;
    }
    return {
      tip: 'stare',
      faza: this.faza,
      cod: this.cod,
      jocId: this.joc ? this.joc.id : null,
      jucatori: this.jucatori,
      asteapta: this.asteapta(),
      s: s
    };
  };

  Motor.prototype.difuzeaza = function () {
    if (!this.gazda) return;
    var self = this;
    // fiecare telefon primește doar ce are voie să vadă
    Object.keys(this.conexiuni).forEach(function (idCon) {
      self.gazda.catre(idCon, self.instantaneu(self.conexiuni[idCon]));
    });
  };

  Motor.prototype.schimbat = function () {
    this.difuzeaza();
    this.laSchimbare();
  };

  return Motor;
})();
