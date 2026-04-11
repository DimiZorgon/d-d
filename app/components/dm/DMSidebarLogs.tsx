import React from "react";

export default function DMSidebarLogs({
  logs,
  dmMessage,
  setDmMessage,
  handleSendLog
}: any) {
  return (
    <aside className="w-full h-full md:w-80 bg-slate-900 border-l border-purple-900/30 p-6 flex flex-col z-50 relative">
      <h2 className="text-xl font-black text-purple-500 mb-4 uppercase tracking-widest border-b border-purple-900/30 pb-2 shrink-0">
        Journal de Table
      </h2>
      
      <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-2 custom-scrollbar mb-4">
        {[...(logs || [])].reverse().map((log: any, i: number) => (
          <div 
            key={`${log.id}-${i}`} 
            className={`p-3 rounded font-mono text-xs ${i === 0 ? 'bg-purple-900/40 border border-purple-500/30 text-purple-200' : 'bg-slate-800 text-slate-400'}`}
          >
            {log.message}
          </div>
        ))}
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