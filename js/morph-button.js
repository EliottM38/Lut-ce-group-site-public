/* Un même bouton accompagne l'envoi sans masquer son résultat. */
(function(){'use strict';
 const labels={loading:'Envoi en cours',success:'Demande envoyée',error:'Réessayer'};
 function set(button,state){if(!button)return;clearTimeout(button._morphTimer);if(!button.dataset.morphLabel)button.dataset.morphLabel=button.textContent.trim();button.classList.add('morph-button');button.dataset.state=state;button.textContent=labels[state]||button.dataset.morphLabel;button.setAttribute('aria-busy',state==='loading'?'true':'false');if(state==='success'||state==='error')button._morphTimer=setTimeout(()=>{button.dataset.state='idle';button.textContent=button.dataset.morphLabel;},3500);}
 window.MorphButton={set};
})();
