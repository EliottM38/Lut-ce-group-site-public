(async () => {
  'use strict';
  const {applyPromotions}=await import('./promotions.mjs');
  let promoData=null;fetch('/api/public-parc',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{promoData=d;updateQuote();}).catch(()=>{});
  const form=document.querySelector('#service-form'), type=document.querySelector('#form-type'), common=document.querySelector('#form-common'), branch=document.querySelector('#form-branch'), fields=document.querySelector('#form-fields'), quote=document.querySelector('#interim-quote'), message=document.querySelector('#form-message'), submit=document.querySelector('#form-submit');
  let schema, selection=null;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function input(q){
    const id='q'+q.id, req=q.required?' required':'';
    if(['820698555','495434722','345799069','1018302223'].includes(q.id))return `<input type="hidden" id="${id}" name="${id}">`;
    if(q.type===2||q.type===3) return `<div class="form-field"><label for="${id}">${esc(q.label)}${q.required?' *':''}</label><select id="${id}" name="${id}"${req}><option value="">Choisir</option>${q.options.map(o=>`<option value="${esc(o.label)}" data-target="${esc(o.target??'')}">${esc(o.label)}</option>`).join('')}</select></div>`;
    if(q.type===4) return `<fieldset class="form-field" id="${id}"><legend>${esc(q.label)}${q.required?' *':''}</legend>${q.options.map(o=>`<label class="form-check"><input type="checkbox" name="${id}" value="${esc(o.label)}">${esc(o.label)}</label>`).join('')}</fieldset>`;
    const tag=q.type===1?'textarea':'input';return `<div class="form-field"><label for="${id}">${esc(q.label)}${q.required?' *':''}</label><${tag} id="${id}" name="${id}" ${q.type===9?'type="date"':'type="text"'} maxlength="1000"${req}></${tag}></div>`;
  }
  let memberLookupSequence=0;
  async function resolveMember(){
    const field=common.querySelector(type.value==='sal'?'#q320913023':'#q1247711229'), pseudo=field?.value.trim();
    if(!pseudo)return false;
    const sequence=++memberLookupSequence;
    try{const r=await fetch('/api/demande-location?q='+encodeURIComponent(pseudo),{cache:'no-store'});if(!r.ok)throw Error();const d=await r.json();const match=(d.membres||[]).find(m=>m.pseudo.toLocaleLowerCase('fr')===pseudo.toLocaleLowerCase('fr'));if(!match){if(sequence===memberLookupSequence)message.textContent='Pseudo jeu introuvable. Vérifiez son orthographe.';return false;}const detail=await fetch('/api/demande-location?id='+encodeURIComponent(match.id),{cache:'no-store'});if(!detail.ok)throw Error();const profile=(await detail.json()).membre;if(sequence!==memberLookupSequence||field.value.trim()!==pseudo)return false;if(!profile?.forfait)throw Error();field.value=profile.pseudo;common.querySelector(type.value==='sal'?'#q820698555':'#q345799069').value=profile.pseudo_forum||'Non renseigné';common.querySelector(type.value==='sal'?'#q495434722':'#q1018302223').value=profile.forfait;message.textContent='';updateQuote();return true;}catch(e){if(sequence===memberLookupSequence)message.textContent='Vérification du pseudo indisponible. Réessayez.';return false;}
  }
  function selectedTarget(sel){return sel?.selectedOptions?.[0]?.dataset.target || '';}
  function renderType(){ selection=null; branch.innerHTML='';fields.innerHTML='';quote.hidden=true;message.textContent='';submit.disabled=!type.value;
    common.innerHTML=type.value?schema[type.value].common.map(input).join(''):'';
    const pseudo=common.querySelector(type.value==='sal'?'#q320913023':'#q1247711229');if(pseudo){pseudo.addEventListener('input',()=>{memberLookupSequence++;common.querySelectorAll('input[type=hidden]').forEach(x=>x.value='');});pseudo.addEventListener('blur',resolveMember);}
    if(type.value==='sal') document.querySelector('#q175395662').addEventListener('change',renderSal);
    if(type.value==='pole') document.querySelector('#q980338932').addEventListener('change',renderPole);
  }
  function renderSal(){const id=selectedTarget(document.querySelector('#q175395662'));const section=schema.sal.sections[id];selection=section||null;fields.innerHTML=section?`<h2>${esc(section.title)}</h2>`+section.fields.map(input).join(''):'';}
  function renderPole(){const id=selectedTarget(document.querySelector('#q980338932')); const section=schema.pole.sections[id]; selection=null;fields.innerHTML='';quote.hidden=true;branch.innerHTML=section?section.fields.map(input).join(''):'';const control=branch.querySelector('select');if(control)control.addEventListener('change',renderService);}
  function renderService(){const sel=branch.querySelector('select');const id=selectedTarget(sel);selection=schema.pole.sections[id]||null;fields.innerHTML=selection?`<h2>${esc(selection.title)}</h2>`+(selection.description?`<p>${esc(selection.description)}</p>`:'')+selection.fields.map(input).join(''):'';
    quote.hidden=id!=='1472000115';if(!quote.hidden){fields.insertAdjacentHTML('beforeend','<div class="form-field"><label for="interim-deja">Intérimaires déjà loués (conducteurs et mécaniciens)</label><input id="interim-deja" type="number" min="0" max="10000" step="1" value="0" required></div>');updateQuote();}}
  function updateQuote(){if(quote.hidden)return null;const count=Number(document.querySelector('#q896992299')?.value),n=Number(document.querySelector('#q1293734683')?.value),deja=Number(document.querySelector('#interim-deja')?.value);if(!Number.isInteger(count)||count<1||!Number.isInteger(n)||n<1||!Number.isInteger(deja)||deja<0){quote.textContent='Indiquez le nombre d’intérimaires et la durée pour obtenir une estimation.';return null;}const x=Devis.interim({forfait:document.querySelector('#q1018302223').value,deja,demandes:count,duree:n,tarif:800});const date=document.querySelector('#q908467106')?.value;if(!date||!promoData?.promotions_disponibles){quote.textContent='Choisissez une date et attendez le chargement des promotions.';return null;}const applied=applyPromotions(x.total,promoData.promotions,'interim',date);quote.textContent=`${x.inclus} intérimaire(s) inclus · ${x.factures} facturé(s) · Estimation : ${applied.total.toLocaleString('fr-FR')} €${applied.promotions.length?' · promotions incluses':''}`;return {...x,total:applied.total};}
  form.addEventListener('input',updateQuote);form.addEventListener('change',updateQuote);
  fetch('data/formulaires.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(s=>{schema=s;type.addEventListener('change',renderType);const initial=document.body.dataset.formKind||new URLSearchParams(location.search).get('type');if(['sal','pole'].includes(initial)){type.value=initial;renderType();}}).catch(()=>{message.textContent='Le formulaire est momentanément indisponible.';type.disabled=true;});
  form.addEventListener('submit',async e=>{e.preventDefault();message.textContent='';if(!schema||!type.value)return;
    if(!await resolveMember())return;
    const all=[...schema[type.value].common,...(type.value==='pole'?schema.pole.sections[selectedTarget(document.querySelector('#q980338932'))]?.fields||[]:[]),...(selection?.fields||[])];
    if(type.value==='sal'&&!selection){message.textContent='Choisissez un type de demande.';return;}
    if(type.value==='pole'&&!branch.querySelector('select')?.value){message.textContent='Choisissez un service.';return;}
    const answers=[];for(const q of all){const nodes=[...form.querySelectorAll(`[name="q${q.id}"]`)];const value=q.type===4?nodes.filter(n=>n.checked).map(n=>n.value).join(', '):nodes[0]?.value||'';if(q.required&&!value){message.textContent='Complétez tous les champs obligatoires.';return;}answers.push({id:q.id,label:q.label,value});}
    let interim=null;if(!quote.hidden){const calc=updateQuote();if(!calc){message.textContent='Complétez les informations nécessaires au devis.';return;}const start=document.querySelector('#q908467106').value;const d=new Date(start+'T12:00:00'),today=new Date();today.setHours(12,0,0,0);const days=Math.round((d-today)/86400000);if(days<2||days>14){message.textContent='La date de début doit être comprise entre 2 et 14 jours après la demande.';return;}interim={deja:Number(document.querySelector('#interim-deja').value),nombre:Number(document.querySelector('#q896992299').value),semaines:Number(document.querySelector('#q1293734683').value)};}
    submit.disabled=true;try{const r=await fetch('/api/demande-service',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:type.value,answers,interim})});const result=await r.json();if(!r.ok)throw Error(result.error||'Envoi impossible');form.reset();common.innerHTML='';branch.innerHTML='';fields.innerHTML='';quote.hidden=true;const fixed=document.body.dataset.formKind;if(fixed){type.value=fixed;renderType();}message.textContent='Votre demande a bien été envoyée à l’équipe.';}catch(err){message.textContent=err.message||'Envoi impossible. Réessayez.';}finally{submit.disabled=false;}
  });
})();
