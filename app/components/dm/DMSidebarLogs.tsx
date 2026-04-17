/**
 * @file DMSidebarLogs.tsx
 * Barre latérale du MD pour consigner et afficher les logs de combat ou répondre aux joueurs en chat direct.
 */
import React, { useState } from "react";

/**
 * Le panneau de chat privé / public et de logs systèmes côté MD.
 *
 * @param props.logs - Tableau des logs stockés en base (Système + Chat).
 * @param props.dmMessage - Texte tapé par le MD.
 * @param props.setDmMessage - Modification du champ d'entrée de chat.
 * @param props.handleSendLog - Callback déclenchant la soumission WebSocket / Supabase du message.
 * @returns Barre des messages.
 */
export default function DMSidebarLogs({
  logs,
  dmMessage,
  setDmMessage,
  handleSendLog
}: any) {
  const [tab, setTab] = useState<"system" | "chat">("system");

  const chatLogs = (logs || []).filter((l: any) => l.message.startsWith("🗣️") || l.message.startsWith("📢") || l.message.startsWith("🎭"));
  const systemLogs = (logs || []).filter((l: any) => !l.message.startsWith("🗣️") && !l.message.startsWith("📢") && !l.message.startsWith("🎭"));

  const displayedLogs = tab === "chat" ? chatLogs : systemLogs;

  return (
    <aside className="w-full h-full md:w-80 bg-slate-900 border-l border-purple-900/30 p-6 flex flex-col z-50 relative">
      <div className="flex gap-2 mb-4 shrink-0">
        <button 
          onClick={() => setTab('system')} 
          className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${tab === 'system' ? 'bg-purple-600 text-white shadow-lg' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
        >
          ⚔️ Combat & Dés
        </button>
        <button 
          onClick={() => setTab('chat')} 
          className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-colors ${tab === 'chat' ? 'bg-purple-600 text-white shadow-lg' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
        >
          💬 Discussion
        </button>
      </div>
      
      <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-2 custom-scrollbar mb-4">
        {[...displayedLogs].reverse().map((log: any, i: number) => (
          <div 
            key={`${log.id}-${i}`} 
            className={`p-3 rounded font-mono text-xs ${i === 0 ? 'bg-purple-900/40 border border-purple-500/30 text-purple-200' : 'bg-slate-800 text-slate-400'}`}
          >
            {log.message}
          </div>
        ))}
        {displayedLogs.length === 0 && (
          <div className="text-center text-slate-600 text-xs italic mt-4">Aucun message pour le moment.</div>
        )}
      </div>

      <form 
        onSubmit={(e) => { 
          e.preventDefault();
          handleSendLog(); 
        }} 
        className="flex gap-2 shrink-0"
      >
        <input 
          type="text" 
          value={dmMessage} 
          onChange={e => setDmMessage(e.target.value)} 
          placeholder="Message au groupe..." 
          className="flex-1 bg-slate-950 border border-slate-700 rounded p-2 text-sm focus:outline-none focus:border-purple-500 text-slate-200"
        />
        <button type="submit" className="bg-purple-700 hover:bg-purple-600 text-white font-bold px-4 py-2 rounded transition-colors">
          Envoyer
        </button>
      </form>
    </aside>
  );
}