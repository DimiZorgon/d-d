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
    <aside className="w-full h-full md:w-80 bg-stone-900 border-l border-stone-800 p-6 flex flex-col z-50 relative shadow-2xl">
      <div className="flex gap-2 mb-4 shrink-0">
        <button 
          onClick={() => setTab('system')} 
          className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all border ${tab === 'system' ? 'bg-red-900 border-red-950 text-amber-50 shadow-lg' : 'bg-stone-800 border-stone-700 text-stone-400 hover:bg-stone-700'}`}
        >
          ⚔️ Combat
        </button>
        <button 
          onClick={() => setTab('chat')} 
          className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all border ${tab === 'chat' ? 'bg-red-900 border-red-950 text-amber-50 shadow-lg' : 'bg-stone-800 border-stone-700 text-stone-400 hover:bg-stone-700'}`}
        >
          💬 Chat
        </button>
      </div>
      
      <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-2 custom-scrollbar mb-4">
        {[...displayedLogs].reverse().map((log: any, i: number) => (
          <div 
            key={`${log.id}-${i}`} 
            className={`p-3 rounded border font-mono text-[11px] leading-relaxed transition-all ${i === 0 ? 'bg-red-900/20 border-red-900/30 text-amber-100 shadow-[inset_0_0_10px_rgba(153,27,27,0.1)]' : 'bg-stone-950/40 border-stone-800/50 text-stone-400'}`}
          >
            {log.message}
          </div>
        ))}
        {displayedLogs.length === 0 && (
          <div className="text-center text-stone-600 text-xs italic mt-4 font-serif">La taverne est silencieuse...</div>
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
          className="flex-1 bg-stone-950 border border-stone-800 rounded p-2 text-sm focus:outline-none focus:border-red-900/50 text-stone-300 placeholder-stone-700 shadow-inner"
        />
        <button type="submit" className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black px-4 py-2 rounded transition-all shadow-md uppercase text-[10px] tracking-widest">
          Envoyer
        </button>
      </form>
    </aside>
  );
}