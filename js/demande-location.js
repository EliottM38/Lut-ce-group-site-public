(() => {
  'use strict';
  const form=document.querySelector('#demande-form'), list=document.querySelector('#demande-vehicules'), estimate=document.querySelector('#demande-estimation'), message=document.querySelector('#demande-message');
  let data=null;
  const keys={'Minibus':'minibus','Midibus':'midibus','Standards':'standard','Articulés':'articule','LE & Cars':'carle'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>Number(n).toLocaleString('fr-FR')+' €';
  const selected=()=>Array.from(list.querySelectorAll('input:checked')).map(e=>data.vehicles[Number(e.value)]);
  function calculate() {
    if (!data) return null;
    if (!form.date_debut.value || !form.date_fin.value) { estimate.textContent='Sélectionnez des véhicules et des dates.'; return null; }
    let n; try { n=Devis.semaines(form.date_debut.value,form.date_fin.value); } catch(e) {estimate.textContent=e.message; return null;}
    const vehicles=selected(); if (!vehicles.length) {estimate.textContent='Choisissez au moins un véhicule.';return null;}
    const tarifs=vehicles.map(v=>data.tarifs.find(t=>t.cle===keys[v.categorie]));
    if (tarifs.some(t=>!t)) {estimate.textContent='Tarif à confirmer par l’équipe pour au moins un véhicule sélectionné.';return null;}
    const already=Number(form.deja_loues.value); if (!Number.isInteger(already)||already<0) {estimate.textContent='Indiquez le nombre de véhicules déjà loués.';return null;}
    const p=Devis.repartition(form.forfait.value,already,vehicles.length,25);
    // Règle de l’administration : les moins chers occupent les places incluses.
    const price=tarifs.map(t=>({weekly:Number(t.s),cost:Devis.prixPeriode(Number(t.s),Number(t.m),n)})).sort((a,b)=>a.weekly-b.weekly);
    const total=price.slice(p.inclus).reduce((sum,x)=>sum+x.cost,0);
    estimate.textContent=`${n} semaine(s) · ${p.inclus} véhicule(s) inclus · ${p.factures} facturé(s) · Estimation : ${fmt(total)}`;
    return {total};
  }
  form.addEventListener('input',calculate); form.addEventListener('change',calculate);
  fetch('/api/public-parc',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{
    data=d;const available=d.vehicles.map((v,i)=>({v,i})).filter(x=>x.v.statut==='Disponible');
    list.innerHTML=available.length?available.map(({v,i})=>`<label class="demande-vehicle"><input type="checkbox" value="${i}"><span>${esc(v.marque)} ${esc(v.modele)} · n° ${esc(v.ref)}<small>${esc(v.categorie)}${v.moteur?' · '+esc(v.moteur):''}</small></span></label>`).join(''):'Aucun véhicule disponible pour le moment.';
    calculate();
  }).catch(()=>{list.textContent='Le parc est momentanément indisponible.';});
  form.addEventListener('submit',async e=>{
    e.preventDefault();message.textContent='';if(!data)return;
    const vehicles=selected(); if (!vehicles.length) {message.textContent='Choisissez au moins un véhicule.';return;}
    try {Devis.semaines(form.date_debut.value,form.date_fin.value);} catch(err){message.textContent=err.message;return;}
    const button=form.querySelector('button[type=submit]');button.disabled=true;
    try {
      const response=await fetch('/api/demande-location',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pseudo_jeu:form.pseudo_jeu.value,pseudo_forum:form.pseudo_forum.value,forfait:form.forfait.value,deja_loues:Number(form.deja_loues.value),date_debut:form.date_debut.value,date_fin:form.date_fin.value,refs:vehicles.map(v=>String(v.ref)),estimation:calculate()})});
      const result=await response.json();if(!response.ok)throw Error(result.error||'Envoi impossible.');
      form.reset();list.querySelectorAll('input').forEach(x=>x.checked=false);estimate.textContent='Sélectionnez des véhicules et des dates.';message.textContent='Votre demande a bien été envoyée à l’équipe.';
    } catch(err){message.textContent=err.message||'Envoi impossible. Réessayez.';} finally{button.disabled=false;}
  });
})();
