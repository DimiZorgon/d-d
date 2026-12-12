/**
 * @file SheetHeader.tsx
 * En-tête de la fiche de personnage : Avatar, Niveau, XP et Devises.
 */
import React, { useState } from "react";
import { supabase } from "../../../../lib/supabaseClient";
import { XP_THRESHOLDS } from "../constants";

export default function SheetHeader({
  character,
  characterStore,
  triggerLevelUpModal
}: any) {
  const { name, level, xp, currency, avatarUrl, updateProfile } = characterStore;
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(name || "");
  const [editBg, setEditBg] = useState(characterStore.details?.background || "");

  const prevXpThreshold = XP_THRESHOLDS[level - 1] || 0;
  const nextXpThreshold = XP_THRESHOLDS[level] || XP_THRESHOLDS[19];
  const canLevelUp = xp >= nextXpThreshold && level < 20;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const fileName = `${Date.now()}-${Math.random()}.${file.name.split('.').pop()}`;
      const { error } = await supabase.storage.from('avatars').upload(fileName, file);
      if (!error) {
        const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
        await updateProfile({ avatarUrl: data.publicUrl });
      }
    }
  };

  const handleSave = async () => {
    await updateProfile({ name: editName, background: editBg });
    setIsEditing(false);
  };

  return (
    <header className="border-b border-stone-800 pb-4 mb-6 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
      {/* Bannière Forme Sauvage */}
      {characterStore.details?.beast_name && (
        <div className="w-full mb-4 bg-green-950/60 border border-green-700/50 rounded-xl px-4 py-3 flex items-center justify-between gap-4 shadow-inner">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🐻</span>
            <div>
              <p className="text-xs text-green-400 font-black uppercase tracking-widest">Forme Sauvage active</p>
              <p className="text-sm font-bold text-green-200">{characterStore.details.beast_name}</p>
            </div>
          </div>
          <button data-testid="btn-sheetheader-1"
            onClick={async () => {
              await characterStore.revertWildShape();
            }}
            className="text-[10px] font-black px-3 py-2 rounded-lg bg-green-900 border border-green-800 hover:bg-green-800 text-green-100 transition-all active:scale-95 whitespace-nowrap"
          >
            🧝 Reprendre forme normale
          </button>
        </div>
      )}
      <div className="flex min-w-0 w-full md:w-auto items-center gap-3 sm:gap-4">
        <div className="relative group w-20 h-20 rounded-full border-2 border-stone-700 overflow-hidden bg-stone-950 shrink-0">
          {avatarUrl ? (
            <img src={avatarUrl} className="w-full h-full object-cover" alt="Avatar" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-3xl">👤</div>
          )}
          <label className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
            <span className="text-xs font-bold text-white text-center">Changer<br />Avatar</span>
            <input data-testid="input-sheetheader-5" type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
          </label>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          {isEditing ? (
            <div className="flex flex-col gap-2">
              <input data-testid="input-sheetheader-6" value={editName} onChange={e => setEditName(e.target.value)} className="bg-stone-950 text-amber-100 font-bold px-2 py-1 rounded border border-stone-800" />
              <input data-testid="input-sheetheader-7" value={editBg} onChange={e => setEditBg(e.target.value)} className="bg-stone-950 text-stone-400 px-2 py-1 rounded border border-stone-800 text-sm" placeholder="Historique..." />
              <button data-testid="btn-sheetheader-2" onClick={handleSave} className="bg-green-600 text-white text-xs px-2 py-1 rounded font-bold w-fit">Sauvegarder</button>
            </div>
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="min-w-0 break-words text-xl sm:text-3xl font-bold font-serif text-red-500">{name}</h1>
                <button data-testid="btn-sheetheader-3" onClick={() => setIsEditing(true)} className="h-10 w-10 shrink-0 text-stone-500 hover:text-amber-100 text-sm" title="Modifier le profil" aria-label="Modifier le profil">✏️</button>
              </div>
              <div className="flex min-w-0 flex-col items-start gap-2 mt-1">
                <p className="text-sm sm:text-base text-stone-400 font-bold break-words">{characterStore.details?.background || 'Aventurier'} • {characterStore.class} - Niv {level}</p>

                <div className="flex w-full max-w-48 flex-col relative">
                  <div className="w-full bg-stone-950 rounded-full h-2.5 overflow-hidden border border-stone-800 shadow-inner mb-1">
                    <div
                      className="bg-amber-600 h-full rounded-full transition-all duration-1000 shadow-[0_0_10px_rgba(217,119,6,0.8)]"
                      style={{ width: `${Math.min(100, Math.max(0, ((xp - prevXpThreshold) / (nextXpThreshold - prevXpThreshold)) * 100))}%` }}
                    ></div>
                  </div>
                  {canLevelUp && (
                    <button data-testid="btn-sheetheader-4" onClick={triggerLevelUpModal} className="w-full mt-1 bg-amber-500 hover:bg-amber-400 text-stone-950 text-[10px] font-black py-1.5 rounded shadow animate-pulse uppercase tracking-widest transition-colors">⭐ Niveau {level + 1} !</button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex w-full sm:w-auto bg-stone-950/80 rounded-lg border border-stone-800 p-1.5 sm:p-2 gap-1 sm:gap-3 shadow-inner relative mt-4 md:mt-0 backdrop-blur-sm">
        {['pc', 'pa', 'pe', 'po', 'pp'].map((coin) => (
          <div key={coin} className="flex min-w-0 flex-1 sm:flex-none flex-col items-center">
            <span className={`text-[10px] font-black uppercase ${coin === 'po' ? 'text-amber-500' : coin === 'pp' ? 'text-stone-100' : coin === 'pa' ? 'text-stone-300' : coin === 'pe' ? 'text-stone-500 opacity-60' : 'text-orange-900'}`}>{coin}</span>
            <span className="w-8 sm:w-10 bg-transparent text-center font-mono text-sm text-stone-200 block py-0.5">{currency?.[coin as keyof typeof currency] || 0}</span>
          </div>
        ))}
      </div>
    </header>
  );
}
