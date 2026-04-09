import React from "react";

export default function TabStash({
  campaign,
  removeFromStash
}: any) {
  return (
    <div className="max-w-4xl animate-in fade-in">
      <h1 className="text-4xl font-black text-yellow-500 mb-8 border-b border-yellow-900/50 pb-4">Coffre de Campagne</h1>
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
        <div className="flex flex-col gap-2">
          {campaign?.shared_inventory?.length === 0 && <p className="italic text-slate-600">Le coffre est vide.</p>}
          {campaign?.shared_inventory?.map((item: any, idx: number) => (
            <div key={idx} className="flex justify-between items-center bg-slate-800 p-3 rounded-lg border border-slate-700">
              <span className="font-bold text-yellow-400">{item.name}</span>
              <button onClick={() => removeFromStash(idx)} className="text-red-500 hover:text-red-400 font-bold px-2">X</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
