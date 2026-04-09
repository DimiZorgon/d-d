import React, { useState, useEffect } from "react";
import { supabase } from "../../../lib/supabaseClient";

export default function SettingsModal({ isOpen, onClose, userId, fetchCharacters }: any) {
  const [activeTab, setActiveTab] = useState<'profil' | 'securite'>('profil');
  const [loading, setLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Stats Profil
  const [profile, setProfile] = useState({
    pseudo: "", first_name: "", last_name: "", age: "", sex: "", role_preference: "joueur", avatar_url: ""
  });

  // Stats Sécurité
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (isOpen && userId) loadProfile();
  }, [isOpen, userId]);

  const loadProfile = async () => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (data) setProfile({ ...data, age: data.age || "" });
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    const { error } = await supabase.from('profiles').upsert({
      id: userId,
      ...profile,
      age: profile.age ? parseInt(profile.age.toString()) : null,
      updated_at: new Date()
    });

    setLoading(false);
    if (error) alert("Erreur lors de la sauvegarde : " + error.message);
    else {
      alert("Profil mis à jour avec succès !");
      fetchCharacters(); // Pour rafraîchir l'affichage global de l'Auberge
    }
  };

  //  Gestion de l'upload d'image vers Supabase
  const uploadAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setUploadingAvatar(true);
      
      if (!event.target.files || event.target.files.length === 0) {
        throw new Error("Vous devez sélectionner une image.");
      }

      const file = event.target.files[0];
      const fileExt = file.name.split('.').pop();
      // On crée un nom de fichier unique avec l'ID du joueur et la date
      const fileName = `${userId}-${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      // 1. Upload du fichier dans le bucket "avatars"
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // 2. Récupération de l'URL publique de l'image
      const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);

      // 3. Mise à jour de l'état local (l'image s'affichera immédiatement)
      setProfile({ ...profile, avatar_url: data.publicUrl });

    } catch (error: any) {
      alert("Erreur lors de l'upload : " + error.message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) return alert("Les mots de passe ne correspondent pas !");
    setLoading(true);
    
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    
    setLoading(false);
    if (error) alert("Erreur : " + error.message);
    else {
      alert("Mot de passe mis à jour !");
      setNewPassword(""); setConfirmPassword("");
    }
  };

  const handleDeleteAccount = async () => {
    const confirmation = window.prompt("ATTENTION : Cette action est irréversible. Tapez 'SUPPRIMER' pour confirmer.");
    if (confirmation !== "SUPPRIMER") return;

    setLoading(true);
    const { error } = await supabase.rpc('delete_account');
    
    if (error) {
      alert("Erreur lors de la suppression : " + error.message);
      setLoading(false);
    } else {
      await supabase.auth.signOut();
      window.location.href = "/login";
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 animate-in fade-in" onClick={onClose}>
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl relative flex flex-col md:flex-row" onClick={e => e.stopPropagation()}>
        
        {/* Navigation Gauche */}
        <div className="w-full md:w-1/3 bg-slate-950 p-6 border-r border-slate-800 flex flex-col gap-2">
          <h2 className="text-xl font-black text-white mb-6">Paramètres</h2>
          <button onClick={() => setActiveTab('profil')} className={`text-left px-4 py-3 rounded-lg font-bold transition-all ${activeTab === 'profil' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>👤 Mon Profil</button>
          <button onClick={() => setActiveTab('securite')} className={`text-left px-4 py-3 rounded-lg font-bold transition-all ${activeTab === 'securite' ? 'bg-red-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>🛡️ Sécurité</button>
          <div className="mt-auto pt-6">
            <button onClick={onClose} className="w-full px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-bold transition-colors">Fermer</button>
          </div>
        </div>

        {/* Contenu Droite */}
        <div className="w-full md:w-2/3 p-6 max-h-[80vh] overflow-y-auto custom-scrollbar">
          
          {activeTab === 'profil' && (
            <form onSubmit={saveProfile} className="flex flex-col gap-4 animate-in slide-in-from-right-4">
              
              {/* Upload et Aperçu de la Photo de Profil */}
              <div className="flex items-center gap-6 bg-slate-950 p-4 rounded-xl border border-slate-800 mb-2">
                <div className="w-20 h-20 rounded-full border-4 border-slate-700 bg-slate-900 shrink-0 overflow-hidden flex items-center justify-center shadow-inner">
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-slate-600 font-black text-2xl">?</span>
                  )}
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Photo de profil</label>
                  {/* L'input file est caché, on utilise le label stylisé comme bouton */}
                  <input
                    type="file"
                    id="avatar-upload"
                    accept="image/*"
                    onChange={uploadAvatar}
                    disabled={uploadingAvatar}
                    className="hidden"
                  />
                  <label
                    htmlFor="avatar-upload"
                    className={`cursor-pointer bg-blue-900/30 text-blue-400 border border-blue-800 hover:bg-blue-800 hover:text-white px-4 py-2 rounded-lg font-bold text-sm transition-colors inline-block ${uploadingAvatar ? 'opacity-50 cursor-wait' : ''}`}
                  >
                    {uploadingAvatar ? '⏳ Chargement...' : '📁 Choisir une image'}
                  </label>
                </div>
              </div>

              <h3 className="text-lg font-bold text-blue-400 border-b border-slate-800 pb-2 mb-2">Identité Publique</h3>
              
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Pseudo de joueur</label>
                <input type="text" value={profile.pseudo} onChange={e => setProfile({...profile, pseudo: e.target.value})} placeholder="Ex: GamerDu77" className="w-full bg-slate-950 border border-slate-700 rounded p-3 text-white focus:border-blue-500 outline-none" />
                <p className="text-[10px] text-slate-500 mt-1">S'affichera à côté de vos personnages en jeu.</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Je suis plutôt...</label>
                <select value={profile.role_preference} onChange={e => setProfile({...profile, role_preference: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded p-3 text-white focus:border-blue-500 outline-none">
                  <option value="joueur">⚔️ Joueur</option>
                  <option value="md">🏰 Maître du Donjon</option>
                  <option value="les_deux">🎲 Les deux !</option>
                </select>
              </div>

              <h3 className="text-lg font-bold text-slate-300 border-b border-slate-800 pb-2 mb-2 mt-4">Informations Personnelles</h3>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Prénom</label>
                  <input type="text" value={profile.first_name} onChange={e => setProfile({...profile, first_name: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded p-3 text-white focus:border-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nom</label>
                  <input type="text" value={profile.last_name} onChange={e => setProfile({...profile, last_name: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded p-3 text-white focus:border-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Âge</label>
                  <input type="number" value={profile.age} onChange={e => setProfile({...profile, age: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded p-3 text-white focus:border-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Sexe</label>
                  <input type="text" value={profile.sex} onChange={e => setProfile({...profile, sex: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded p-3 text-white focus:border-blue-500 outline-none" />
                </div>
              </div>

              <button type="submit" disabled={loading} className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg mt-4 transition-colors">
                {loading ? "Sauvegarde..." : "Enregistrer les modifications"}
              </button>
            </form>
          )}

          {activeTab === 'securite' && (
            <div className="flex flex-col gap-8 animate-in slide-in-from-right-4">
              <form onSubmit={handleUpdatePassword} className="flex flex-col gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
                <h3 className="text-lg font-bold text-white mb-2">Changer le mot de passe</h3>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nouveau mot de passe</label>
                  <input type="password" required minLength={6} value={newPassword} onChange={e => setNewPassword(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded p-3 text-white focus:border-red-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Confirmer le mot de passe</label>
                  <input type="password" required minLength={6} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded p-3 text-white focus:border-red-500 outline-none" />
                </div>
                <button type="submit" disabled={loading} className="w-full bg-slate-700 hover:bg-slate-600 text-white font-bold py-3 rounded-lg transition-colors border border-slate-600 mt-2">
                  Mettre à jour le mot de passe
                </button>
              </form>

              <div className="bg-red-950/30 p-4 rounded-xl border border-red-900/50">
                <h3 className="text-lg font-bold text-red-500 mb-2">Zone Dangereuse</h3>
                <p className="text-sm text-slate-400 mb-4">Une fois votre compte supprimé, vos personnages et campagnes associées seront orphelins ou perdus. Il n'y a pas de retour en arrière possible.</p>
                <button onClick={handleDeleteAccount} disabled={loading} className="bg-red-700 hover:bg-red-600 text-white font-black py-2 px-4 rounded transition-colors w-full">
                  SUPPRIMER MON COMPTE DÉFINITIVEMENT
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}