/* Calculs des estimations avant application des promotions. */
(function (root) {
  'use strict';
  function entier(value, name) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(name + ' doit être un entier positif ou nul');
    return value;
  }
  function repartition(forfait, deja, demandes, plafond) {
    entier(deja, 'Le nombre déjà loué'); entier(demandes, 'Le nombre demandé'); entier(plafond, 'Le plafond');
    const inclus = forfait === 'Ultimate' ? Math.min(demandes, Math.max(0, plafond - deja)) : 0;
    return { inclus, factures: demandes - inclus };
  }
  function interim({ forfait, deja, demandes, plafond = 30, tarif, duree }) {
    if (!Number.isFinite(tarif) || tarif < 0) throw new RangeError('Tarif invalide');
    entier(duree, 'La durée');
    const parts = repartition(forfait, deja, demandes, plafond);
    return { ...parts, total: parts.factures * tarif * duree };
  }
  // Dates calendaires : une location commence au moins 48 h après la demande
  // et se termine le même jour de la semaine, 1 à 16 semaines plus tard.
  function semaines(debut, fin, maintenant = new Date()) {
    const parse = value => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Date invalide');
      const [y, m, d] = value.split('-').map(Number);
      const date = new Date(Date.UTC(y, m - 1, d));
      if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) throw new RangeError('Date invalide');
      return date;
    };
    const start = parse(debut), end = parse(fin);
    // Sans heure de début renseignée, retenir la première date dont minuit
    // en heure de Paris est au moins 48 h après la demande.
    const paris = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(new Date(maintenant.getTime() + 48*3600000));
    const value = part => paris.find(x => x.type === part).value;
    const minimum = `${value('year')}-${value('month')}-${value('day')}`;
    if (debut <= minimum) throw new RangeError('La date de début doit être au moins 48 heures après la demande');
    const days = (end - start) / 86400000;
    if (days < 7 || days > 112 || days % 7) throw new RangeError('La durée doit être comprise entre 1 et 16 semaines entières');
    return days / 7;
  }
  function prixPeriode(tarifSemaine, tarifMois, duree) {
    entier(duree, 'La durée');
    if (!Number.isFinite(tarifSemaine) || tarifSemaine < 0 || !Number.isFinite(tarifMois) || tarifMois < 0) throw new RangeError('Tarif invalide');
    return Math.floor(duree / 4) * tarifMois + (duree % 4) * tarifSemaine;
  }
  const api = { repartition, interim, semaines, prixPeriode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Devis = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
