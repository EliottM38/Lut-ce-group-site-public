# Lutèce Group — site public

Le catalogue lit uniquement la table `parc_vehicules` du projet Supabase partagé avec l'espace de gestion, en ne sélectionnant que les véhicules publiés. Cette table est créée vide et aucune donnée historique n'est importée. Les photos de modèles sont gérées depuis l'espace de gestion. Les visuels du site, tarifs et liens restent stockés dans Supabase.

Configurer `SUPABASE_URL` et `SUPABASE_SECRET_KEY` côté serveur Vercel. Voir le guide `README-PARC-MANUEL.md` fourni avec les deux projets pour les migrations, le déploiement et les vérifications. Aucune clé Transport Manager n'est nécessaire sur le site public.

### Icônes de l’accueil

Les icônes animées de l’accueil et de l’en-tête proviennent d’[Animate UI](https://animate-ui.com/docs/icons/lucide-icons) ; les pictogrammes non disponibles dans son catalogue sont issus de Lucide. Leur licence se trouve dans `ANIMATE-UI-LICENSE.md`. Le site utilise le fichier compilé `js/animate-icons.js` ; pour le reconstruire après une modification, installer les dépendances avec `npm ci` puis exécuter `npm run build:icons`. La commande télécharge les composants Animate UI et vérifie leur empreinte avant compilation.
