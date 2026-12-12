import React from "react";

type Description = string | string[] | undefined;

interface PlayerItem {
  id?: string;
  name: string;
  type?: string;
  isEquipped?: boolean;
  damage?: { damage_dice?: string };
  desc?: Description;
  description?: string;
  data?: {
    damage?: { damage_dice?: string };
    equipment_category?: { name?: string; index?: string };
    range?: { normal?: number; long?: number };
    desc?: Description;
  };
}

interface PlayerSpell {
  id?: string;
  name: string;
  level?: number;
  range?: string;
  description?: Description;
  data?: {
    level?: number;
    range?: string;
    desc?: Description;
  };
}

interface PlayerSummary {
  id: string;
  name: string;
  class?: string;
  inventory?: PlayerItem[];
  spells?: PlayerSpell[];
}

interface PlayerLoadoutPanelProps {
  characters: PlayerSummary[];
  selectedPlayerId: string | null;
  onSelectPlayer: (id: string) => void;
}

function getDescription(description: Description): string {
  return Array.isArray(description) ? description.join(" ") : description || "";
}

export default function PlayerLoadoutPanel({
  characters,
  selectedPlayerId,
  onSelectPlayer,
}: PlayerLoadoutPanelProps) {
  const player = characters.find((character) => character.id === selectedPlayerId);
  const weapons = (player?.inventory || []).filter((item) => {
    const category = `${item.data?.equipment_category?.name || ""} ${item.data?.equipment_category?.index || ""} ${item.type || ""}`.toLowerCase();
    return !!(item.data?.damage || item.damage) || category.includes("weapon");
  });

  return (
    <aside className="min-w-0 rounded-xl border border-stone-800 bg-stone-900 p-4 lg:sticky lg:top-0 lg:max-h-[calc(100vh-8rem)] lg:w-72 lg:shrink-0 lg:overflow-y-auto">
      <label htmlFor="dm-player-loadout" className="mb-2 block text-xs font-bold uppercase tracking-wide text-amber-500">
        Fiche joueur
      </label>
      <select
        id="dm-player-loadout"
        value={selectedPlayerId || ""}
        onChange={(event) => onSelectPlayer(event.target.value)}
        className="mb-4 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-200"
      >
        <option value="">Choisir un joueur</option>
        {characters.map((character) => (
          <option key={character.id} value={character.id}>{character.name}</option>
        ))}
      </select>

      {player && (
        <>
          <p className="mb-4 text-xs text-stone-400">{player.name}{player.class ? ` · ${player.class}` : ""}</p>

          <section className="mb-5">
            <h3 className="mb-2 border-b border-stone-800 pb-2 text-xs font-bold uppercase text-red-300">Armes</h3>
            {weapons.length === 0 ? (
              <p className="text-xs text-stone-500">Aucune arme dans l’inventaire.</p>
            ) : (
              <ul className="space-y-2">
                {weapons.map((item, index) => {
                  const description = getDescription(item.data?.desc || item.desc || item.description);
                  const normalRange = item.data?.range?.normal;
                  const longRange = item.data?.range?.long;
                  const damage = item.data?.damage?.damage_dice || item.damage?.damage_dice;
                  const rangeLabel = normalRange
                    ? `${normalRange}${longRange && longRange !== normalRange ? `/${longRange}` : ""} ft`
                    : null;

                  return (
                    <li key={item.id || `${item.name}-${index}`} className="rounded-lg border border-stone-800 bg-stone-950 p-3">
                      <p className="text-sm font-bold text-stone-200">{item.name}{item.isEquipped ? " · équipée" : ""}</p>
                      {(damage || rangeLabel) && (
                        <p className="mt-1 text-xs text-amber-400">
                          {[damage, rangeLabel && `Portée ${rangeLabel}`].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      {description && <p className="mt-1 text-xs leading-relaxed text-stone-400">{description}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 border-b border-stone-800 pb-2 text-xs font-bold uppercase text-red-300">Sorts</h3>
            {(player.spells || []).length === 0 ? (
              <p className="text-xs text-stone-500">Aucun sort mémorisé.</p>
            ) : (
              <ul className="space-y-2">
                {(player.spells || []).map((spell, index) => {
                  const level = spell.data?.level ?? spell.level ?? 0;
                  const description = getDescription(spell.data?.desc || spell.description);
                  const range = spell.data?.range || spell.range;

                  return (
                    <li key={spell.id || `${spell.name}-${index}`} className="rounded-lg border border-stone-800 bg-stone-950 p-3">
                      <p className="text-sm font-bold text-stone-200">{spell.name}</p>
                      <p className="mt-1 text-xs text-amber-400">
                        {level === 0 ? "Tour de magie" : `Niveau ${level}`}{range ? ` · Portée ${range}` : ""}
                      </p>
                      {description && <p className="mt-1 text-xs leading-relaxed text-stone-400">{description}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </aside>
  );
}
