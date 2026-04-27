# Rapport d'Audit de Sécurité - D&D Companion App

Cet audit a été réalisé en analysant les fichiers sources du projet Next.js (dossiers `app/` et `lib/`). L'application repose fortement sur une architecture "Client-Side Rendering" couplée à Supabase (BaaS).

Voici les vulnérabilités, défauts d'architecture et points d'attention identifiés, classés par ordre de sévérité.

---

## 1. Confiance excessive accordée au client (Client-Side Trust) & IDOR
**Sévérité : Critique 🔴**

### Problème
L'intégralité de la logique de jeu (prise de dégâts, gain d'XP, gestion de l'inventaire, montées de niveau) est effectuée côté client, puis poussée directement en base de données via le client Supabase en utilisant la clé anonyme (liée à la session utilisateur).

*   **Triche triviale :** Un joueur malveillant peut ouvrir la console de son navigateur et exécuter : 
    ```javascript
    await supabase.from('characters').update({ level: 20, xp: 999999, hp: {current: 999, max: 999} }).eq('id', monId);
    ```
*   **IDOR (Insecure Direct Object Reference) / PvP non sécurisé :** Dans `app/play/page.tsx` (méthode `handleWeaponAttack`), lorsqu'un joueur attaque un autre joueur, le client exécute directement :
    ```typescript
    await supabase.from('characters').update({ hp: ... }).eq('id', tgt.id);
    ```
    *Dilemme de sécurité :* Si cette requête fonctionne, cela signifie que le Row-Level Security (RLS) de Supabase permet à n'importe quel joueur de modifier la fiche d'un autre joueur. Un attaquant pourrait réduire les PV de tous les personnages à 0. Si le RLS bloque cette action (ce qui est la norme), alors la mécanique de PvP est cassée en production.

### Remédiation
*   **Déplacer la logique sensible côté serveur :** Utilisez les **Edge Functions Supabase** ou des **RPC (Stored Procedures) Postgres** avec le paramètre `SECURITY DEFINER`.
*   Plutôt que d'envoyer le résultat du calcul (`update hp = 10`), le client doit envoyer une intention : `rpc('attack_target', { target_id: '...', weapon_id: '...' })`. Le serveur valide le jet, calcule les dégâts et met à jour la cible de façon sécurisée.
*   Assurez-vous que les politiques RLS interdisent formellement l'`UPDATE` direct sur la table `characters` pour tout enregistrement où `auth.uid() !== user_id`.

---

## 2. Téléversement de fichiers non restreint (Unrestricted File Upload) -> XSS
**Sévérité : Élevée 🟠**

### Problème
Dans `app/components/dashboard/SettingsModal.tsx` (fonction `uploadAvatar`), l'extension du fichier est extraite directement du nom du fichier fourni par l'utilisateur, sans validation de type :
```typescript
const fileExt = file.name.split('.').pop();
const fileName = `${userId}-${Date.now()}.${fileExt}`;
await supabase.storage.from('avatars').upload(filePath, file);
```
Un attaquant peut nommer son fichier `malicious.svg` ou `malicious.html` contenant du code JavaScript. Lorsque ce fichier est servi par Supabase via `getPublicUrl`, il peut être interprété par le navigateur de l'utilisateur qui l'ouvre, menant à une faille **Stored XSS** dans le contexte du domaine de stockage de Supabase.

### Remédiation
1.  **Validation côté client ET serveur :** Vérifiez le type MIME du fichier (propriété `file.type`) avant l'upload.
2.  **Configuration Supabase :** Dans le panel Supabase Storage, configurez le bucket `avatars` pour n'accepter **strictement** que les types MIME `image/jpeg`, `image/png`, `image/webp`.
3.  Forcez l'extension (ex: convertir en `.webp`) ou supprimez l'extension d'origine au profit du type MIME détecté par le navigateur/le serveur.

---

## 3. Exposition de données via le Proxy API R2
**Sévérité : Moyenne 🟡**

