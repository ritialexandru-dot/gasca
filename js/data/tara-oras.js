/* Gașca — categorii și litere pentru „Țară, Oraș, Animal, Lucru” */
CP.date = CP.date || {};

CP.date.taraOras = {

  /* Primele patru sunt jocul clasic; restul rotesc runda ca să nu plictisească. */
  categorii: [
    { id: 'tara',     nume: 'Țară',           exemplu: 'Argentina' },
    { id: 'oras',     nume: 'Oraș',           exemplu: 'Arad' },
    { id: 'animal',   nume: 'Animal',         exemplu: 'Antilopă' },
    { id: 'lucru',    nume: 'Lucru',          exemplu: 'Aragaz' },
    { id: 'planta',   nume: 'Plantă',         exemplu: 'Alun' },
    { id: 'nume',     nume: 'Nume de persoană', exemplu: 'Andrei' },
    { id: 'mancare',  nume: 'Mâncare',        exemplu: 'Arahide' },
    { id: 'meserie',  nume: 'Meserie',        exemplu: 'Arhitect' },
    { id: 'culoare',  nume: 'Culoare',        exemplu: 'Albastru' },
    { id: 'sport',    nume: 'Sport',          exemplu: 'Atletism' },
    { id: 'judet',    nume: 'Județ din România', exemplu: 'Alba' },
    { id: 'film',     nume: 'Film sau serial', exemplu: 'Avatar' },
    { id: 'marca',    nume: 'Marcă de mașină', exemplu: 'Audi' },
    { id: 'rau',      nume: 'Râu sau fluviu', exemplu: 'Amazon' }
  ],

  /* Categoriile clasice, mereu prezente */
  fixe: ['tara', 'oras', 'animal', 'lucru'],

  /* Litere jucabile: fără cele imposibile (Q, W, X, Y) și fără diacritice */
  litere: 'ABCDEFGHIJKLMNOPRSTUVZ'.split('')
};
