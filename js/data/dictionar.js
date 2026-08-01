/* ============================================================
   Gașca — dicționar de cuvinte românești pentru Fazan
   ------------------------------------------------------------
   Cuvintele sunt scrise FĂRĂ diacritice, cu litere mici: exact forma
   în care ajung după CP.util.normCuvant(). „șarpe” se caută ca „sarpe”.

   Lista e mare cât să acopere jocul, dar nu e un dicționar complet al
   limbii române — și nici nu are cum să fie. De aceea Fazan nu respinge
   niciodată singur un cuvânt: dacă nu-l găsește aici, îl trimite la
   votul celorlalți jucători. Dicționarul doar scutește masa de voturi
   pentru cuvintele evidente.
   ============================================================ */
CP.date = CP.date || {};

CP.date.dictionar = (function () {
  'use strict';

  var brut = [

    /* A */
    'abac abajur abis abonat absolut abur abanos academie acar acasa accent acces acid acolo acoperis',
    'acru acordeon actor actiune acum acvariu adapost adevar adanc adiere adresa adult adunare aer',
    'afara afacere afis afin aflat agenda agent ager agrafa agricol ajun ajutor alarma alb albina albastru',
    'alee alergare alfabet aliment alintat alt altar aluat alun aluna album amanunt amar ametit amiaza',
    'amic amintire ampula analiza ananas ancora anexa angajat animal anin anotimp anunt apa apar aparat',
    'apartament apel apus arac aragaz arbore arc arcus argint arici arin aripa armata aroma arsura artist',
    'arhiva arunca asfalt ascutit asemenea asezare aspru astru atac ateu atelier atent atlas atlet atom',
    'august aur auriu autobuz auz aval avans avere avion avocat azi azil azur',

    /* B */
    'bacsis bagaj bal balcon balena balon banca banda bani bar barza basm baston bat batista bazin',
    'bec beci belsug berbec bere bezna biblioteca bicicleta bijuterie bilet bine biroul birou biserica',
    'bivol bland blana bloc bluza boaba bocanci bogat boi bolta bomba borcan bostan bou brad branza',
    'brat brau breton bronz brotac bruma brutar bucata bucurie bufnita bujor bulgare bumbac bunic',
    'burete busola butoi buton buzunar',

    /* C */
    'cabana cadou cafea caiet cais cal calator calcul camera camion cana canapea cantec cap capac',
    'capra caramida carte cartof casa castel castravete catel cauciuc caz cazan ceai ceapa ceara ceas',
    'ceata cenusa cerb cerc cerneala cetate cheie chelner chibrit chifla chimie chip chitara ciocan',
    'ciorap cifra cimitir cinema cinste cireasa ciuperca cizma cladire clanta clasa clima clopot coada',
    'cocos cofetarie colac colind colt comoara concert copac copil corabie corn cort cos costum covor',
    'crab creanga creion cresa creta crin cristal cruce cub cuc cuib culoare cumparatura cuptor curcubeu',
    'curte cutie cuvant',

    /* D */
    'dafin dala dans dar dascal data deal deces decor deget deschis desen desert dezvoltare dictionar',
    'dimineata dinte diploma directie disc discurs doctor domn dop dor dorinta dosar dovada dovleac',
    'drag drapel drept drum dud dulap dulceata dulce duminica dus',

    /* E */
    'echilibru echipa ecou economie ecran editura educatie efect efort egal elefant electric element',
    'elev elice emisiune emotie energie enorm episod epoca eroare erou esarfa escala eseu est estrada',
    'etaj etapa eticheta etern etnie eveniment evantai evolutie examen excursie exemplu exercitiu',
    'explozie expozitie',

    /* F */
    'fabrica fabula fag familie far farfurie fasole fata fauna favoare fereastra feribot ferma fermoar',
    'fes ficat fier fiara figura film fir fisa fiu fizica flacara flaut floare flota foaie foarfeca foc',
    'forma fotbal fotograf fotoliu frana frate frica frig frizer frunza frumos fulger fum fund funie',
    'furca furnica fusta',

    /* G */
    'gaina galben galerie gara gard gaura gaz gazon geam geanta gem general genunchi ger gheata ghid',
    'ghinda ghiozdan ghiveci gimnastica girafa glas glob gluma gogoasa gol goana gospodarie gradina',
    'grau greier gresie grija grota grup gunoi gura guler gutuie',

    /* H */
    'haina halat hamac hambar hamster harta hartie hectar hipopotam hol hora horn hotar hotel hrana huma',

    /* I */
    'iahnie iapa iarba iarna iaurt iaz icoana ideal idee ied iedera ieftin ienupar iepure ieri iesire',
    'iesle iglu iluzie ilustratie imagine imn important inel index inginer inima insula instrument',
    'interior invitatie iris ironie istet istorie itinerar iubire iute izolare izvor',

    /* J */
    'jale jandarm jar jeleu jilt joc joi jos jucarie judet jumatate junghi jurnal',

    /* L */
    'labirint lac lacat lada lalea lampa lant lanterna lapte laptop larg lauda leac leagan lectie lege',
    'legume lemn leu levantica libelula liber licurici lift limba linie lipici lista litera loc locuinta',
    'logica lopata lot luciu lucru luna lumina luntre lup lupta',

    /* M */
    'mac magazin maidan malai mama mana mar marar mare masa masina matura meci medic melc memorie',
    'meniu mesaj metal metru miel miere miez minge minte minut miracol mireasa mister moara moda molid',
    'moment moneda monument morcov motor munca munte murmur musafir mustata muzeu muzica',

    /* N */
    'nada nap nas nastur natura navigatie nea neam nectar negru nepot nervi nisip nivel nod noapte nor',
    'nord nota noroc nuc nuca nufar numar nunta',

    /* O */
    'oaie oala oaspete obicei obiect obraz ocean ochelari ochi ocol odaie odihna oferta ofiter oglinda',
    'ogor olar olimpiada olog oltean om omida omleta ondulat onest onix onoare opera opinca oprire',
    'optimism ora oras orez orb organ orizont ornament os osie ospat ostrov otel otrava ou oval ovaz ozon',

    /* P */
    'pace padure pahar paine palarie palma pana pantof papuc parc pasare pasta pat pauza penar pensula',
    'pepene pere perdea perete peron pescar pestera peste piata piatra picior pictura piept pilot pin',
    'pisica pistol pix plaja plan planta plapuma plic ploaie plop plug pod podea poem poet poarta politie',
    'pom pompier popas porumb post povestire prag praf prajitura prieten primavara profesor proiect',
    'prosop prun pui pulover pumn punct punte putere puf',

    /* R */
    'rac racheta radio rama ramura rana rang rasarit rata rece recolta record rege regina registru regula',
    'relatie remorca renume reper repede reptila respect retea reteta revista rezultat rid ridiche rigla',
    'rima ritm robot rochie roi roman romb rond rosu roata rufa rug ruina rulou rumen rupt rustic rubin',

    /* S (inclusiv cuvintele cu Ș) */
    'sac saltea sala salata sanatate sanie sapun sare sarma sat sarpe sapca sapte sase scara scaun scoala',
    'scrisoare sculptura scump scut seara secol sectie semafor semineu semn ser serviciu sertar sete',
    'sifon sigur silueta simbol sirop sistem sita slab slujba smarald smochina snop snur soarece soare',
    'soba socoteala sofer somn sonda sora sos sosea spanac spatiu spital sport sprancene stampila stea',
    'steag stejar stilou stire stofa strada strand strugure student suc sud suflet sulita sunet supa',
    'surpriza surub sus suvoi',

    /* T (inclusiv cuvintele cu Ț) */
    'tabara tabla tablou talpa tanc tantar tara tare tarm tata tavan taxa teatru teava tei tel telefon',
    'televizor tema temperatura teren tesut test text tigru tigara timbru timp tinerete tinta tipar tipat',
    'titlu toamna toba tobogan tocana topor tort total trandafir tramvai treaba tren trotuar trunchi trup',
    'tub tuf tuica tunel tuns turist turn turta',

    /* U */
    'ulcior ulei uliu ultim umar umbra umor unchi unda unghie universitate unt urcus ureche urgent urna',
    'urs urzica usa uscat usturoi util utilaj utopie',

    /* V */
    'vaca vagon val vale vals vant vapor vara vas vatra vecin vechi vedere veioza venit verde vers vest',
    'veverita viata vin vioara vis vitraliu vitrina vizita vizuina voce vointa volan vopsea vot vraja',
    'vreme vulcan vulpe vultur',

    /* Z */
    'zambet zapada zar zare zebra zero zeu zgarda zgomot zi ziar zid zilnic zimbru zmeu zmeura zona zoo zumzet'
  ];

  var set = Object.create(null);
  var lista = [];

  brut.join(' ').split(/\s+/).forEach(function (c) {
    var w = CP.util.normCuvant(c);
    if (w.length >= 2 && !set[w]) { set[w] = true; lista.push(w); }
  });

  /* Index după primele două litere — folosit ca să știm dacă mai există
     vreo continuare posibilă după un cuvânt dat. */
  var dupaPrefix = Object.create(null);
  lista.forEach(function (w) {
    var p = w.slice(0, 2);
    (dupaPrefix[p] || (dupaPrefix[p] = [])).push(w);
  });

  return {
    contine: function (cuvant) {
      return !!set[CP.util.normCuvant(cuvant)];
    },
    /** Câte cuvinte cunoscute încep cu perechea dată de litere. */
    cateIncepCu: function (prefix) {
      var l = dupaPrefix[CP.util.normCuvant(prefix)];
      return l ? l.length : 0;
    },
    /** Un exemplu de continuare, ca să putem arăta „se putea zice...”. */
    exemplu: function (prefix, folosite) {
      var l = dupaPrefix[CP.util.normCuvant(prefix)] || [];
      for (var i = 0; i < l.length; i++) {
        if (l[i].length >= 3 && (!folosite || folosite.indexOf(l[i]) === -1)) return l[i];
      }
      return null;
    },
    marime: lista.length
  };
})();
