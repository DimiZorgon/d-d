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
      // alert("Profil mis à jour avec succès !");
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
      
      // SÉCURITÉ : Vérification stricte du type MIME
      const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
      if (!validTypes.includes(file.type)) {
         throw new Error("Format non autorisé. Seuls les JPG, PNG et WEBP sont acceptés.");
      }

      // SÉCURITÉ : Limitation de taille (ex: 2 Mo maximum)
      if (file.size > 2 * 1024 * 1024) {
         throw new Error("L'image est trop lourde (maximum 2 Mo).");
      }

      // SÉCURITÉ : Forcer l'extension en fonction du type MIME réel, ignorer le nom du fichier
      let ext = 'webp';
      if (file.type === 'image/jpeg' || file.type === 'image/jpg') ext = 'jpg';
      else if (file.type === 'image/png') ext = 'png';
      
      // On crée un nom de fichier unique avec l'ID du joueur et la date
      const fileName = `${userId}-${Date.now()}.${ext}`;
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
      // alert("Mot de passe mis à jour !");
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
    <div data-testid="div-click-settingsmodal-18" className="fixed inset-0 z-[100] bg-stone-950/80 flex items-center justify-center p-4 animate-in fade-in backdrop-blur-md" onClick={onClose}>
      <div data-testid="div-click-settingsmodal-19" className="bg-stone-900 border border-stone-800 rounded-2xl w-full max-w-3xl overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.8)] relative flex flex-col md:flex-row min-h-[500px]" onClick={e => e.stopPropagation()}>
        
        {/* Navigation Gauche */}
        <div className="w-full md:w-1/3 bg-stone-950/50 p-8 border-r border-stone-800 flex flex-col gap-3">
          <h2 className="text-2xl font-black text-amber-500 mb-8 font-serif uppercase tracking-widest">Paramètres</h2>
          <button data-testid="btn-settingsmodal-1" onClick={() => setActiveTab('profil')} className={`text-left px-5 py-4 rounded-xl font-black transition-all uppercase tracking-widest text-[10px] border ${activeTab === 'profil' ? 'bg-red-900 border-red-800 text-amber-50 shadow-lg' : 'text-stone-500 border-transparent hover:bg-stone-900 hover:text-stone-300'}`}>👤 Mon Profil</button>
          <button data-testid="btn-settingsmodal-2" onClick={() => setActiveTab('securite')} className={`text-left px-5 py-4 rounded-xl font-black transition-all uppercase tracking-widest text-[10px] border ${activeTab === 'securite' ? 'bg-red-900 border-red-800 text-amber-50 shadow-lg' : 'text-stone-500 border-transparent hover:bg-stone-900 hover:text-stone-300'}`}>🛡️ Sécurité</button>
          <div className="mt-auto pt-8">
            <button data-testid="btn-settingsmodal-3" onClick={onClose} className="w-full px-5 py-3 bg-stone-800 hover:bg-stone-700 text-stone-400 hover:text-amber-100 rounded-xl font-black transition-all uppercase tracking-widest text-[10px] border border-stone-700">Fermer</button>
          </div>
        </div>

        {/* Contenu Droite */}
        <div className="w-full md:w-2/3 p-8 max-h-[85vh] overflow-y-auto custom-scrollbar bg-stone-900/40">
          
          {activeTab === 'profil' && (
            <form data-testid="form-settingsmodal-16" onSubmit={saveProfile} className="flex flex-col gap-6 animate-in slide-in-from-right-4">
              
              {/* Upload et Aperçu de la Photo de Profil */}
              <div className="flex items-center gap-8 bg-stone-950/50 p-6 rounded-2xl border border-stone-800 mb-2 shadow-inner">
                <div className="w-24 h-24 rounded-full border-4 border-amber-900/50 bg-stone-900 shrink-0 overflow-hidden flex items-center justify-center shadow-2xl relative">
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-stone-700 font-black text-4xl">?</span>
                  )}
                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-stone-900/80 flex items-center justify-center">
                      <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] font-black text-amber-500 uppercase mb-3 tracking-widest font-serif">Sceau de l&apos;Aventurier</label>
                  <input data-testid="input-settingsmodal-7"
                    type="file"
                    id="avatar-upload"
                    accept="image/*"
                    onChange={uploadAvatar}
                    disabled={uploadingAvatar}
                    className="hidden"
                  />
                  <label
                    htmlFor="avatar-upload"
                    className={`cursor-pointer bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 px-5 py-2.5 rounded-xl font-black text-[10px] transition-all shadow-lg inline-block uppercase tracking-widest ${uploadingAvatar ? 'opacity-50 cursor-wait' : 'active:scale-95'}`}
                  >
                    {uploadingAvatar ? 'Gravure...' : '📁 Remplacer le portait'}
                  </label>
                </div>
              </div>

              <h3 className="text-lg font-black text-red-700 border-b border-stone-800 pb-2 mb-2 font-serif uppercase tracking-widest">Identité de Campagne</h3>
              
              <div>
                <label className="block text-[10px] font-black text-stone-500 uppercase mb-2 tracking-widest">Pseudo de voyageur</label>
                <input data-testid="input-settingsmodal-8" type="text" value={profile.pseudo} onChange={e => setProfile({...profile, pseudo: e.target.value})} className="w-full bg-stone-950 border border-stone-800 rounded-xl p-4 text-amber-50 focus:border-red-900 outline-none transition-all shadow-inner font-serif italic" />
                <p className="text-[10px] text-stone-600 mt-2 italic">Ce nom sera clamé dans toutes les tavernes du royaume.</p>
              </div>

              <div>
                <label className="block text-[10px] font-black text-stone-500 uppercase mb-2 tracking-widest">Vocation principale</label>
                <select data-testid="select-settingsmodal-15" value={profile.role_preference} onChange={e => setProfile({...profile, role_preference: e.target.value})} className="w-full bg-stone-950 border border-stone-800 rounded-xl p-4 text-amber-50 focus:border-red-900 outline-none transition-all shadow-inner font-serif italic">
                  <option value="joueur">⚔️ Pourfendeur de Monstres (Joueur)</option>
                  <option value="md">🏰 Conteur de Légendes (MD)</option>
                  <option value="les_deux">🎲 Maître des Destins (Les deux !)</option>
                </select>
              </div>

              <h3 className="text-lg font-black text-stone-400 border-b border-stone-800 pb-2 mb-2 mt-4 font-serif uppercase tracking-widest">Registres Civils</h3>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-stone-500 uppercase mb-2 tracking-widest">Prénom</label>
                  <input data-testid="input-settingsmodal-9" type="text" value={profile.first_name} onChange={e => setProfile({...profile, first_name: e.target.value})} className="w-full bg-stone-950 border border-stone-800 rounded-xl p-4 text-amber-50 focus:border-red-900 outline-none transition-all shadow-inner" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-stone-500 uppercase mb-2 tracking-widest">Nom</label>
                  <input data-testid="input-settingsmodal-10" type="text" value={profile.last_name} onChange={e => setProfile({...profile, last_name: e.target.value})} className="w-full bg-stone-950 border border-stone-800 rounded-xl p-4 text-amber-50 focus:border-red-900 outline-none transition-all shadow-inner" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-stone-500 uppercase mb-2 tracking-widest">Printemps (Âge)</label>
                  <input data-testid="input-settingsmodal-11" type="number" value={profile.age} onChange={e => setProfile({...profile, age: e.target.value})} className="w-full bg-stone-950 border border-stone-800 rounded-xl p-4 text-amber-50 focus:border-red-900 outline-none transition-all shadow-inner" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-stone-500 uppercase mb-2 tracking-widest">Lignage (Sexe)</label>
                  <input data-testid="input-settingsmodal-12" type="text" value={profile.sex} onChange={e => setProfile({...profile, sex: e.target.value})} className="w-full bg-stone-950 border border-stone-800 rounded-xl p-4 text-amber-50 focus:border-red-900 outline-none transition-all shadow-inner" />
                </div>
              </div>

              <button data-testid="btn-settingsmodal-4" type="submit" disabled={loading} className="w-full bg-red-900 hover:bg-red-800 text-amber-50 font-black py-4 rounded-xl mt-4 transition-all shadow-2xl uppercase tracking-widest text-xs border border-red-950 active:scale-95">
                {loading ? "Sceau en cours..." : "Graver les modifications dans la pierre"}
              </button>
            </form>
          )}

          {activeTab === 'securite' && (
            <div className="flex flex-col gap-8 animate-in slide-in-from-right-4">
              <form data-testid="form-settingsmodal-17" onSubmit={handleUpdatePassword} className="flex flex-col gap-6 bg-stone-950/50 p-8 rounded-2xl border border-stone-800 shadow-inner">
                <h3 className="text-xl font-black text-amber-100 mb-2 font-serif uppercase tracking-widest">Parchemin de Protection</h3>
                <div>
                  <label className="block text-[10px] font-black text-stone-500 uppercase mb-2 tracking-widest">Nouveau mot de passe</label>
                  <input data-testid="input-settingsmodal-13" type="password" required minLength={6} value={newPassword} onChange={e => setNewPassword(e.target.value)} className="w-full bg-stone-900 border border-stone-800 rounded-xl p-4 text-amber-100 focus:border-red-900 outline-none transition-all shadow-inner" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-stone-500 uppercase mb-2 tracking-widest">Confirmer le mot de passe</label>
                  <input data-testid="input-settingsmodal-14" type="password" required minLength={6} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="w-full bg-stone-900 border border-stone-800 rounded-xl p-4 text-amber-100 focus:border-red-900 outline-none transition-all shadow-inner" />
                </div>
                <button data-testid="btn-settingsmodal-5" type="submit" disabled={loading} className="w-full bg-stone-800 hover:bg-stone-700 text-stone-300 font-black py-4 rounded-xl transition-all border border-stone-700 mt-2 uppercase tracking-widest text-[10px]">
                  Renforcer la protection
                </button>
              </form>

              <div className="bg-red-950/20 p-8 rounded-2xl border border-red-900/30">
                <h3 className="text-lg font-black text-red-600 mb-2 font-serif uppercase tracking-widest">Vortex de l&apos;Oubli</h3>
                <p className="text-xs text-stone-500 mb-6 font-serif italic italic leading-relaxed">Cette incantation bannira votre existence à jamais. Vos compagnons ne retrouveront plus votre trace et vos actes seront effacés de l&apos;histoire.</p>
                <button data-testid="btn-settingsmodal-6" onClick={handleDeleteAccount} disabled={loading} className="bg-red-900 hover:bg-red-700 text-amber-50 font-black py-4 px-4 rounded-xl transition-all w-full uppercase tracking-[0.2em] text-[10px] border border-red-950 shadow-2xl shadow-red-950/40">
                  BANNIR MON EXISTENCE DÉFINITIVEMENT
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}