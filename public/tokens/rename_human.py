import os
import re
from collections import defaultdict

# Chemin vers ton dossier tokens
tokens_dir = "./"

print("🧹 Début du nettoyage des Humains et Humanoïdes...")

# 1. Analyser et grouper les fichiers
files = [f for f in os.listdir(tokens_dir) if f.endswith(".png") and ("human_" in f or "humanoid_" in f)]
base_name_groups = defaultdict(list)

for filename in files:
    name = filename[:-4] # Enlever .png
    
    # Étape A : Retirer le préfixe human_ ou humanoid_
    name = re.sub(r'^(human_|humanoid_)', '', name)
    
    # Étape B : Couper à partir des tags de variante (_a1, _a_, etc.)
    match = re.search(r'_(a\d+|a_)', name)
    if match:
        name = name[:match.start()]
        
    base_name_groups[name].append(filename)

# 2. Renommer les fichiers
renamed_count = 0
for base_name, original_files in base_name_groups.items():
    # S'il n'y a qu'une seule image pour ce nom (ex: priest)
    if len(original_files) == 1:
        old_file = os.path.join(tokens_dir, original_files[0])
        new_file = os.path.join(tokens_dir, f"{base_name}.png")
        if old_file != new_file and not os.path.exists(new_file):
            os.rename(old_file, new_file)
            renamed_count += 1
            print(f"✅ {original_files[0]} ➔ {base_name}.png")
            
    # S'il y en a plusieurs (ex: mage_1, mage_2, mage_3)
    else:
        for i, filename in enumerate(original_files, start=1):
            old_file = os.path.join(tokens_dir, filename)
            new_file = os.path.join(tokens_dir, f"{base_name}_{i}.png")
            if old_file != new_file and not os.path.exists(new_file):
                os.rename(old_file, new_file)
                renamed_count += 1
                print(f"✅ {filename} ➔ {base_name}_{i}.png")

print(f"\n🎉 Terminé ! {renamed_count} fichiers humains/humanoïdes ont été renommés.")
print("⚠️ Pense à relancer ton script 'clean_tokens.py' (en mode lecture seule) pour mettre à jour ton index JSON !")