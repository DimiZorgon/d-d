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
      <section className="bg-slate-800 p-4 rounded-xl shadow-2xl border border-slate-700 text-center">
        <h2 className="text-sm font-bold text-slate-400 uppercase mb-3">Trousse à Dés</h2>
        <div className="flex flex-wrap gap-2 justify-center">
          {[4, 6, 8, 10, 12, 20, 100].map((s) => (
            <button
              key={s}
              onClick={async () => {
                const res = await roll3DDice(`1d${s}`);
                addDiceLog(`Jet de d${s} : ${res}`);
              }}
              className="w-10 h-10 bg-purple-700 hover:bg-purple-600 rounded-lg font-black text-sm border border-purple-500 text-white shadow hover:-translate-y-1 transition-transform"
            >
              d{s}
            </button>
          ))}
        </div>
      </section>

      <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 flex-1 flex flex-col max-h-[600px]">
        
        {campaign_id && (
          <div className="flex gap-2 mb-4 shrink-0">
            <button 
              onClick={() => setTab('system')} 
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${tab === 'system' ? 'bg-blue-600 text-white shadow-lg' : 'bg-slate-900 text-slate-400 hover:bg-slate-700'}`}
            >
              ⚔️ Combat & Dés
            </button>
            <button 
              onClick={() => setTab('chat')} 
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${tab === 'chat' ? 'bg-blue-600 text-white shadow-lg' : 'bg-slate-900 text-slate-400 hover:bg-slate-700'}`}
            >
              💬 Discussion
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2 overflow-y-auto pr-2 flex-1 custom-scrollbar mb-4">
          {campaign_id ? (
            displayedLogs.map((log: any, i: number) => (
              <div
                key={log.id}
                className={`p-3 rounded font-mono text-xs ${
                  i === 0 ? "bg-blue-900/50 text-blue-200 border border-blue-800/50" : "bg-slate-700 text-slate-300"
                }`}
              >
                {log.message}
              </div>
            ))
          ) : (
            diceLogs.map((log: any, i: number) => (
              <div
                key={i}
                className={`p-3 rounded font-mono text-xs ${
                  i === 0 ? "bg-blue-900/50 text-blue-200 border border-blue-800/50" : "bg-slate-700 text-slate-300"
                }`}
              >
                {log}
              </div>
            ))
          )}
          {campaign_id && displayedLogs.length === 0 && (
            <div className="text-center text-slate-500 text-xs italic mt-4">Aucun message.</div>
          )}
        </div>

        {campaign_id && (
          <form onSubmit={handleSendMessage} className="flex gap-2 pt-2 border-t border-slate-700">
            <input
              type="text"
              value={playerMessage}
              onChange={(e) => setPlayerMessage(e.target.value)}
              placeholder="Parler au groupe..."
              className="flex-1 bg-slate-900 border border-slate-600 rounded p-2 text-xs focus:outline-none focus:border-blue-500"
            />
            <button type="submit" className="bg-blue-600 hover:bg-blue-500 px-3 py-2 rounded font-bold text-xs text-white transition-colors">
              Envoyer
            </button>
          </form>
        )}
      </div>
    </div>
  );
}