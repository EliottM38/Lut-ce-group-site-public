-- Vérifier les véhicules concernés avant de lancer la mise à jour.
select id, ref, marque, modele, categorie
from public.parc_vehicules
where lower(trim(marque)) = 'vdl' and trim(modele) ~* '^fdd2([[:space:]-]|$)'
order by ref;

-- Les FDD2 sont des cars et relèvent de la catégorie « LE & Cars ».
update public.parc_vehicules
set categorie = 'LE & Cars'
where lower(trim(marque)) = 'vdl'
  and trim(modele) ~* '^fdd2([[:space:]-]|$)'
  and categorie is distinct from 'LE & Cars';
