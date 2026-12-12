"use client";

import React, { useState } from "react";
import { supabase } from "../../../lib/supabaseClient";

/**
 * Journal des Quêtes partagé entre le MD et les joueurs.
 * Si isDM = true, permet d'ajouter, modifier et supprimer des quêtes.
 */
export default function QuestLog({ campaign, isDM }: { campaign: any, isDM?: boolean }) {
  const quests = campaign?.quests || [];
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [questForm, setQuestForm] = useState({
    title: "",
    description: "",
    status: "active" // active | completed | failed
  });

  const resetForm = () => {
    setQuestForm({ title: "", description: "", status: "active" });
    setEditingId(null);
    setShowForm(false);
  };

  const openEditor = (quest: any) => {
    setQuestForm(quest);
    setEditingId(quest.id);
    setShowForm(true);
  };

  const handleSaveQuest = async () => {
    if (!questForm.title.trim()) return alert("Le titre est obligatoire.");

    let updatedQuests = [...quests];

    if (editingId) {
      updatedQuests = updatedQuests.map((q: any) => q.id === editingId ? { ...questForm, id: editingId } : q);
    } else {
      updatedQuests.push({ ...questForm, id: `quest-${Date.now()}` });
    }

    const { error } = await supabase.from("campaigns").update({ quests: updatedQuests }).eq("id", campaign.id);

    if (error) {
      alert("Erreur de sauvegarde : " + error.message);
    } else {
      // Notification dans le chat
      const action = editingId ? "mise à jour" : "ajoutée";
      const icon = questForm.status === "completed" ? "✅" : questForm.status === "failed" ? "❌" : "📜";
      await supabase.from("campaign_logs").insert({
        campaign_id: campaign.id,
        message: `${icon} Quête ${action} : **${questForm.title}**`
      });
      resetForm();
    }
  };

  const handleDeleteQuest = async (questId: string) => {
    if (!window.confirm("Supprimer définitivement cette quête ?")) return;
    const updatedQuests = quests.filter((q: any) => q.id !== questId);
    await supabase.from("campaigns").update({ quests: updatedQuests }).eq("id", campaign.id);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex justify-between items-center mb-4 shrink-0 px-1">
        <h3 className="text-xs font-black text-stone-500 uppercase tracking-widest font-serif">
          Journal de Quêtes
        </h3>
        {isDM && !showForm && (
          <button data-testid="btn-questlog-1"
            onClick={() => setShowForm(true)}
            className="bg-amber-900/40 hover:bg-amber-900/60 text-amber-500 border border-amber-900/50 px-2 py-1 rounded text-[10px] font-black uppercase transition-all shadow-sm"
          >
            + Nouvelle Quête
          </button>
        )}
      </div>

      {isDM && showForm && (
        <div className="bg-stone-950 border border-amber-900/50 p-3 rounded-xl mb-4 shrink-0 shadow-inner animate-in slide-in-from-top-2">
          <input data-testid="input-questlog-6"
            type="text"
            value={questForm.title}
            onChange={e => setQuestForm({ ...questForm, title: e.target.value })}
            placeholder="Titre de la quête..."
            className="w-full bg-stone-900 border border-stone-800 p-2 rounded mb-2 text-xs text-amber-100 font-bold focus:outline-none focus:border-amber-700"
          />
          <textarea
            value={questForm.description}
            onChange={e => setQuestForm({ ...questForm, description: e.target.value })}
            placeholder="Détails, objectifs, indices..."
            rows={3}
            className="w-full bg-stone-900 border border-stone-800 p-2 rounded mb-2 text-[11px] text-stone-300 focus:outline-none focus:border-amber-700 resize-none custom-scrollbar"
          />

          <div className="flex justify-between items-center mt-2">
            <select data-testid="select-questlog-7"
              value={questForm.status}
              onChange={e => setQuestForm({ ...questForm, status: e.target.value })}
              className="bg-stone-900 border border-stone-800 text-[10px] uppercase font-bold p-1.5 rounded text-stone-400 focus:outline-none"
            >
              <option value="active">En cours</option>
              <option value="completed">Terminée</option>
              <option value="failed">Échouée</option>
            </select>

            <div className="flex gap-2">
              <button data-testid="btn-questlog-2" onClick={resetForm} className="text-stone-500 hover:text-stone-300 text-[10px] font-bold px-2">Annuler</button>
              <button data-testid="btn-questlog-3" onClick={handleSaveQuest} className="bg-amber-700 hover:bg-amber-600 text-stone-950 text-[10px] font-black px-3 py-1 rounded shadow-lg uppercase tracking-widest transition-colors">
                Sauver
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-3 pr-1">
        {quests.length === 0 ? (
          <div className="text-center text-stone-600 text-xs italic mt-6 font-serif">
            Aucune quête en cours. L&apos;aventure n&apos;attend que vous !
          </div>
        ) : (
          quests.map((quest: any) => {
            const isCompleted = quest.status === "completed";
            const isFailed = quest.status === "failed";

            let bgClass = "bg-stone-950/40 border-stone-800/60";
            let icon = "📜";
            let titleClass = "text-amber-200";

            if (isCompleted) {
              bgClass = "bg-emerald-950/20 border-emerald-900/30 opacity-75";
              icon = "✅";
              titleClass = "text-emerald-400 line-through";
            } else if (isFailed) {
              bgClass = "bg-red-950/20 border-red-900/30 opacity-75";
              icon = "❌";
              titleClass = "text-red-400 line-through";
            }

            return (
              <div key={quest.id} className={`p-3 rounded-lg border transition-all ${bgClass} group`}>
                <div className="flex justify-between items-start gap-2 mb-1">
                  <h4 className={`text-xs font-black uppercase tracking-wider font-serif ${titleClass} flex items-center gap-1.5 leading-tight`}>
                    <span className="text-[10px]">{icon}</span> {quest.title}
                  </h4>

                  {isDM && (
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button data-testid="btn-questlog-4" onClick={() => openEditor(quest)} className="text-[10px] text-amber-500 hover:bg-stone-800 p-1 rounded" title="Modifier">✏️</button>
                      <button data-testid="btn-questlog-5" onClick={() => handleDeleteQuest(quest.id)} className="text-[10px] text-red-500 hover:bg-stone-800 p-1 rounded" title="Supprimer">❌</button>
                    </div>
                  )}
                </div>

                {quest.description && (
                  <p className="text-[10px] text-stone-400 whitespace-pre-wrap leading-relaxed italic pl-5">
                    {quest.description}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
