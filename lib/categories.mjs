// La famille FDD2 est un autocar, même si d'anciennes fiches indiquent « Standards ».
export function categoryOf(vehicle){
  const brand=String(vehicle.marque||'').trim().toLowerCase();
  const model=String(vehicle.modele||'').trim();
  return brand==='vdl' && /^fdd2(?:\b|[-\s])/i.test(model) ? 'LE & Cars' : vehicle.categorie;
}
