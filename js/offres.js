/* Recherche de packs : les véhicules sont des unités distinctes du parc. */
(function(root){'use strict';
 function search({vehicles,target,forfait,deja,semaines,tarifs,budget,energie='toutes',maxConsommation=null,priceTotal=(x=>x)}){
  const keys={'Minibus':'minibus','Midibus':'midibus','Standards':'standard','Articulés':'articule','LE & Cars':'carle'};
  const tarifKey=v=>{if(v.categorie!=='BHNS')return keys[v.categorie];const m=String(v.modele||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();if(/^citaro g c2 bhns$/.test(m))return 'bhns_articule';if(/^citaro c2 bhns$/.test(m))return 'bhns';return null;};
  const energy=v=>{const m=String(v.moteur||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return /electri/.test(m)?'electrique':/diesel|hybrid|gnv/.test(m)?'thermique':null;};
  const motor=v=>{const m=String(v.moteur||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return /electri/.test(m)?'electrique':/hybrid/.test(m)?'hybride':/gnv|gaz/.test(m)?'gnv':/diesel/.test(m)?'diesel':null;};
  const consumption=v=>{const g=energy(v),raw=String(v.conso??'').trim(),m=raw.match(/^(\d+(?:[.,]\d+)?)\s*(?:(kwh|l)\s*(?:\/\s*100\s*km)?)?$/i);if(!g||!m)return null;const unit=(m[2]||'').toLowerCase();if((unit==='kwh'&&g!=='electrique')||(unit==='l'&&g!=='thermique'))return null;const value=Number(m[1].replace(',','.'));return Number.isFinite(value)&&value>0?value:null;};
  if(!Number.isInteger(target)||target<1||target>10000)throw Error('Indiquez un besoin entre 1 et 10 000 places.');
  const pool=vehicles.filter(v=>(energie==='toutes'||motor(v)===energie)&&(maxConsommation===null||(consumption(v)!==null&&consumption(v)<=maxConsommation))).map(v=>{const t=tarifs.find(x=>x.cle===tarifKey(v)),seats=Number(v.places);if(!t||!Number.isInteger(seats)||seats<1||!v.ref)return null;const states=[v.etat_tech,v.etat_int].map(x=>x==null||x===''?null:Number(x));return {vehicle:v,seats,weekly:Number(t.s),cost:Math.floor(semaines/4)*Number(t.m)+(semaines%4)*Number(t.s),quality:states.every(Number.isFinite)?(states[0]+states[1])/2:null,energy:energy(v),consumption:consumption(v)};}).filter(Boolean).sort((a,b)=>a.weekly-b.weekly||a.cost-b.cost);
  if(!pool.length)return {offers:[],limited:false};
  const free=forfait==='Ultimate'?Math.max(0,25-deja):0, maxN=Math.min(100,Math.ceil(target/Math.min(...pool.map(x=>x.seats)))),maxStates=90000;
  let states=new Map([['0:0',{n:0,cap:0,cost:0,quality:0,known:0,prev:null,item:null}]]),limited=false;
  for(const item of pool){const next=new Map(states);for(const s of states.values()){
    if(s.n>=maxN||s.cap>=target)continue;const n=s.n+1,cap=Math.min(target,s.cap+item.seats),cost=s.cost+(s.n<free?0:item.cost);if(Number.isFinite(budget)&&priceTotal(cost)>budget)continue;
    const node={n,cap,cost,quality:s.quality+(item.quality??0),known:s.known+(item.quality===null?0:1),prev:s,item};const key=n+':'+cap,old=next.get(key);
    if(!old||cost<old.cost||(cost===old.cost&&node.quality>old.quality))next.set(key,node);
  }
   if(next.size>maxStates){limited=true;const entries=[...next.entries()].sort((a,b)=>(b[1].cap-a[1].cap)||a[1].cost-b[1].cost).slice(0,maxStates);states=new Map(entries);}else states=next;
  }
  let candidates=[...states.values()].filter(s=>s.cap>=target);
  function unpack(s){let items=[];for(let p=s;p&&p.item;p=p.prev)items.push(p.item);items.reverse();const real=items.reduce((n,x)=>n+x.seats,0);const group=items[0]?.energy,conso=group&&items.every(x=>x.energy===group&&x.consumption!==null)?{total:items.reduce((n,x)=>n+x.consumption,0),unite:group==='thermique'?'L/100 km':'kWh/100 km',sources:[...new Set(items.map(x=>x.vehicle.conso_source||'parc'))]}:null;return {consommation:conso,refs:items.map(x=>String(x.vehicle.ref)),vehicles:items.map(x=>x.vehicle),places:real,total:priceTotal(s.cost),avantPromotion:s.cost,count:s.n,quality:s.known===s.n?s.quality/s.n:null,known:s.known};}
  const options=[];const add=(label,node)=>{if(!node)return;const x=unpack(node);if(options.some(o=>o.refs.slice().sort().join('|')===x.refs.slice().sort().join('|'))){const prev=options.find(o=>o.refs.slice().sort().join('|')===x.refs.slice().sort().join('|'));prev.label+=' · '+label;return;}options.push({...x,label});};
  add('Le moins cher',candidates.slice().sort((a,b)=>a.cost-b.cost||a.n-b.n)[0]);
  add('Le moins de véhicules',candidates.slice().sort((a,b)=>a.n-b.n||a.cost-b.cost)[0]);
  add('États connus les plus élevés parmi ces packs',candidates.filter(x=>x.known===x.n).sort((a,b)=>(b.quality/b.n)-(a.quality/a.n)||a.cost-b.cost)[0]);
  // Un parcours supplémentaire privilégie les véhicules dont les deux états
  // sont connus et élevés, y compris si un autre pack de même taille coûte moins.
  const best=pool.filter(x=>x.quality!==null).sort((a,b)=>b.quality-a.quality||b.seats-a.seats);let selected=[],capacity=0;
  for(const item of best){if(capacity>=target||selected.length>=100)break;selected.push(item);capacity+=item.seats;}
  if(capacity>=target){selected.sort((a,b)=>a.weekly-b.weekly||a.cost-b.cost);let node={n:0,cap:0,cost:0,quality:0,known:0,prev:null,item:null};for(const item of selected)node={n:node.n+1,cap:node.cap+item.seats,cost:node.cost+(node.n<free?0:item.cost),quality:node.quality+item.quality,known:node.known+1,prev:node,item};if(!Number.isFinite(budget)||priceTotal(node.cost)<=budget)add('Priorité aux meilleurs états',node);}

  // Une proposition par unité privilégie les consommations connues par place.
  for(const group of ['thermique','electrique']){
    const ranked=pool.filter(x=>x.energy===group&&x.consumption!==null).sort((a,b)=>(a.consumption/a.seats)-(b.consumption/b.seats)||b.seats-a.seats);let picked=[],cap=0;
    for(const item of ranked){if(cap>=target||picked.length>=100)break;picked.push(item);cap+=item.seats;}
    if(cap>=target){picked.sort((a,b)=>a.weekly-b.weekly||a.cost-b.cost);let node={n:0,cap:0,cost:0,quality:0,known:0,prev:null,item:null};for(const item of picked)node={n:node.n+1,cap:node.cap+item.seats,cost:node.cost+(node.n<free?0:item.cost),quality:node.quality+(item.quality??0),known:node.known+(item.quality===null?0:1),prev:node,item};if(!Number.isFinite(budget)||priceTotal(node.cost)<=budget)add(group==='thermique'?'Consommation thermique réduite':'Consommation électrique réduite',node);}
  }
  return {offers:options,limited};
 }
 const api={search};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Offres=api;
})(typeof globalThis!=='undefined'?globalThis:this);
