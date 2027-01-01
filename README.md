# Doz React

Application pour iPhone, gratuite et utilisable hors ligne. Elle calcule les doses de réactifs de flottation en g/t et le mass pull.

- Dose (g/t) = volume (mL) ÷ temps (s) × 3,6 × concentration (g/L) ÷ tonnage alimenté (t/h)
- Mass pull (%) = concentré sec (t/h) ÷ tonnage alimenté (t/h) × 100

- Récupération (%) = c × (f − r) ÷ (f × (c − r)) × 100, avec les teneurs d’alimentation f, de concentré c et de rejets r

- Dépression CaO ou MgO (%) = 100 − mass pull × c ÷ f
- Sélectivité = récupération Cu + dépression − 100
- Nouvelle consigne de tonnage : volume (mL) = dose à garder × nouveau tonnage × temps ÷ (3,6 × concentration), soit ancien volume × nouveau tonnage ÷ ancien tonnage
- Plusieurs prélèvements : débit = volume total ÷ temps total
- Coût ($/t) = dose (g/t) ÷ 1000 × prix ($/kg)

Les données saisies restent sur le téléphone. « Sauvegarder » crée un fichier que « Restaurer » relit sans effacer l'historique présent. Après une modification, changez le numéro de `CACHE` dans `sw.js`.
