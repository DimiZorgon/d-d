import os
import json

# Chemins relatifs
tokens_dir = "./public/tokens"
output_json = "./lib/token_index.json"

print("🔍 Analyse du dossier tokens (Mode lecture seule)...")

# 1. Vérifier si le dossier existe
if not os.path.exists(tokens_dir):
    print(f"❌ Erreur : Le dossier {tokens_dir} est introuvable.")
    exit()

# 2. Lister tous les fichiers .png présents
# On récupère les noms bruts, tels qu'ils sont sur ton disque
tokens_list = [f for f in os.listdir(tokens_dir) if f.endswith(".png")]

# 3. Créer le dossier lib s'il n'existe pas
os.makedirs(os.path.dirname(output_json), exist_ok=True)

# 4. Sauvegarder la liste dans le JSON
with open(output_json, "w", encoding="utf-8") as f:
    json.dump(tokens_list, f, ensure_ascii=False, indent=2)

print(f"✅ Terminé ! Le fichier {output_json} a été mis à jour.")
print(f"📦 {len(tokens_list)} fichiers indexés.")
print("⚠️  Note : Aucun fichier n'a été renommé ou supprimé dans public/tokens.")