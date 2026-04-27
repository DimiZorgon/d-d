-- Fichier: fix_rls.sql
-- Description: Script de remédiation pour verrouiller les failles de sécurité de la base de données.
-- Instructions: Exécutez ce script dans l'éditeur SQL de votre tableau de bord Supabase.

-- ==========================================
-- 1. SÉCURISATION DE LA TABLE CHARACTERS
-- ==========================================

-- Suppression des anciennes règles permissives dangereuses
DROP POLICY IF EXISTS "Modification Propriétaire ou Allié" ON public.characters;
DROP POLICY IF EXISTS "Update characters" ON public.characters;
DROP POLICY IF EXISTS "Les utilisateurs gèrent leurs propres personnages" ON public.characters;
DROP POLICY IF EXISTS "Les MD modifient les persos de leur campagne" ON public.characters;
DROP POLICY IF EXISTS "Suppression personnages propre" ON public.characters;
DROP POLICY IF EXISTS "Suppression réservée au propriétaire" ON public.characters;
DROP POLICY IF EXISTS "Création réservée au propriétaire" ON public.characters;

-- Nouvelles règles
-- A. Seul le propriétaire du compte peut créer son personnage
CREATE POLICY "Création réservée au propriétaire" ON public.characters FOR INSERT 
WITH CHECK (auth.uid() = user_id);

-- B. Le propriétaire peut supprimer son personnage
CREATE POLICY "Propriétaire peut delete son perso" ON public.characters FOR DELETE 
USING (auth.uid() = user_id);

-- C. UPDATE - Qui peut modifier un personnage ?
CREATE POLICY "Update sécurisé (Proprio, MD, Membres Campagne)" ON public.characters FOR UPDATE 
USING (
  (auth.uid() = user_id) -- Le propriétaire
  OR 
  (campaign_id IN (SELECT id FROM public.campaigns WHERE user_id = auth.uid())) -- Le MD de la campagne actuelle
  OR 
  (campaign_id IN (SELECT campaign_id FROM public.characters WHERE user_id = auth.uid() AND campaign_id IS NOT NULL)) -- Un joueur de la campagne
)
WITH CHECK (
  (auth.uid() = user_id) -- Le propriétaire peut modifier n'importe quoi (y compris rejoindre ou quitter)
  OR 
  -- Le MD peut modifier tant que le perso reste dans sa campagne, OU s'il l'expulse (campaign_id = null)
  (campaign_id IN (SELECT id FROM public.campaigns WHERE user_id = auth.uid()) OR campaign_id IS NULL)
  OR 
  -- Les autres joueurs ne peuvent modifier que si le perso RESTE dans la campagne
  (campaign_id IN (SELECT campaign_id FROM public.characters WHERE user_id = auth.uid() AND campaign_id IS NOT NULL))
);


-- ==========================================
-- 2. SÉCURISATION DE LA TABLE CAMPAIGNS
-- ==========================================

-- Suppression des anciennes règles permissives dangereuses
DROP POLICY IF EXISTS "Modif membres" ON public.campaigns;
DROP POLICY IF EXISTS "Update campaigns" ON public.campaigns;
DROP POLICY IF EXISTS "Les MD peuvent modifier leurs campagnes" ON public.campaigns;

-- Nouvelles règles
-- Le MD modifie toute sa campagne. Les joueurs peuvent modifier (pour avancer le tour de jeu / coffre partagé).
CREATE POLICY "Update sécurisé de la campagne" ON public.campaigns FOR UPDATE
USING (
  (auth.uid() = user_id) -- Le MD (propriétaire de la campagne)
  OR
  (id IN (SELECT campaign_id FROM public.characters WHERE user_id = auth.uid() AND campaign_id IS NOT NULL)) -- Un joueur dans cette campagne
);


-- ==========================================
-- 3. SÉCURISATION DE LA TABLE CAMPAIGN_LOGS
-- ==========================================

-- Suppression des anciennes règles permissives
DROP POLICY IF EXISTS "Insert logs" ON public.campaign_logs;
DROP POLICY IF EXISTS "Ecriture des logs" ON public.campaign_logs;

-- Nouvelles règles
-- Seuls les participants de la campagne (MD ou Joueurs) peuvent insérer des logs
CREATE POLICY "Participants écrivent des logs" ON public.campaign_logs FOR INSERT 
WITH CHECK (
  (campaign_id IN (SELECT id FROM public.campaigns WHERE user_id = auth.uid())) -- Le MD
  OR 
  (campaign_id IN (SELECT campaign_id FROM public.characters WHERE user_id = auth.uid() AND campaign_id IS NOT NULL)) -- Les joueurs
);

-- Le MD doit pouvoir supprimer les logs pour pouvoir supprimer sa campagne
CREATE POLICY "MD supprime les logs" ON public.campaign_logs FOR DELETE
USING (
  campaign_id IN (SELECT id FROM public.campaigns WHERE user_id = auth.uid())
);


-- ==========================================
-- 4. POLITIQUES DE LECTURE (SELECT)
-- ==========================================
-- On utilise des règles plus strictes pour la vie privée, tout en permettant au jeu de fonctionner.

-- Suppression des anciennes règles pour repartir sur une base propre
DROP POLICY IF EXISTS "Lecture pour tous les connectés" ON public.characters;
DROP POLICY IF EXISTS "Les MD voient les persos de leur campagne" ON public.characters;
DROP POLICY IF EXISTS "Lecture des personnages pour tous" ON public.characters;
DROP POLICY IF EXISTS "Lecture des personnages" ON public.characters;

DROP POLICY IF EXISTS "Lecture campagnes" ON public.campaigns;
DROP POLICY IF EXISTS "Les MD peuvent voir leurs campagnes" ON public.campaigns;
DROP POLICY IF EXISTS "Lecture des campagnes pour tous" ON public.campaigns;
DROP POLICY IF EXISTS "Lecture des campagnes" ON public.campaigns;

DROP POLICY IF EXISTS "Lecture des logs" ON public.campaign_logs;
DROP POLICY IF EXISTS "Lecture des logs pour tous" ON public.campaign_logs;

-- A. Lecture des personnages : Seulement le propriétaire, le MD de la campagne, ou les alliés de la même campagne.
CREATE POLICY "Lecture des personnages" ON public.characters FOR SELECT 
USING (
  (auth.uid() = user_id) 
  OR (campaign_id IN (SELECT id FROM public.campaigns WHERE user_id = auth.uid())) 
  OR (campaign_id IN (SELECT campaign_id FROM public.characters WHERE user_id = auth.uid() AND campaign_id IS NOT NULL))
);

-- B. Lecture des campagnes : Nécessaire pour tout utilisateur connecté afin de pouvoir "rejoindre" via un code.
-- On restreint aux utilisateurs authentifiés.
CREATE POLICY "Lecture des campagnes" ON public.campaigns FOR SELECT 
USING (auth.uid() IS NOT NULL);

-- C. Lecture des logs : Réservé au MD et aux joueurs de la campagne.
CREATE POLICY "Lecture des logs" ON public.campaign_logs FOR SELECT 
USING (
  (campaign_id IN (SELECT id FROM public.campaigns WHERE user_id = auth.uid())) 
  OR (campaign_id IN (SELECT campaign_id FROM public.characters WHERE user_id = auth.uid() AND campaign_id IS NOT NULL))
);


-- ==========================================
-- 5. VERROUILLAGE DES RÔLES PAR DÉFAUT
-- ==========================================
-- Assure que les tables ont bien le RLS d'activé (au cas où il aurait été désactivé manuellement)
ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_logs ENABLE ROW LEVEL SECURITY;
