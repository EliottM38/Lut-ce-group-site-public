// Le FDD2 est un autocar, même si sa fiche indique historiquement Standards.
const categoryOf = v => String(v.marque||'').trim().toLowerCase()==='vdl' && /^fdd2(?:\b|[-\s])/i.test(String(v.modele||'').trim()) ? 'LE & Cars' : v.categorie;
// Les pourcentages s'appliquent à la base, suivis des remises fixes.
function applyPromotions(base,promos,service,date){
 if(!Number.isFinite(base)||base<0||!/^\d{4}-\d{2}-\d{2}$/.test(date||''))throw new Error('Données de promotion invalides');
 const active=(Array.isArray(promos)?promos:[]).filter(p=>p&&p.actif!==false&&/^\d{4}-\d{2}-\d{2}$/.test(p.debut||'')&&/^\d{4}-\d{2}-\d{2}$/.test(p.fin||'')&&p.debut<=date&&p.fin>=date&&((p.service||'vehicules')===service||(p.service||'vehicules')==='les-deux')&&['percent','amount'].includes(p.type)&&Number.isFinite(Number(p.valeur))&&Number(p.valeur)>0&&(p.type!=='percent'||Number(p.valeur)<=100));
 const pourcent=active.filter(p=>p.type==='percent').reduce((n,p)=>n+Math.round(base*Number(p.valeur))/100,0),fixe=active.filter(p=>p.type==='amount').reduce((n,p)=>n+Number(p.valeur),0);
 return {total:Math.max(0,Math.round((base-pourcent-fixe)*100)/100),promotions:active.map(p=>({titre:String(p.titre||'Promotion').slice(0,80),type:p.type,valeur:Number(p.valeur)}))};
}

