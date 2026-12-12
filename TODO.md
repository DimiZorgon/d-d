# Tâches & Bugs à corriger (D&D Compagnon)

Ce fichier sert de pense-bête pour les implémentations et corrections futures. 
Cochez les cases au fur et à mesure que les problèmes sont résolus.

## Mécaniques de jeu
- [x] Loot des monstres (génération et proximité testées; transaction Supabase à valider en campagne)
- [x] Portée des armes et sélection sur carte (tests unitaires; parcours campagne à valider)
- [x] Retirer les sorts du joueur par le MD
- [x] Gestion des slots (lancement, repos court et repos long testés)

## Ergonomie & UX
- [x] Basculer automatiquement vers la carte pour choisir une cible d'attaque ou de sort (parcours campagne à valider)
- [x] Afficher les sorts et armes du joueur dans les onglets Grimoire et Armurerie du MD

## Bugs
- [ ] La page client se ferme toute seule (à reproduire avec un scénario utilisateur stable).

## Qualité technique
- [ ] Corriger le lint global (375 erreurs et 84 avertissements au 12/12/2026).

## Audit des sorts
- [ ] Vérifier individuellement les 319 sorts SRD; les métadonnées sont recensées, mais les effets complexes restent à tester ou automatiser.
