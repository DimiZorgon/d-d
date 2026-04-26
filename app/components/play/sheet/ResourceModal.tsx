import React, { useState, useEffect } from "react";
import { supabase } from "../../../../lib/supabaseClient";

interface ResourceModalProps {
  resource: any;
  onClose: () => void;
  onConfirm: (actionData: any) => void;
  campaign_id?: string;
  myId?: string;
  campaign?: any; // ← nouveau
}

export default function ResourceModal({ resource, onClose, onConfirm, campaign_id, myId, campaign }: ResourceModalProps) {
  const [pointsToSpend, setPointsToSpend] = useState(1);
  const [targetId, setTargetId] = useState<string>(myId || "");
  const [targetCombatantId, setTargetCombatantId] = useState<string>("");
  const [actionChoice, setActionChoice] = useState<string>("");
  const [players, setPlayers] = useState<any[]>([]);

  useEffect(() => {
    // Si c'est Lay on Hands ou Bardic Inspiration, on charge les joueurs potentiels
    if (resource.id === "lay_on_hands" || resource.id === "bardic_inspiration") {
      const fetchPlayers = async () => {
        // Récupérer les autres joueurs pour le ciblage
        if (campaign_id) {
          const { data } = await supabase.from('characters').select('id, name, hp, class, avatar_url').eq('campaign_id', campaign_id);
          if (data) {
             setPlayers(data);
          }
        }
      };
      fetchPlayers();
    }
  }, [resource.id]);

  if (!resource) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-stone-900 border border-stone-700 shadow-2xl rounded-2xl w-full max-w-md overflow-hidden flex flex-col">
        <header className="bg-stone-950 p-4 border-b border-stone-800">
          <h2 className="text-xl font-black font-serif text-amber-500 uppercase">{resource.name}</h2>
          <p className="text-stone-400 text-xs mt-1">
            Points disponibles : <strong className="text-amber-100">{resource.current}</strong> / {resource.max}
          </p>
        </header>

        <div className="p-6 flex flex-col gap-4 text-stone-300">
          {resource.id === "ki" && (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold mb-2">Quelle technique martiale voulez-vous utiliser ? (Coût : 1 Ki)</p>
              <button 
                onClick={() => setActionChoice("flurry")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "flurry" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">👊 Déluge de coups</div>
                <div className="text-xs text-stone-400 mt-1">Immédiatement après l'action Attaquer, portez deux attaques à mains nues en action bonus.</div>
              </button>
              <button 
                onClick={() => setActionChoice("patient_defense")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "patient_defense" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">🛡️ Défense patiente</div>
                <div className="text-xs text-stone-400 mt-1">Prenez l'action Esquive en action bonus à ce tour.</div>
              </button>
              <button 
                onClick={() => setActionChoice("step_of_the_wind")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "step_of_the_wind" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">💨 Déplacement aérien</div>
                <div className="text-xs text-stone-400 mt-1">Prenez l'action Se Désengager ou Foncer en action bonus et doublez votre distance de saut.</div>
              </button>
            </div>
          )}

          {resource.id === "lay_on_hands" && (
            <div className="flex flex-col gap-4">
              <label className="text-sm font-bold">Points à dépenser pour soigner :</label>
              <div className="flex items-center gap-4">
                <input 
                  type="range" 
                  min="1" 
                  max={resource.current} 
                  value={pointsToSpend} 
                  onChange={(e) => setPointsToSpend(parseInt(e.target.value))}
                  className="flex-1 accent-amber-600"
                />
                <span className="text-2xl font-black text-amber-500 w-12 text-center">{pointsToSpend}</span>
              </div>
              <p className="text-xs text-stone-400">Pour soigner un poison ou une maladie, dépensez 5 points.</p>
              
              <div className="mt-4">
                <label className="text-sm font-bold block mb-2">Cible :</label>
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto custom-scrollbar">
                  {players.map((p: any) => (
                    <button 
                      key={p.id}
                      onClick={() => setTargetId(p.id)}
                      className={`flex flex-col items-start p-2 rounded border transition-all ${targetId === p.id ? 'bg-amber-900/40 border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.2)]' : 'bg-stone-800 border-stone-700 hover:border-amber-700'}`}
                    >
                      <span className="font-bold text-amber-100 text-sm truncate w-full">{p.id === myId ? "Moi-même" : p.name}</span>
                      <span className="text-[10px] text-stone-400">PV: {typeof p.hp === 'object' ? p.hp.current : p.hp} / {typeof p.hp === 'object' ? p.hp.max : '?'}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          
          {resource.id === "bardic_inspiration" && (
            <div className="flex flex-col gap-4">
              <p className="text-sm font-bold mb-2">À qui voulez-vous donner l'Inspiration Bardique ?</p>
              <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto custom-scrollbar">
                {players.filter(p => p.id !== myId).map((p: any) => (
                  <button 
                    key={p.id}
                    onClick={() => setTargetId(p.id)}
                    className={`flex flex-col items-start p-2 rounded border transition-all ${targetId === p.id ? 'bg-amber-900/40 border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.2)]' : 'bg-stone-800 border-stone-700 hover:border-amber-700'}`}
                  >
                    <span className="font-bold text-amber-100 text-sm truncate w-full">{p.name}</span>
                    <span className="text-[10px] text-stone-400">{p.class}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {resource.id === "sorcery_points" && (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold mb-2">Que voulez-vous faire ?</p>
              <button 
                onClick={() => setActionChoice("create_slot")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "create_slot" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">✨ Créer un emplacement de sort</div>
                <div className="text-xs text-stone-400 mt-1">Convertir des points de sorcellerie en emplacement de sort.</div>
              </button>
              <button 
                onClick={() => setActionChoice("metamagic")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "metamagic" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">🌀 Utiliser une Métamagie</div>
                <div className="text-xs text-stone-400 mt-1">Appliquer un effet métamagique à un sort.</div>
              </button>
              
              {actionChoice === "create_slot" && (
                <div className="mt-4 p-3 bg-stone-950 rounded border border-stone-800">
                  <label className="text-sm font-bold block mb-2">Niveau de l'emplacement (Coût en points) :</label>
                  <select 
                    value={pointsToSpend} 
                    onChange={(e) => setPointsToSpend(parseInt(e.target.value))}
                    className="w-full bg-stone-900 border border-stone-700 rounded p-2 text-amber-100"
                  >
                    {resource.current >= 2 && <option value="2">Niveau 1 (Coûte 2 PTS)</option>}
                    {resource.current >= 3 && <option value="3">Niveau 2 (Coûte 3 PTS)</option>}
                    {resource.current >= 5 && <option value="5">Niveau 3 (Coûte 5 PTS)</option>}
                    {resource.current >= 6 && <option value="6">Niveau 4 (Coûte 6 PTS)</option>}
                    {resource.current >= 7 && <option value="7">Niveau 5 (Coûte 7 PTS)</option>}
                  </select>
                </div>
              )}
            </div>
          )}
          {resource.id === "superiority_dice" && (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold mb-1">Quelle manœuvre de Maître des batailles ?</p>
              <p className="text-xs text-stone-500 mb-2">
                Dé utilisé : <strong className="text-amber-400">
                  {resource.max >= 6 ? "d12" : resource.max >= 4 ? "d10" : "d8"}
                </strong> — le résultat s'ajoute aux dégâts de l'attaque.
              </p>

              {[
                { id: "trip_attack",       icon: "🦵", label: "Attaque dévastatrice",   desc: "+dé aux dégâts. JS FOR ou la cible tombe à terre (Prone).", needsTarget: true },
                { id: "disarming_attack",  icon: "⚔️", label: "Désarmement",             desc: "+dé aux dégâts. JS FOR ou DEX ou la cible lâche son arme.", needsTarget: true },
                { id: "pushing_attack",    icon: "💥", label: "Pousser à l'avantage",    desc: "+dé aux dégâts. JS FOR ou avantage sur vos attaques jusqu'à votre prochain tour.", needsTarget: true },
                { id: "menacing_attack",   icon: "😱", label: "Attaque menaçante",       desc: "+dé aux dégâts. JS SAG ou la cible est Effrayée jusqu'à votre prochain tour.", needsTarget: true },
                { id: "commanders_strike", icon: "📣", label: "Frappe du commandant",    desc: "Un allié utilise sa réaction pour attaquer et ajoute le dé à ses dégâts.", needsTarget: false },
                { id: "rally",             icon: "💪", label: "Ralliement",              desc: "Un allié gagne des PV temporaires (dé + mod. CHA).", needsTarget: false },
                { id: "other",             icon: "🎲", label: "Autre manœuvre",          desc: "Utilisez le dé pour toute autre manœuvre.", needsTarget: false },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setActionChoice(m.id)}
                  className={`p-3 text-left rounded-lg border transition-all ${actionChoice === m.id ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
                >
                  <div className="font-bold text-sm">{m.icon} {m.label}</div>
                  <div className="text-xs text-stone-400 mt-0.5">{m.desc}</div>
                </button>
              ))}

              {/* Sélection de cible parmi les monstres en combat */}
              {actionChoice && ["trip_attack","disarming_attack","pushing_attack","menacing_attack"].includes(actionChoice) && (
                <div className="mt-2">
                  <p className="text-xs font-bold text-stone-400 mb-2">Cible de la manœuvre :</p>
                  <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                    {(campaign?.combat_state?.combatants || [])
                      .filter((c: any) => c.is_monster && (typeof c.hp === 'object' ? c.hp.current > 0 : c.hp > 0))
                      .map((c: any) => (
                        <button
                          key={c.id}
                          onClick={() => setTargetCombatantId(c.id)}
                          className={`p-2 text-left rounded border transition-all ${targetCombatantId === c.id ? "bg-red-900/40 border-red-500 text-red-100" : "bg-stone-800 border-stone-700 hover:border-red-700"}`}
                        >
                          <div className="font-bold text-xs">{c.name}</div>
                          <div className="text-[10px] text-stone-400">
                            PV: {typeof c.hp === 'object' ? c.hp.current : c.hp} | CA: {c.ac}
                          </div>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="bg-stone-950 p-4 border-t border-stone-800 flex justify-end gap-3">
          <button 
            onClick={onClose}
            className="px-4 py-2 rounded font-bold text-stone-400 hover:text-stone-200 transition-colors"
          >
            ANNULER
          </button>
          <button 
            onClick={() => {
              if (resource.id === "ki" && !actionChoice) return;
              if (resource.id === "sorcery_points" && !actionChoice) return;
              if (resource.id === "superiority_dice" && !actionChoice) return;
              onConfirm({
                points: resource.id === "ki" || resource.id === "superiority_dice" ? 1
                      : (resource.id === "lay_on_hands" || resource.id === "sorcery_points") ? pointsToSpend
                      : 1,
                actionChoice,
                targetId,
                targetCombatantId 
              });
            }}
            disabled={
              ((resource.id === "ki" || resource.id === "sorcery_points" || resource.id === "superiority_dice") && !actionChoice) ||
              (resource.id === "superiority_dice" && ["trip_attack","disarming_attack","pushing_attack","menacing_attack"].includes(actionChoice) && !targetCombatantId)
            }
            className="bg-amber-700 hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-stone-50 px-6 py-2 rounded font-black shadow-lg transition-all"
          >
            CONFIRMER
          </button>
        </footer>
      </div>
    </div>
  );
}
