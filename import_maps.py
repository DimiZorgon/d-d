import os
import requests
from bs4 import BeautifulSoup
from urllib.parse import urljoin
import re

URL = "https://www.forgotten-adventures.net/battlemaps/"
SAVE_FOLDER = "./public/maps"

os.makedirs(SAVE_FOLDER, exist_ok=True)

print(f"🌍 Connexion à {URL}...")

try:
    headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
    response = requests.get(URL, headers=headers)
    response.raise_for_status()
    
    soup = BeautifulSoup(response.text, 'html.parser')
    images = soup.find_all('img')
    
    downloaded = 0
    for img in images:
        img_url = img.get('data-src') or img.get('data-lazy-src') or img.get('src')
        
        if not img_url or img_url.startswith('data:'):
            continue
            
        lower_url = img_url.lower()
        
        # FILTRE AGRESSIF : On dégage tout ce qui ressemble à l'interface du site
        mots_a_ignorer = ['logo', 'icon', 'email', 'avatar', '.svg', 'cropped', 'profile', 'quick', 'view', 'badge', 'button']
        if any(mot in lower_url for mot in mots_a_ignorer):
            continue
            
        full_url = urljoin(URL, img_url)
        
        # ASTUCE MAGIQUE : Enlever les redimensionnements WordPress (ex: "-300x300")
        # Cela force le serveur à nous donner le fichier source en Haute Définition !
        full_url = re.sub(r'-\d+x\d+(?=\.[a-zA-Z]+$)', '', full_url)
        
        file_name = full_url.split("/")[-1].split("?")[0]
        file_path = os.path.join(SAVE_FOLDER, file_name)
        
        if not os.path.exists(file_path):
            print(f"🔍 Analyse de {file_name}...")
            try:
                # On télécharge l'image
                img_response = requests.get(full_url, headers=headers)
                img_data = img_response.content
                
                # SÉCURITÉ : Si l'image fait moins de 20 Ko, c'est que c'est une icône, on jette !
                if len(img_data) > 20000: 
                    with open(file_path, 'wb') as handler:
                        handler.write(img_data)
                    downloaded += 1
                    print(f"   ✅ Map HD téléchargée !")
                else:
                    print(f"   ❌ Fichier trop petit (pas une map), ignoré.")
            except Exception as e:
                print(f"   ⚠️ Échec : {e}")
                
    print(f"\n🎉 Terminé ! {downloaded} VRAIES cartes téléchargées dans {SAVE_FOLDER}.")

except Exception as e:
    print(f"❌ Erreur critique : {e}")