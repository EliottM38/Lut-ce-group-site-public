// Enregistrement des demandes de location, sans créer de facture ni réserver de véhicule.
export default async function handler(req,res) {
  if (req.method !== 'POST') { res.setHeader('Allow','POST'); return res.status(405).end(); }
  const {SUPABASE_URL} = process.env, secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!SUPABASE_URL || !secret) return res.status(503).json({error:'Service indisponible'});
  const b = req.body || {};
  const text = x => typeof x === 'string' && x.trim().length > 0 && x.trim().length <= 100;
  if (!text(b.pseudo_jeu) || !text(b.pseudo_forum) || !['Standard','Ultimate'].includes(b.forfait) || !Number.isInteger(b.deja_loues) || b.deja_loues < 0 || b.deja_loues > 10000 || !Array.isArray(b.refs) || b.refs.length < 1 || b.refs.length > 100 || b.refs.some(r=>!text(r)) || new Set(b.refs).size !== b.refs.length) return res.status(400).json({error:'Vérifiez les informations de la demande'});
  const parseDate = x => { if (!/^\d{4}-\d{2}-\d{2}$/.test(x || '')) return NaN; const d = Date.parse(x+'T00:00:00Z'); return Number.isFinite(d) && new Date(d).toISOString().slice(0,10)===x ? d : NaN; };
  const a=parseDate(b.date_debut), z=parseDate(b.date_fin), days=(z-a)/86400000;
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(Date.now()+48*3600000));
  const part=k=>parts.find(p=>p.type===k).value, min=`${part('year')}-${part('month')}-${part('day')}`;
  if (!Number.isFinite(a) || !Number.isFinite(z) || b.date_debut<=min || days<7 || days>112 || days%7) return res.status(400).json({error:'Dates invalides : prévoyez au moins 48 h et une durée de 1 à 16 semaines entières'});
  const base=SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/', headers={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  try {
    const response=await fetch(base+'parc_vehicules?select=ref,marque,modele,categorie,moteur,statut&publie=eq.true',{headers});
    if (!response.ok) throw Error('catalogue');
    const rows=await response.json(), chosen=b.refs.map(ref=>rows.find(v=>String(v.ref)===ref));
    if (chosen.some(v=>!v || v.statut!=='Disponible')) return res.status(400).json({error:'Un véhicule sélectionné n’est plus disponible. Actualisez le parc.'});
    // Recalcul serveur : ne jamais se fier au montant fourni par le navigateur.
    const rates=await fetch(base+'tarifs?select=key,value',{headers});
    if (!rates.ok) throw Error('tarifs');
    const configured=Object.fromEntries((await rates.json()).map(r=>[r.key,Number(r.value)]));
    const defaults={minibus:[900,3000],midibus:[1200,4000],standard:[1500,5000],articule:[1800,6000],carle:[1500,5000]};
    const categories={'Minibus':'minibus','Midibus':'midibus','Standards':'standard','Articulés':'articule','LE & Cars':'carle'};
    const prices=chosen.map(v=>{const key=categories[v.categorie];if(!key)return null;const [s,m]=defaults[key];return {s:configured[key+'_s']>0?configured[key+'_s']:s,m:configured[key+'_m']>0?configured[key+'_m']:m};});
    let estimation=null;
    if (prices.every(Boolean)) {
      prices.sort((x,y)=>x.s-y.s);
      const inclus=b.forfait==='Ultimate'?Math.min(prices.length,Math.max(0,25-b.deja_loues)):0;
      const weeks=days/7;
      estimation={total:prices.slice(inclus).reduce((sum,p)=>sum+Math.floor(weeks/4)*p.m+(weeks%4)*p.s,0)};
    }
    const record={pseudo_jeu:b.pseudo_jeu.trim(),pseudo_forum:b.pseudo_forum.trim(),forfait:b.forfait,deja_loues:b.deja_loues,date_debut:b.date_debut,date_fin:b.date_fin,vehicules:chosen.map(v=>({ref:v.ref,label:[v.marque,v.modele,v.moteur,'n° '+v.ref].filter(Boolean).join(' · ')})),estimation};
    const result=await fetch(base+'demandes_location',{method:'POST',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify(record)});
    if (!result.ok) throw Error('enregistrement');
    return res.status(201).json({ok:true});
  } catch(e) { return res.status(503).json({error:'La demande n’a pas pu être enregistrée. Réessayez plus tard.'}); }
}