### Problème
L'endpoint `/api/r2/route.ts` sert de proxy pour accéder aux fichiers du bucket Cloudflare R2 en utilisant des identifiants AWS avec un accès serveur, ce qui permet de contourner les éventuelles restrictions d'un accès client.
```typescript
const key = searchParams.get('key');
// ...
const command = new GetObjectCommand({ Bucket: BUCKET_NAME, Key: key });
```
Il n'y a **aucune validation** sur le paramètre `key`. Un attaquant peut passer n'importe quelle clé valide pour télécharger **n'importe quel fichier** contenu dans le bucket `dnd-assets`. Même sans connaître la liste exacte des clés, cela expose des assets payants, d'éventuelles sauvegardes, des configurations ou toute autre donnée non destinée à être publique.

### Remédiation
Ajoutez une liste blanche de préfixes autorisés et bloquez les tentatives de Path Traversal :
```typescript
if (!key || key.includes('..')) return NextResponse.json({ error: 'Invalid key' }, { status: 400 });

// Exemple de liste blanche
const allowedPrefixes = ['maps/', 'tokens/'];
const isAllowed = allowedPrefixes.some(prefix => key.startsWith(prefix));

if (!isAllowed) {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}
```

---

## 4. Vulnérabilités IDOR mineures sur la gestion de données
**Sévérité : Moyenne 🟡**

### Problème
Dans le code de gestion (`dashboard/page.tsx` et `dm/page.tsx`), plusieurs actions modifient des entités en se basant uniquement sur des ID envoyés par le client :
*   `handleDeleteCharacter(charId, ...)` : Envoie une requête DELETE.
*   `handleLeaveCampaign(charId)` : Met à jour la campagne à `null` pour le `charId`.

Si un utilisateur intercepte et modifie sa requête réseau (via un outil comme Burp Suite ou les DevTools de son navigateur) en remplaçant son `charId` par celui d'un autre joueur, la requête Supabase sera tout de même déclenchée.

### Remédiation
La sécurité de ces accès repose **intégralement** sur vos politiques RLS (Row-Level Security) dans Supabase.
Vous devez impérativement vérifier que votre base de données possède ces règles actives :
*   `characters` -> DELETE : `(auth.uid() = user_id)`
*   `characters` -> UPDATE : `(auth.uid() = user_id)`
Si ces règles sont activées, la requête du hacker sera rejetée par Supabase. Si le RLS est désactivé, c'est une faille critique.

---

## 5. Manque de Middleware pour la protection des routes
**Sévérité : Faible 🟢 (Défaut d'architecture)**

### Problème
Actuellement, les pages privées (ex: `/dashboard`, `/play`, `/dm`) vérifient l'authentification côté client dans un `useEffect`.
```typescript
const { data: { user } } = await supabase.auth.getUser();
if (!user) router.push("/login");
```
Cette approche provoque un "flash" potentiel de la page avant la redirection. Elle expose momentanément le layout et le code frontend aux utilisateurs non authentifiés, bien que les requêtes de données vers Supabase échoueront sans session.

### Remédiation
Il est recommandé d'implémenter un fichier `middleware.ts` à la racine de Next.js en utilisant `@supabase/ssr`. Le middleware interceptera la requête côté serveur et vérifiera le cookie de session *avant* même de générer ou d'afficher la page, redirigeant instantanément l'utilisateur vers `/login` avec `NextResponse.redirect()`.

---

## Résumé des actions à entreprendre en priorité :
1. **Auditer vos politiques RLS (Row-Level Security)** sur le dashboard Supabase pour les tables clés (`characters`, `campaigns`, `campaign_logs`). C'est la protection fondamentale de votre architecture.
2. **Restreindre les types MIME acceptés** directement dans la configuration des buckets de stockage Supabase (`avatars` et `maps`).
3. **Sécuriser la route d'API proxy R2** en vérifiant le format et le préfixe du paramètre `key`.
4. (À moyen terme) **Migrer la logique de combat, de soins et de gain d'XP vers des RPC Postgres** (fonctions Supabase) afin que le serveur soit le seul arbitre des règles du jeu et valide les actions (ex: "est-ce que ce monstre peut vraiment prendre 900 dégâts par ce joueur ?").
