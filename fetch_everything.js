const fs = require('fs');
const path = require('path');

// La liste exacte de tes fichiers
const filesToFetch = [
  "5e-SRD-Ability-Scores.json", "5e-SRD-Alignments.json", "5e-SRD-Backgrounds.json",
  "5e-SRD-Classes.json", "5e-SRD-Conditions.json", "5e-SRD-Damage-Types.json",
  "5e-SRD-Equipment-Categories.json", "5e-SRD-Equipment.json", "5e-SRD-Feats.json",
  "5e-SRD-Features.json", "5e-SRD-Languages.json", "5e-SRD-Levels.json",
  "5e-SRD-Magic-Items.json", "5e-SRD-Magic-Schools.json", "5e-SRD-Monsters.json",
  "5e-SRD-Proficiencies.json", "5e-SRD-Races.json", "5e-SRD-Rule-Sections.json",
  "5e-SRD-Rules.json", "5e-SRD-Skills.json", "5e-SRD-Spells.json",
  "5e-SRD-Subclasses.json", "5e-SRD-Subraces.json", "5e-SRD-Traits.json",
  "5e-SRD-Weapon-Properties.json"
];

const BASE_URL = "https://raw.githubusercontent.com/5e-bits/5e-database/main/src/2014/";
const OUTPUT_DIR = path.join(__dirname, 'srd_data');

async function fetchAllData() {
  console.log("🐉 Début de l'aspiration globale du SRD 5e...");

  // Créer un dossier pour ne pas mettre le bazar à la racine
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR);
  }

  let totalItems = 0;
  let allCompendiumData = [];

  for (const filename of filesToFetch) {
    try {
      console.log(`📥 Téléchargement de ${filename}...`);
      const response = await fetch(`${BASE_URL}${filename}`);
      
      if (!response.ok) {
        console.error(`❌ Erreur 404 sur ${filename}. Fichier ignoré.`);
        continue;
      }

      const data = await response.json();
      
      // Déduire le "type" à partir du nom du fichier (ex: "5e-SRD-Spells.json" -> "Spells")
      const dataType = filename.replace('5e-SRD-', '').replace('.json', '');

      const formattedData = data.map(item => ({
        type: dataType,
        // Certains éléments n'ont pas de "name" (ex: les niveaux utilisent "level", les règles "title")
        name: item.name || item.title || item.level?.toString() || item.index || "Unknown",
        data: item
      }));

      // Sauvegarder un fichier individuel (utile si tu veux les vérifier)
      fs.writeFileSync(
        path.join(OUTPUT_DIR, `formatted_${dataType}.json`), 
        JSON.stringify(formattedData, null, 2)
      );

      // Ajouter à la liste globale
      allCompendiumData.push(...formattedData);
      totalItems += formattedData.length;

    } catch (error) {
      console.error(`❌ Erreur lors du traitement de ${filename}:`, error);
    }
  }

  // Créer LE gros fichier final avec absolument tout dedans
  fs.writeFileSync(
    path.join(__dirname, 'ultimate_srd_compendium.json'), 
    JSON.stringify(allCompendiumData, null, 2)
  );

  console.log(`\n✅ INCROYABLE ! Opération terminée.`);
  console.log(`📦 ${totalItems} éléments ont été aspirés, formatés et sauvegardés.`);
  console.log(`📁 Un dossier 'srd_data' a été créé avec les fichiers individuels.`);
  console.log(`🚀 Le fichier 'ultimate_srd_compendium.json' contient l'intégralité du jeu !`);
}

fetchAllData();