// Les pourcentages s'appliquent à la base, suivis des remises fixes.
export function applyPromotions(base,promos,service,date){
 if(!Number.isFinite(base)||base<0||!/^\d{4}-\d{2}-\d{2}$/.test(date||''))throw new Error('Données de promotion invalides');
 const active=(Array.isArray(promos)?promos:[]).filter(p=>p&&p.actif!==false&&/^\d{4}-\d{2}-\d{2}$/.test(p.debut||'')&&/^\d{4}-\d{2}-\d{2}$/.test(p.fin||'')&&p.debut<=date&&p.fin>=date&&((p.service||'vehicules')===service||(p.service||'vehicules')==='les-deux')&&['percent','amount'].includes(p.type)&&Number.isFinite(Number(p.valeur))&&Number(p.valeur)>0&&(p.type!=='percent'||Number(p.valeur)<=100));
 const pourcent=active.filter(p=>p.type==='percent').reduce((n,p)=>n+Math.round(base*Number(p.valeur))/100,0),fixe=active.filter(p=>p.type==='amount').reduce((n,p)=>n+Number(p.valeur),0);
 return {total:Math.max(0,Math.round((base-pourcent-fixe)*100)/100),promotions:active.map(p=>({titre:String(p.titre||'Promotion').slice(0,80),type:p.type,valeur:Number(p.valeur)}))};
}
