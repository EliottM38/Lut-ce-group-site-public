// ============================================================
// API PUBLIQUE (lecture seule) du site public
// ------------------------------------------------------------
// - Aucune clé ni URL dans le code : tout vient des variables Vercel
//   (SUPABASE_URL, SUPABASE_SECRET_KEY)
//   et de la table app_config (liens des Google Sheets, liens publics).
// - GET uniquement, aucun paramètre ne choisit l'URL appelée en amont.
// - Seuls des champs filtrés (liste blanche) sont renvoyés : jamais de
//   nom de membre, de comptabilité, de salarié ni de clé.
// - Réponse mise en cache par le CDN Vercel (5 min).
// ============================================================

const TIMEOUT_MS = 8000;

// ---------- utilitaires ----------
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// IMPORTANT : même algorithme que pubCle() dans index.html (gestion)
const cleOf = (marque, modele) => norm(marque) + '|' + norm(modele);
const CATEGORIES = ['Minibus', 'Midibus', 'Standards', 'Articulés', 'BHNS', 'LE & Cars'];
async function getJSON(url, headers) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ---------- tarifs ----------
// Valeurs de repli = tarifs publiés sur le site Lutèce Group ; la table "tarifs" (gestion) fait foi.
const TARIF_DEFAUT = {
  minibus:  { j: 150, s: 900,  m: 3000 },
  midibus:  { j: 200, s: 1200, m: 4000 },
  standard: { j: 250, s: 1500, m: 5000 },
  articule: { j: 300, s: 1800, m: 6000 },
  bhns:     { j: 250, s: 1500, m: 5000 },
  carle:    { j: 250, s: 1500, m: 5000 }
};
const TARIF_META = [
  ['minibus',  'Minibus',          'Minibus',   'Adapté aux TAD du N3'],
  ['midibus',  'Midibus',          'Midibus',   ''],
  ['standard', 'Standards',        'Standards', ''],
  ['articule', 'Articulés',        'Articulés', ''],
  ['bhns',     'BHNS standard',    'BHNS',      'À partir du N3'],
  ['bhns_articule', 'BHNS articulé', 'BHNS',      'À partir du N3'],
  ['carle',    'Cars | LE',        'LE & Cars', 'À partir du N4']
];

function buildTarifs(rows) {
  const t = {};
  for (const r of rows || []) t[r.key] = Number(r.value);
  return TARIF_META.map(([k, label, categorie, note]) => {
    const sourceKey = k === 'bhns_articule' ? 'articule' : k;
    const d = TARIF_DEFAUT[sourceKey];
    const val = suf => (Number.isFinite(t[`${sourceKey}_${suf}`]) && t[`${sourceKey}_${suf}`] > 0 ? t[`${sourceKey}_${suf}`] : d[suf]);
    return { cle: k, label, categorie, note, j: val('j'), s: val('s'), m: val('m') };
  });
}