// Les données renvoyées se limitent à l’identification et au devis de location.
async function memberProfile(base,headers,id){
 const r=await fetch(base+'membres?select=id,pseudo,pseudo_forum,niveau,forfait&id=eq.'+encodeURIComponent(id)+'&limit=1',{headers});if(!r.ok)throw Error('membre');const m=(await r.json())[0];if(!m)return null;
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=k=>day.find(x=>x.type===k).value,today=`${part('year')}-${part('month')}-${part('day')}`;
 const f=await fetch(base+'factures?select=nb_vehicules,lignes&statut=neq.'+encodeURIComponent('Refusé')+'&membre_id=eq.'+encodeURIComponent(id)+'&date_debut=lte.'+today+'&date_fin=gte.'+today,{headers});if(!f.ok)throw Error('locations');
 const already=(await f.json()).reduce((sum,x)=>{const n=Number(x.nb_vehicules);if(x.nb_vehicules!=null&&Number.isFinite(n)&&n>=0)return sum+n;try{const lines=typeof x.lignes==='string'?JSON.parse(x.lignes):x.lignes;return sum+(Array.isArray(lines)?lines.filter(l=>!l.promo).reduce((a,l)=>a+(Number(l.nb)||0),0):0);}catch(e){return sum;}},0);
 const niveau=Number(String(m.niveau||'').match(/\d+/)?.[0]);return {id:m.id,pseudo:m.pseudo,pseudo_forum:m.pseudo_forum||'',niveau:Number.isInteger(niveau)&&niveau>0?niveau:null,forfait:['Standard','Ultimate'].includes(m.forfait)?m.forfait:null,deja_loues:already};
}
// Enregistrement des demandes, sans réservation automatique du parc.
export default async function handler(req,res) {
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');return res.status(405).end();}
  const {SUPABASE_URL}=process.env, secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_KEY;
  if(!SUPABASE_URL||!secret)return res.status(503).json({error:'Service indisponible'});
  const base=SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/',headers={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  if(req.method==='GET'){
    res.setHeader('Cache-Control','no-store');const id=String(req.query?.id||''),q=String(req.query?.q||'').trim();
    try{if(id){if(!/^\d+$/.test(id))return res.status(400).json({error:'Membre invalide'});const m=await memberProfile(base,headers,id);return m?res.status(200).json({membre:m}):res.status(404).json({error:'Membre introuvable'});}
      if(!/^[\p{L}\p{N} _.'@-]{2,40}$/u.test(q))return res.status(200).json({membres:[]});const url=base+'membres?select=id,pseudo&pseudo=ilike.'+encodeURIComponent(q+'*')+'&order=pseudo.asc&limit=10';const r=await fetch(url,{headers});if(!r.ok)throw Error('recherche');return res.status(200).json({membres:await r.json()});
    }catch(e){return res.status(503).json({error:'Recherche des membres indisponible'});}
  }
  if(!Number.isSafeInteger(Number(req.body?.membre_id))||Number(req.body.membre_id)<1)return res.status(400).json({error:'Choisissez votre nom dans la liste des membres.'});
  try {const profile=await memberProfile(base,headers,Number(req.body.membre_id));if(!profile||!profile.niveau||!profile.forfait)return res.status(400).json({error:'Fiche membre incomplète : contactez l’équipe.'});const incoming=req.body;if(Number(incoming.niveau)!==profile.niveau||incoming.forfait!==profile.forfait||Number(incoming.deja_loues)!==profile.deja_loues)return res.status(409).json({error:'Votre fiche ou vos locations ont changé. Sélectionnez de nouveau votre nom.'});incoming.pseudo_jeu=profile.pseudo;incoming.pseudo_forum=profile.pseudo_forum||'';}catch(e){return res.status(503).json({error:'Vérification du membre indisponible'});}
  const b=req.body||{},text=x=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=100;
  if(!text(b.pseudo_jeu)||(typeof b.pseudo_forum!=='string'||b.pseudo_forum.length>100)||!['Standard','Ultimate'].includes(b.forfait)||!Number.isInteger(b.deja_loues)||b.deja_loues<0||b.deja_loues>10000)return res.status(400).json({error:'Vérifiez les informations de la demande'});
  if(!Number.isInteger(b.niveau)||b.niveau<1||b.niveau>100)return res.status(400).json({error:'Indiquez votre niveau sur Transport Manager.'});
  const niveauOK=c=>c==='BHNS'?b.niveau>=3:c==='LE & Cars'?b.niveau>=4:true;
  const mode=b.mode||(Array.isArray(b.refs)?'refs':'types'), validCategories=['Minibus','Midibus','Standards','Articulés','BHNS','LE & Cars'];
  if(!['types','places','refs','pack','models'].includes(mode))return res.status(400).json({error:'Type de demande invalide'});
  if((mode==='places'||mode==='pack')&&(!Number.isInteger(b.places)||b.places<1||b.places>10000))return res.status(400).json({error:'Indiquez un nombre de places valide'});
  if(mode==='types'&&(!Array.isArray(b.categories)||!b.categories.length||b.categories.length>validCategories.length||b.categories.some(x=>!x||!validCategories.includes(x.categorie)||!Number.isInteger(x.quantite)||x.quantite<1||x.quantite>100)||new Set(b.categories.map(x=>x.categorie)).size!==b.categories.length||b.categories.reduce((n,x)=>n+x.quantite,0)>100))return res.status(400).json({error:'Vérifiez les catégories et quantités demandées'});
  if(mode==='types'&&b.categories.some(x=>!niveauOK(x.categorie)))return res.status(400).json({error:'Votre niveau ne permet pas de demander cette catégorie.'});
  if(mode==='models'&&(!Array.isArray(b.models)||!b.models.length||b.models.length>100||b.models.some(x=>!x||typeof x.cle!=='string'||!x.cle||x.cle.length>500||!Number.isInteger(x.quantite)||x.quantite<1||x.quantite>100)||new Set(b.models.map(x=>x.cle)).size!==b.models.length||b.models.reduce((n,x)=>n+x.quantite,0)>100))return res.status(400).json({error:'Vérifiez les modèles et les quantités demandés'});
  if((mode==='refs'||mode==='pack')&&(!Array.isArray(b.refs)||!b.refs.length||b.refs.length>100||b.refs.some(r=>!text(r))||new Set(b.refs).size!==b.refs.length))return res.status(400).json({error:'Vérifiez les véhicules demandés'});
  const parse=x=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(x||''))return NaN;const d=Date.parse(x+'T00:00:00Z');return Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===x?d:NaN;};
  const a=parse(b.date_debut),z=parse(b.date_fin),days=(z-a)/86400000,p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),part=k=>p.find(x=>x.type===k).value,today=`${part('year')}-${part('month')}-${part('day')}`,minimum=new Date(today+'T12:00:00Z');minimum.setUTCDate(minimum.getUTCDate()+2);const min=minimum.toISOString().slice(0,10);
  if(!Number.isFinite(a)||!Number.isFinite(z)||b.date_debut<min||days<7||days>112||days%7)return res.status(400).json({error:'Dates invalides : prévoyez au moins deux jours et une durée de 1 à 16 semaines entières'});
  try {
    let vehicules,chosen=[];
    if(mode==='places')vehicules=[{label:`Demande par capacité : ${b.places} places`,places:b.places}];
    else {
      const response=await fetch(base+'parc_vehicules?select=ref,marque,modele,categorie,moteur,statut,places&publie=eq.true',{headers});if(!response.ok)throw Error('catalogue');const rows=(await response.json()).map(v=>({...v,categorie:categoryOf(v)}));
      if(mode==='models'){
        const norm=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
        const key=v=>JSON.stringify([norm(v.marque)+'|'+norm(v.modele),v.categorie||'',v.moteur||'']);vehicules=[];
        for(const item of b.models){const matches=rows.filter(v=>key(v)===item.cle&&v.statut==='Disponible');if(matches.length<item.quantite)return res.status(400).json({error:'Le stock d’un modèle a changé. Actualisez les disponibilités.'});if(!niveauOK(matches[0].categorie))return res.status(400).json({error:'Votre niveau ne permet pas de demander ce modèle.'});chosen.push(...matches.slice(0,item.quantite));const v=matches[0];vehicules.push({label:`${v.marque} ${v.modele}${v.moteur?' · '+v.moteur:''} : ${item.quantite} véhicule(s)`,modele:v.modele,marque:v.marque,moteur:v.moteur,categorie:v.categorie,quantite:item.quantite});}
      }
      else if(mode==='refs'||mode==='pack'){chosen=b.refs.map(ref=>rows.find(v=>String(v.ref)===ref));if(chosen.some(v=>!v||v.statut!=='Disponible'))return res.status(400).json({error:'Un véhicule sélectionné n’est plus disponible. Actualisez le parc.'});if(chosen.some(v=>!niveauOK(v.categorie)))return res.status(400).json({error:'Votre niveau ne permet pas de demander cette catégorie.'});if(mode==='pack'&&chosen.reduce((n,v)=>n+(Number(v.places)||0),0)<b.places)return res.status(400).json({error:'Le pack ne couvre plus le nombre de places demandé.'});vehicules=chosen.map(v=>({ref:v.ref,label:[v.marque,v.modele,v.moteur,'n° '+v.ref].filter(Boolean).join(' · ')}));if(mode==='pack'){const grouped=new Map();for(const v of chosen){const key=JSON.stringify([v.marque,v.modele,v.moteur,v.categorie]);const old=grouped.get(key)||{marque:v.marque,modele:v.modele,moteur:v.moteur,categorie:v.categorie,quantite:0};old.quantite++;grouped.set(key,old);}vehicules=[{label:`Besoin : ${b.places} places`},...[...grouped.values()].map(v=>({...v,label:`${v.marque} ${v.modele}${v.moteur?' · '+v.moteur:''} : ${v.quantite} véhicule(s)`}))];}}
      else {for(const item of b.categories){const available=rows.filter(v=>v.categorie===item.categorie&&v.statut==='Disponible');if(item.quantite>available.length)return res.status(400).json({error:`Stock insuffisant pour ${item.categorie}. Actualisez les disponibilités.`});chosen.push(...available.slice(0,item.quantite));}vehicules=b.categories.map(x=>({categorie:x.categorie,quantite:x.quantite,label:`${x.categorie} : ${x.quantite} véhicule(s)`}));}
    }
    let estimation=null;
    if(mode!=='places'){
      const rates=await fetch(base+'tarifs?select=key,value',{headers});if(!rates.ok)throw Error('tarifs');const configured=Object.fromEntries((await rates.json()).map(r=>[r.key,Number(r.value)])),defaults={minibus:[900,3000],midibus:[1200,4000],standard:[1500,5000],articule:[1800,6000],bhns:[1500,5000],bhns_articule:[1800,6000],carle:[1500,5000]},categories={'Minibus':'minibus','Midibus':'midibus','Standards':'standard','Articulés':'articule','LE & Cars':'carle'};
      const prices=chosen.map(v=>{let key=categories[v.categorie];if(v.categorie==='BHNS'&&mode!=='types'){const m=String(v.modele||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();key=/^citaro g c2 bhns$/.test(m)?'bhns_articule':/^citaro c2 bhns$/.test(m)?'bhns':null;}if(!key)return null;const [s,m]=defaults[key];return {s:configured[(key==='bhns_articule'?'articule':key)+'_s']>0?configured[(key==='bhns_articule'?'articule':key)+'_s']:s,m:configured[(key==='bhns_articule'?'articule':key)+'_m']>0?configured[(key==='bhns_articule'?'articule':key)+'_m']:m};});
      if(prices.every(Boolean)){
        const promoResponse=await fetch(base+'app_config?select=value&key=eq.promotions',{headers});if(!promoResponse.ok)throw Error('promotions');const promoRows=await promoResponse.json();let promos=[];if(promoRows.length){promos=JSON.parse(promoRows[0].value);if(!Array.isArray(promos))throw Error('promotions');}
        prices.sort((x,y)=>x.s-y.s);const inclus=b.forfait==='Ultimate'?Math.min(prices.length,Math.max(0,25-b.deja_loues)):0,weeks=days/7,baseTotal=prices.slice(inclus).reduce((sum,p)=>sum+Math.floor(weeks/4)*p.m+(weeks%4)*p.s,0),applied=applyPromotions(baseTotal,promos,'vehicules',b.date_debut);estimation={total:applied.total,avant_promotion:baseTotal,promotions:applied.promotions};
      }
    }
    if((mode==='pack'&&(!estimation||!Number.isFinite(b.expected_total)))||(Number.isFinite(b.expected_total)&&(!estimation||Math.abs(estimation.total-b.expected_total)>0.01)))return res.status(409).json({error:'Le tarif ou les promotions ont changé. Relancez la recherche avant d’envoyer.'});
    if(mode==='pack'&&b.budget!==null&&b.budget!==undefined&&(!Number.isFinite(b.budget)||b.budget<0||!estimation||estimation.total>b.budget))return res.status(400).json({error:'Le prix du pack dépasse votre budget ou ne peut pas être confirmé.'});
    vehicules.unshift({label:`Niveau déclaré : N${b.niveau}`});
    const record={pseudo_jeu:b.pseudo_jeu.trim(),pseudo_forum:b.pseudo_forum.trim(),forfait:b.forfait,deja_loues:b.deja_loues,date_debut:b.date_debut,date_fin:b.date_fin,vehicules,estimation};
    const result=await fetch(base+'demandes_location',{method:'POST',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify(record)});if(!result.ok)throw Error('enregistrement');return res.status(201).json({ok:true});
  }catch(e){return res.status(503).json({error:'La demande n’a pas pu être enregistrée. Réessayez plus tard.'});}
}
