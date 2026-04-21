/**
 * @file SidebarLogs.tsx
 * Barre latérale combinant le système de logs de combats et de jets de dés, avec le chat textuel commun de la campagne.
 */
import React, { useState } from "react";
import { useDiceRoller } from "../DiceProvider";

/**
 * Panneau rétractable qui encadre l'historique des actions et des messages textuels.
 *
 * @param props.campaign_id - L'identifiant de la campagne.
 * @param props.campaignLogs - Les messages système et chat poussés par la DB.
 * @param props.diceLogs - Les dés locaux lancés par le joueur si aucune campagne n'existe.
 * @param props.playerMessage - La chaîne de texte à envoyer.
 * @param props.setPlayerMessage - Fonction de setter pour le state du message textuel.
 * @param props.handleSendMessage - Soumission d'un message textuel.
 * @param props.addDiceLog - Fonction pour logger un lancer de dés.
 * @returns Le panneau des logs avec chat.
 */
export default function SidebarLogs({
  campaign_id,
  campaignLogs,
  diceLogs,
  playerMessage,
  setPlayerMessage,
  handleSendMessage,
  addDiceLog,
}: any) {
  const [tab, setTab] = useState<"system" | "chat">("system");
  const { roll3DDice } = useDiceRoller();

  const chatLogs = (campaignLogs || []).filter((l: any) => l.message.startsWith("🗣️") || l.message.startsWith("📢") || l.message.startsWith("🎭"));
  const systemLogs = (campaignLogs || []).filter((l: any) => !l.message.startsWith("🗣️") && !l.message.startsWith("📢") && !l.message.startsWith("🎭"));

  const displayedLogs = tab === "chat" ? chatLogs : systemLogs;

  return (
    <div className="w-full h-full flex flex-col gap-4">
      <section className="bg-stone-900/90 p-4 rounded-xl shadow-2xl border border-stone-800 text-center backdrop-blur-md">
        <h2 className="text-xs font-black text-stone-500 uppercase mb-3 tracking-widest font-serif">Trousse à Dés</h2>
        <div className="flex flex-wrap gap-2 justify-center">
          {[4, 6, 8, 10, 12, 20, 100].map((s) => (
            <button
              key={s}
              onClick={async () => {
                const res = await roll3DDice(`1d${s}`);
                addDiceLog(`Jet de d${s} : ${res}`);
              }}
              className="w-10 h-10 bg-red-900 hover:bg-red-800 rounded-lg font-black text-sm border border-red-950 text-amber-50 shadow-lg hover:-translate-y-0.5 transition-all active:scale-90"
            >
              d{s}
            </button>
          ))}
        </div>
      </section>

      <div className="bg-stone-900/90 p-6 rounded-xl shadow-2xl border border-stone-800 flex-1 flex flex-col max-h-[600px] backdrop-blur-md">

        {campaign_id && (
          <div className="flex gap-2 mb-4 shrink-0 bg-stone-950 p-1 rounded-lg border border-stone-800">
            <button
              onClick={() => setTab('system')}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-md transition-all ${tab === 'system' ? 'bg-red-900 text-amber-50 shadow-lg' : 'text-stone-500 hover:text-stone-300'}`}
            >
              ⚔️ Système
            </button>
            <button
              onClick={() => setTab('chat')}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-md transition-all ${tab === 'chat' ? 'bg-red-900 text-amber-50 shadow-lg' : 'text-stone-500 hover:text-stone-300'}`}
            >
              💬 Chat
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2 overflow-y-auto pr-2 flex-1 custom-scrollbar mb-4">
          {campaign_id ? (
            displayedLogs.map((log: any, i: number) => (
              <div
                key={log.id}
                className={`p-3 rounded font-mono text-[11px] leading-relaxed ${i === 0 ? "bg-red-900/40 text-amber-50 border border-red-900/30" : "bg-stone-950/40 text-stone-300 border border-stone-800/50"
                  }`}
              >
                {log.message}
              </div>
            ))
          ) : (
            diceLogs.map((log: any, i: number) => (
              <div
                key={i}
                className={`p-3 rounded font-mono text-[11px] leading-relaxed ${i === 0 ? "bg-red-900/40 text-amber-50 border border-red-900/30" : "bg-stone-950/40 text-stone-300 border border-stone-800/50"
                  }`}
              >
                {log}
              </div>
            ))
          )}
          {campaign_id && displayedLogs.length === 0 && (
            <div className="text-center text-stone-500 text-xs italic mt-6 font-serif">Aucune légende n'est encore écrite...</div>
          )}
        </div>

        {campaign_id && (
          <form onSubmit={handleSendMessage} className="flex gap-2 pt-3 border-t border-stone-800">
            <input
              type="text"
              value={playerMessage}
              onChange={(e) => setPlayerMessage(e.target.value)}
              placeholder="Parler au groupe..."
              className="flex-1 bg-stone-950 border border-stone-800 rounded-lg p-2.5 text-xs text-stone-200 focus:outline-none focus:border-red-900/50 transition-all font-serif italic"
            />
            <button type="submit" className="bg-red-900 hover:bg-red-800 px-4 py-2 rounded-lg font-black text-[10px] uppercase tracking-widest text-amber-50 transition-all active:scale-95 border border-red-950">
              Envoyer
            </button>
          </form>
        )}
      </div>
    </div>
  );
}