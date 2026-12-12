import React, { useState, useEffect } from "react";
import { supabase } from "../../../../lib/supabaseClient";

interface ResourceModalProps {
  resource: any; onClose: () => void; onConfirm: (actionData: any) => void;
  campaign_id?: string; myId?: string; campaign?: any; level?: number; seenBeasts?: string[];
}
export default function ResourceModal({ resource, onClose, onConfirm, campaign_id, myId, campaign, level = 2, seenBeasts = [] }: ResourceModalProps) {
  const [pointsToSpend, setPointsToSpend] = useState(1);
  const [targetId, setTargetId] = useState<string>(myId || "");
  const [targetCombatantId, setTargetCombatantId] = useState<string>("");
  const [actionChoice, setActionChoice] = useState<string>("");
  const [players, setPlayers] = useState<any[]>([]);
  const [beastResults, setBeastResults] = useState<{ queryKey: string; beasts: any[] } | null>(null);
  const [selectedBeast, setSelectedBeast] = useState<any>(null);
  const [beastSearch, setBeastSearch] = useState("");
  const seenBeastKey = seenBeasts.join("\u0000");
  const beastQueryKey = `${level}:${seenBeastKey}`;
  const beasts = beastResults?.queryKey === beastQueryKey ? beastResults.beasts : [];
  const loadingBeasts = resource.id === "wild_shape" && beastResults?.queryKey !== beastQueryKey;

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

  useEffect(() => {
    if (resource.id !== "wild_shape") return;
    const fetchBeasts = async () => {
      const { data } = await supabase
        .from('srd_compendium')
        .select('id, name, data')
        .eq('type', 'Monsters');
      const knownBeasts = new Set(seenBeastKey.split("\u0000"));
      const maxCr = level >= 8 ? 1 : level >= 4 ? 0.5 : 0.25;
      const canSwim = level >= 4;
      const canFly = level >= 8;
      const filtered = (data || []).filter((b: any) => {
        const type = b.data?.type?.toLowerCase() || '';
        if (type !== 'beast' && type !== 'bête') return false;
        if (!knownBeasts.has(b.name)) return false;

        const cr = b.data?.challenge_rating ?? 99;
        const hasFly = !!b.data?.speed?.fly;
        const hasSwim = !!b.data?.speed?.swim;

        if (cr > maxCr) return false;
        if (hasFly && !canFly) return false;
        if (hasSwim && !canSwim) return false;

        return true;
      }).sort((a: any, b: any) => {
        const crA = a.data?.challenge_rating ?? 0;
        const crB = b.data?.challenge_rating ?? 0;
        return crA - crB || a.name.localeCompare(b.name);
      });
      setBeastResults({ queryKey: beastQueryKey, beasts: filtered });
    };
    fetchBeasts();
  }, [resource.id, level, seenBeastKey, beastQueryKey]);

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
              <button data-testid="btn-resourcemodal-1" 
                onClick={() => setActionChoice("flurry")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "flurry" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">👊 Déluge de coups</div>
                <div className="text-xs text-stone-400 mt-1">Immédiatement après l&apos;action Attaquer, portez deux attaques à mains nues en action bonus.</div>
              </button>
              <button data-testid="btn-resourcemodal-2" 
                onClick={() => setActionChoice("patient_defense")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "patient_defense" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">🛡️ Défense patiente</div>
                <div className="text-xs text-stone-400 mt-1">Prenez l&apos;action Esquive en action bonus à ce tour.</div>
              </button>
              <button data-testid="btn-resourcemodal-3" 
                onClick={() => setActionChoice("step_of_the_wind")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "step_of_the_wind" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">💨 Déplacement aérien</div>
                <div className="text-xs text-stone-400 mt-1">Prenez l&apos;action Se Désengager ou Foncer en action bonus et doublez votre distance de saut.</div>
              </button>
            </div>
          )}

          {resource.id === "lay_on_hands" && (
            <div className="flex flex-col gap-4">
              <label className="text-sm font-bold">Points à dépenser pour soigner :</label>
              <div className="flex items-center gap-4">
                <input data-testid="input-resourcemodal-14" 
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
                    <button data-testid={`btn-p-${p.id}`}  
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
              <p className="text-sm font-bold mb-2">À qui voulez-vous donner l&apos;Inspiration Bardique ?</p>
              <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto custom-scrollbar">
                {players.filter(p => p.id !== myId).map((p: any) => (
                  <button data-testid={`btn-p-${p.id}`}  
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
              <button data-testid="btn-resourcemodal-6" 
                onClick={() => setActionChoice("create_slot")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "create_slot" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">✨ Créer un emplacement de sort</div>
                <div className="text-xs text-stone-400 mt-1">Convertir des points de sorcellerie en emplacement de sort.</div>
              </button>
              <button data-testid="btn-resourcemodal-7" 
                onClick={() => setActionChoice("metamagic")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "metamagic" ? "bg-amber-900/40 border-amber-500 text-amber-100" : "bg-stone-800 border-stone-700 hover:border-amber-700"}`}
              >
                <div className="font-bold">🌀 Utiliser une Métamagie</div>
                <div className="text-xs text-stone-400 mt-1">Appliquer un effet métamagique à un sort.</div>
              </button>
              
              {actionChoice === "create_slot" && (
                <div className="mt-4 p-3 bg-stone-950 rounded border border-stone-800">
                  <label className="text-sm font-bold block mb-2">Niveau de l&apos;emplacement (Coût en points) :</label>
                  <select data-testid="select-resourcemodal-16" 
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
          {resource.id === "wild_shape" && (
          <div className="flex flex-col gap-3">
            {/* Si déjà en forme sauvage → proposer de revenir */}
            {resource.isActive ? (
              <button data-testid="btn-resourcemodal-8"
                onClick={() => setActionChoice("revert")}
                className={`p-3 text-left rounded-lg border transition-all ${actionChoice === "revert" ? "bg-green-900/40 border-green-500" : "bg-stone-800 border-stone-700 hover:border-green-700"}`}
              >
                <div className="font-bold">🧝 Reprendre forme normale</div>
                <div className="text-xs text-stone-400 mt-1">Retrouvez votre forme de druide.</div>
              </button>
            ) : (
              <>
                <p className="text-sm font-bold">Choisissez une forme animale :</p>
                <input data-testid="input-resourcemodal-15"
                  value={beastSearch}
                  onChange={e => setBeastSearch(e.target.value)}
                  placeholder="Rechercher..."
                  className="bg-stone-950 border border-stone-700 rounded px-3 py-2 text-sm text-stone-200 outline-none focus:border-amber-700"
                />
                {loadingBeasts ? (
                  <p className="text-xs text-stone-500 text-center py-4">Chargement des formes...</p>
                ) : (
                  <div className="flex flex-col gap-1 max-h-56 overflow-y-auto">
                    {beasts
                      .filter((b: any) => b.name.toLowerCase().includes(beastSearch.toLowerCase()))
                      .map((b: any) => {
                        const cr = b.data?.challenge_rating ?? '?';
                        const hp = b.data?.hit_points ?? '?';
                        const ac = b.data?.armor_class ?? b.data?.armor_class?.[0]?.value ?? '?';
                        const spd = b.data?.speed?.walk ?? '?';
                        return (
                          <button data-testid={`btn-b-${b.id}`} 
                            key={b.id}
                            onClick={() => setSelectedBeast(b)}
                            className={`p-2.5 text-left rounded-lg border transition-all ${selectedBeast?.id === b.id ? "bg-green-900/40 border-green-500 text-green-100" : "bg-stone-800 border-stone-700 hover:border-green-700"}`}
                          >
                            <div className="flex justify-between items-center">
                              <span className="font-bold text-sm">{b.name}</span>
                              <span className="text-[10px] text-amber-500 font-bold">CR {cr}</span>
                            </div>
                            <div className="text-[10px] text-stone-400 mt-0.5">
                              PV {hp} · CA {typeof ac === 'object' ? ac?.value ?? '?' : ac} · Vitesse {spd} ft
                            </div>
                          </button>
                        );
                      })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
          {resource.id === "superiority_dice" && (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-bold mb-1">Quelle manœuvre de Maître des batailles ?</p>
              <p className="text-xs text-stone-500 mb-2">
                Dé utilisé : <strong className="text-amber-400">
                  {resource.max >= 6 ? "d12" : resource.max >= 4 ? "d10" : "d8"}
                </strong> — le résultat s&apos;ajoute aux dégâts de l&apos;attaque.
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
                <button data-testid={`btn-m-${m.id}`} 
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
                        <button data-testid={`btn-c-${c.id}`} 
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
          <button data-testid="btn-resourcemodal-12" 
            onClick={onClose}
            className="px-4 py-2 rounded font-bold text-stone-400 hover:text-stone-200 transition-colors"
          >
            ANNULER
          </button>
          <button data-testid="btn-resourcemodal-13" 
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
                targetCombatantId,
                selectedBeast, 
              });
            }}
            disabled={
              ((resource.id === "ki" || resource.id === "sorcery_points" || resource.id === "superiority_dice") && !actionChoice) ||
              (resource.id === "superiority_dice" && ["trip_attack","disarming_attack","pushing_attack","menacing_attack"].includes(actionChoice) && !targetCombatantId) ||
              (resource.id === "wild_shape" && !actionChoice && !selectedBeast)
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
