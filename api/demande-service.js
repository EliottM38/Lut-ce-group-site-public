// Les pourcentages s'appliquent à la base, suivis des remises fixes.
function applyPromotions(base,promos,service,date){
 if(!Number.isFinite(base)||base<0||!/^\d{4}-\d{2}-\d{2}$/.test(date||''))throw new Error('Données de promotion invalides');
 const active=(Array.isArray(promos)?promos:[]).filter(p=>p&&p.actif!==false&&/^\d{4}-\d{2}-\d{2}$/.test(p.debut||'')&&/^\d{4}-\d{2}-\d{2}$/.test(p.fin||'')&&p.debut<=date&&p.fin>=date&&((p.service||'vehicules')===service||(p.service||'vehicules')==='les-deux')&&['percent','amount'].includes(p.type)&&Number.isFinite(Number(p.valeur))&&Number(p.valeur)>0&&(p.type!=='percent'||Number(p.valeur)<=100));
 const pourcent=active.filter(p=>p.type==='percent').reduce((n,p)=>n+Math.round(base*Number(p.valeur))/100,0),fixe=active.filter(p=>p.type==='amount').reduce((n,p)=>n+Number(p.valeur),0);
 return {total:Math.max(0,Math.round((base-pourcent-fixe)*100)/100),promotions:active.map(p=>({titre:String(p.titre||'Promotion').slice(0,80),type:p.type,valeur:Number(p.valeur)}))};
}

import schema from '../data/formulaires.json' with { type:'json' };
const pick=(answers,id)=>answers.find(a=>a.id===id)?.value || '';
const target=(q,value)=>q?.options?.find(o=>o.label===value)?.target;
export default async function handler(req,res) {
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end();}
  const {SUPABASE_URL}=process.env, secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_KEY;
  if(!SUPABASE_URL||!secret)return res.status(503).json({error:'Service indisponible'});
  const b=req.body||{}, model=schema[b.type];
  if(!model || !Array.isArray(b.answers) || b.answers.length>35 || b.answers.some(a=>!a||typeof a.id!=='string'||typeof a.value!=='string'||a.value.length>2000)||new Set(b.answers.map(a=>a.id)).size!==b.answers.length) return res.status(400).json({error:'Demande invalide'});
  const pseudoId=b.type==='sal'?'320913023':'1247711229', forumId=b.type==='sal'?'820698555':'345799069', forfaitId=b.type==='sal'?'495434722':'1018302223';
  const pseudo=pick(b.answers,pseudoId).trim();
  if(!pseudo)return res.status(400).json({error:'Indiquez votre pseudo jeu.'});
  try{const base=SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/',headers={apikey:secret,Authorization:'Bearer '+secret};const query=await fetch(base+'membres?select=id,pseudo,pseudo_forum,forfait&pseudo=eq.'+encodeURIComponent(pseudo)+'&limit=2',{headers});if(!query.ok)throw Error();const rows=await query.json();const member=rows.find(m=>m.pseudo.toLocaleLowerCase('fr')===pseudo.toLocaleLowerCase('fr'));if(!member)return res.status(400).json({error:'Pseudo jeu introuvable. Vérifiez son orthographe.'});if(!['Standard','Ultimate'].includes(member.forfait))return res.status(400).json({error:'Fiche membre incomplète. Contactez l’équipe.'});for(const [id,value] of [[pseudoId,member.pseudo],[forumId,member.pseudo_forum||'Non renseigné'],[forfaitId,member.forfait]]){const answer=b.answers.find(a=>a.id===id);if(!answer)return res.status(400).json({error:'Champs invalides'});answer.value=value;}}catch(e){return res.status(503).json({error:'Vérification du pseudo indisponible. Réessayez.'});}
  const value=id=>pick(b.answers,id);
  let questions=[...model.common], section;
  if(b.type==='sal') {const q=model.common.find(x=>x.id==='175395662');section=model.sections[String(target(q,value(q.id)))];if(!section)return res.status(400).json({error:'Type de demande invalide'});questions.push(...section.fields);}
  else {
    const q=model.common.find(x=>x.id==='980338932'),group=model.sections[String(target(q,value(q.id)))];
    if(!group)return res.status(400).json({error:'Pôle invalide'});
    questions.push(...group.fields);const service=group.fields[0];const next=target(service,value(service.id));
    if(next===undefined)return res.status(400).json({error:'Service invalide'});
    section=model.sections[String(next)];if(section)questions.push(...section.fields);
  }
  if(b.answers.length!==questions.length)return res.status(400).json({error:'Champs invalides'});
  for(const q of questions){const v=value(q.id);if((q.required&&!v.trim())||!b.answers.some(a=>a.id===q.id))return res.status(400).json({error:'Complétez les champs obligatoires'});if([2,3].includes(q.type)&&v&&!q.options.some(o=>o.label===v))return res.status(400).json({error:'Choix invalide'});if(q.type===4&&v&&v.split(', ').some(x=>!q.options.some(o=>o.label===x)))return res.status(400).json({error:'Choix invalide'});}
  let estimation=null;
  if(b.type==='pole' && section===model.sections['1472000115']) {
    const i=b.interim, nombre=Number(value('896992299')), semaines=Number(value('1293734683'));
    if(!i||!Number.isSafeInteger(i.deja)||i.deja<0||i.deja>10000||!Number.isSafeInteger(nombre)||nombre<1||nombre>10000||!Number.isSafeInteger(semaines)||semaines<1||semaines>20)return res.status(400).json({error:'Quantité ou durée invalide'});
    const start=value('908467106'), valid=/^\d{4}-\d{2}-\d{2}$/.test(start)&&!Number.isNaN(Date.parse(start+'T00:00:00Z'));const paris=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=k=>paris.find(p=>p.type===k).value;const today=`${part('year')}-${part('month')}-${part('day')}`;const days=(Date.parse(start+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
    if(!valid||days<2||days>14)return res.status(400).json({error:'La date de début doit être comprise entre 2 et 14 jours après la demande'});
    const inclus=value('1018302223')==='Ultimate'?Math.min(nombre,Math.max(0,30-i.deja)):0;
    estimation={deja:i.deja,nombre,inclus,factures:nombre-inclus,semaines,avant_promotion:(nombre-inclus)*800*semaines,date_debut:start};
  }
  const clean=questions.map(q=>({id:q.id,label:q.label,value:value(q.id).trim()}));
  try {if(estimation){const pr=await fetch(SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/app_config?select=value&key=eq.promotions',{headers:{apikey:secret,Authorization:'Bearer '+secret}});if(!pr.ok)throw Error();const rows=await pr.json();let promos=[];if(rows.length){promos=JSON.parse(rows[0].value);if(!Array.isArray(promos))throw Error();}const applied=applyPromotions(estimation.avant_promotion,promos,'interim',estimation.date_debut);estimation.total=applied.total;estimation.promotions=applied.promotions;}const response=await fetch(SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/demandes_services',{method:'POST',headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({type:b.type,reponses:clean,estimation})});if(!response.ok)throw Error();return res.status(201).json({ok:true});}catch(e){return res.status(503).json({error:'La demande n’a pas pu être enregistrée. Réessayez plus tard.'});}
}
