import React from "react";
import { rollDice } from "../../../lib/dndMath";

export default function SidebarLogs({
  campaign_id,
  campaignLogs,
  diceLogs,
  playerMessage,
  setPlayerMessage,
  handleSendMessage,
  addDiceLog,
}: any) {
  return (
    <div className="w-full md:w-80 flex flex-col gap-4">
      <section className="bg-slate-800 p-4 rounded-xl shadow-2xl border border-slate-700 text-center">
        <h2 className="text-sm font-bold text-slate-400 uppercase mb-3">Trousse à Dés</h2>
        <div className="flex flex-wrap gap-2 justify-center">
          {[4, 6, 8, 10, 12, 20, 100].map((s) => (
            <button
              key={s}
              onClick={() => addDiceLog(`Jet de d${s} : ${rollDice(s)}`)}
              className="w-10 h-10 bg-purple-700 hover:bg-purple-600 rounded-lg font-black text-sm border border-purple-500 text-white shadow hover:-translate-y-1 transition-transform"
            >
              d{s}
            </button>
          ))}
        </div>
      </section>

      <div className="bg-slate-800 p-6 rounded-xl shadow-2xl border border-slate-700 flex-1 flex flex-col max-h-[600px]">
        <h2 className="text-xl font-bold mb-4 border-b border-slate-600 pb-2">Journal de Table</h2>
        <div className="flex flex-col gap-2 overflow-y-auto pr-2 flex-1 custom-scrollbar mb-4">
          {campaign_id ? (
            campaignLogs.map((log: any, i: number) => (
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