// ---------- handler ----------
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const { SUPABASE_URL } = process.env;
  const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY;
  const sources = { manual: false, db: false };
  const warnings = [];

  // 1) Base de données : app_config, tarifs, photos
  let cfg = {}, tarifRows = [], photoRows = [], dbBase = '', dbH = null;
  if (SUPABASE_URL && SUPABASE_SECRET_KEY) {
    const h = { apikey: SUPABASE_SECRET_KEY, Authorization: 'Bearer ' + SUPABASE_SECRET_KEY, Accept: 'application/json' };
    const base = SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/';
    dbBase = base; dbH = h;
    const [a, b, c] = await Promise.allSettled([
      getJSON(base + 'app_config?select=key,value&key=in.(site_links,parc_ordre,promotions)', h),
      getJSON(base + 'tarifs?select=key,value', h),
      getJSON(base + 'parc_photos?select=cle,storage_path,ordre,credit&order=ordre.asc,created_at.asc', h).catch(() => getJSON(base + 'parc_photos?select=cle,storage_path,ordre&order=ordre.asc,created_at.asc', h))
    ]);
    if (a.status === 'fulfilled') for (const r of a.value) { try { cfg[r.key] = JSON.parse(r.value); } catch (e) { if(r.key==='promotions') warnings.push('promotions'); } } else warnings.push('promotions');
    if (b.status === 'fulfilled') tarifRows = b.value;
    if (c.status === 'fulfilled') photoRows = c.value; else warnings.push('photos');
    sources.db = a.status === 'fulfilled' || b.status === 'fulfilled' || c.status === 'fulfilled';
  } else {
    warnings.push('db');
    warnings.push('promotions');
  }
  if (cfg.promotions !== undefined && !Array.isArray(cfg.promotions)) warnings.push('promotions');

  const photoBase = SUPABASE_URL ? SUPABASE_URL.replace(/\/$/, '') + '/storage/v1/object/public/parc-photos/' : '';
  const photos = {}, photoCredits = {};
  for (const p of photoRows) {
    if (!p.cle || !p.storage_path || !photoBase) continue;
    const url = /^https?:\/\//i.test(p.storage_path) ? p.storage_path : photoBase + p.storage_path.split('/').map(encodeURIComponent).join('/');
    (photos[p.cle] = photos[p.cle] || []).push(url);
    if (p.credit) photoCredits[url] = String(p.credit).slice(0,200);
  }

  // Seule la nouvelle table, vide à sa création, alimente le catalogue.
  // Aucun ancien cache, import ou donnée TM n'est repris.
  let vehicles = [];
  if (!dbH) return res.status(503).json({ error: 'Catalogue indisponible' });
  try {
    const rows = await getJSON(dbBase + 'parc_vehicules?select=id,ref,marque,modele,categorie,moteur,annee,places,portes,clim,accessibilite,options,conso,statut,retour,etat_tech,etat_int&publie=eq.true&order=ref.asc', dbH);
    vehicles = rows.map(v => ({ ...v, cle: cleOf(v.marque, v.modele) }));
    sources.manual = true;
  } catch (e) {
    return res.status(503).json({ error: 'Catalogue indisponible' });
  }

  const ordre = Array.isArray(cfg.parc_ordre) ? cfg.parc_ordre.filter(x => typeof x === 'string').slice(0, 10000) : [];
  const positions = new Map(ordre.map((id, i) => [id, i]));
  const byRef = (a,b) => String(a.ref).localeCompare(String(b.ref), 'fr', {numeric:true});
  if (ordre.length) {
    const ranked = vehicles.filter(v => positions.has(v.id)).sort((a,b) => positions.get(a.id)-positions.get(b.id));
    const added = vehicles.filter(v => !positions.has(v.id)).sort(byRef);
    for (const v of added) {
      const same = ranked.map((item,i) => item.cle === v.cle ? i : -1).filter(i => i >= 0);
      if (!same.length) { ranked.push(v); continue; }
      const before = same.find(i => byRef(v, ranked[i]) < 0);
      ranked.splice(before === undefined ? same[same.length-1]+1 : before, 0, v);
    }
    vehicles = ranked;
  } else vehicles.sort(byRef);

  // Une fiche distincte par modèle, catégorie et motorisation. La clé d'origine
  // reste utilisée pour retrouver les photos partagées avec l'espace de gestion.
  for (const v of vehicles) {
    v.cle_photo = v.cle;
    v.cle = JSON.stringify([v.cle, v.categorie || '', v.moteur || '']);
  }
  // 5) Modèles agrégés (catalogue)
  const models = new Map();
  for (const v of vehicles) {
    if (!v.modele) continue;
    let m = models.get(v.cle);
    if (!m) {
      m = { cle: v.cle, categorie: v.categorie, marque: v.marque, modele: v.modele, moteurs: [], annees: {}, quantite: 0, disponibles: 0,
        suivis: 0, places: '', portes: '', clim: '', accessibilite: '', options: '', conso: '', photos: photos['manuel:' + v.cle_photo] || [], cle_photo: v.cle_photo };
      models.set(v.cle, m);
    }
    m.quantite++;
    if (v.statut) m.suivis++;
    if (v.statut === 'Disponible') m.disponibles++;
    if (v.moteur && !m.moteurs.includes(v.moteur)) m.moteurs.push(v.moteur);
    if (v.annee) m.annees[v.annee] = (m.annees[v.annee] || 0) + 1;
    for (const k of ['places', 'portes', 'clim', 'accessibilite', 'options', 'conso']) if (!m[k] && v[k]) m[k] = v[k];
  }
  const modelList = [...models.values()];
  for (const model of modelList) {
    model.photos_par_annee = {};
    for (const year of Object.keys(model.annees)) {
      const yearPhotos = photos['manuel:' + model.cle_photo + ':annee:' + year];
      if (yearPhotos && yearPhotos.length) model.photos_par_annee[year] = yearPhotos;
    }
    if (!model.photos.length) model.photos = Object.values(model.photos_par_annee)[0] || [];
  }
  if (!ordre.length) modelList.sort((a, b) => CATEGORIES.indexOf(a.categorie) - CATEGORIES.indexOf(b.categorie) || (a.marque + a.modele).localeCompare(b.marque + b.modele, 'fr'));

  const siteImages = {};
  for (const k of Object.keys(photos)) if (k.startsWith('site:')) siteImages[k.slice(5)] = photos[k][0];

  const links = {};
  if (cfg.site_links && typeof cfg.site_links === 'object') {
    for (const [k, v] of Object.entries(cfg.site_links)) {
      try { const u = new URL(String(v)); if (u.protocol === 'https:' || u.protocol === 'http:') links[k] = u.toString(); } catch (e) {}
    }
  }

  const stats = {
    total: vehicles.length,
    disponibles: vehicles.filter(v => v.statut === 'Disponible').length,
    modeles: modelList.length,
    categories: CATEGORIES.map(c => ({ nom: c, quantite: vehicles.filter(v => v.categorie === c).length }))
  };

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.status(200).json({
    generated_at: new Date().toISOString(),
    sources, warnings,
    categories: CATEGORIES,
    stats,
    models: modelList,
    ordre_personnalise: ordre.length > 0,
    // champs publics uniquement (liste blanche)
    vehicles: vehicles.map(v => ({
      ref: v.ref, cle: v.cle, categorie: v.categorie, marque: v.marque, modele: v.modele,
      moteur: v.moteur, annee: v.annee, statut: v.statut, retour: v.retour,
      etat_tech: v.etat_tech, etat_int: v.etat_int, places: v.places, portes: v.portes, clim: v.clim, accessibilite: v.accessibilite, options: v.options, conso: v.conso,
    })),
    tarifs: buildTarifs(tarifRows),
    promotions_disponibles: !warnings.includes('promotions'),
    promotions: Array.isArray(cfg.promotions) ? cfg.promotions.filter(p=>p && p.actif!==false).map(p=>({titre:String(p.titre||'Promotion').slice(0,80),type:p.type,valeur:Number(p.valeur),debut:p.debut||'',fin:p.fin||'',service:p.service||'vehicules',actif:true})) : [],
    site_images: siteImages,
    photo_credits: Object.fromEntries([...modelList.flatMap(m => [...m.photos, ...Object.values(m.photos_par_annee).flat()]), ...Object.values(siteImages)].filter(url => photoCredits[url]).map(url => [url, photoCredits[url]])),
    links
  });
}
