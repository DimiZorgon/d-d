"use client";

/**
 * @file DMSidebarLogs.tsx
 * Vue MJ des logs : tous les détails mis en valeur visuellement.
 * Jets en orange, dégâts en rouge, conditions en ambre, CA/DD en gris.
 *
 * FIXES :
 * - Import de logParser corrigé (fichier créé)
 * - isLatest corrigé : logs en ordre ascendant → le plus récent est le dernier
 * - Auto-scroll vers le bas quand de nouveaux logs arrivent
 */
import React, { useState, useEffect, useRef } from "react";
import {
  parseLog,
  extractAttackName,
  extractAttackerName,
  stripMarkdown,
  isDeath,
} from "../../../app/components/logParser";
import QuestLog from "../../../features/play/components/QuestLog";

// ─── Rendu inline des tokens d'une ligne ────────────────────────────────────

/**
 * Transforme une chaîne brute en tableau de React nodes avec styles :
 * - **bold** → blanc gras
 * - 🎲 X ou 🎲 X+Y=Z → badge orange
 * - 💥 X → badge rouge
 * - X dégâts → rouge gras
 * - [État: X] → badge ambre
 * - (vs CA X) / CA X / DD X → gris discret
 * - 💀 → rouge vif
 */
function RichLine({ text, dim = false }: { text: string; dim?: boolean }) {
  let key = 0;
  const segments: React.ReactNode[] = [];
  const fullPattern =
    /(\*\*([^*]+)\*\*|🎲\s*[^.\n(]*?->\s*\d+|💥\s*[^.\n)]*?->\s*\d+|\(vs CA\s*\d+\)|CA\s*\d+|DD\s*\d+|💥\s*\d+|\d+\s*dégâts|\[État:\s*[^\]]+\]|💀[^\n]*|✅[^\n]*résist[^\n]*|🛡️\s*Raté|🎯\s*CRITIQUE)/gi;

  let lastIdx = 0;
  let m: RegExpExecArray | null;
  fullPattern.lastIndex = 0;

  while ((m = fullPattern.exec(text)) !== null) {
    if (m.index > lastIdx) {
      segments.push(
        <span key={key++} className={dim ? "text-stone-600" : "text-stone-400"}>
          {text.slice(lastIdx, m.index)}
        </span>
      );
    }

    const token = m[0];

    if (token.startsWith("**")) {
      const inner = m[2] || token.replace(/\*\*/g, "");
      segments.push(
        <span key={key++} className="text-amber-100 font-bold">
          {inner}
        </span>
      );
    } else if (token.startsWith("🎲")) {
      const rest = token.replace("🎲", "").trim();
      segments.push(
        <span key={key++} className="inline-flex items-center gap-1">
          <span className="px-1 py-0.5 rounded bg-orange-950 border border-orange-800 text-orange-300 text-[9px]">🎲</span>
          <span className="text-orange-200 font-mono font-black text-[9px]">{rest}</span>
        </span>
      );
    } else if (token.startsWith("💥")) {
      const rest = token.replace("💥", "").trim();
      segments.push(
        <span key={key++} className="inline-flex items-center gap-1">
          <span className="px-1 py-0.5 rounded bg-red-950 border border-red-800 text-red-300 text-[9px]">💥</span>
          <span className="text-red-200 font-mono font-black text-[9px]">{rest}</span>
        </span>
      );
    } else if (/\d+\s*dégâts/i.test(token)) {
      segments.push(
        <span key={key++} className="text-red-400 font-black">
          {token}
        </span>
      );
    } else if (token.startsWith("[État")) {
      const condName = token.replace(/[\[\]]/g, "").replace("État:", "").trim();
      segments.push(
        <span
          key={key++}
          className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-950 border border-amber-800 text-amber-300 text-[9px] font-bold"
        >
          {condName}
        </span>
      );
    } else if (/^(?:vs\s+)?CA\s*\d+/i.test(token) || /^DD\s*\d+/i.test(token)) {
      segments.push(
        <span key={key++} className="text-stone-600 text-[9px]">
          {token}
        </span>
      );
    } else if (token.startsWith("💀")) {
      segments.push(
        <span key={key++} className="text-red-500 font-black">
          {token}
        </span>
      );
    } else if (token.startsWith("✅") || token.startsWith("🛡️")) {
      segments.push(
        <span
          key={key++}
          className={
            token.startsWith("✅") ? "text-emerald-400" : "text-stone-400"
          }
        >
          {token}
        </span>
      );
    } else if (token.startsWith("🎯")) {
      segments.push(
        <span key={key++} className="text-orange-300 font-black">
          {token}
        </span>
      );
    } else {
      segments.push(
        <span
          key={key++}
          className={dim ? "text-stone-500" : "text-stone-300"}
        >
          {token}
        </span>
      );
    }

    lastIdx = m.index + m[0].length;
  }

  if (lastIdx < text.length) {
    segments.push(
      <span key={key++} className={dim ? "text-stone-600" : "text-stone-400"}>
        {text.slice(lastIdx)}
      </span>
    );
  }

  return <>{segments}</>;
}

// ─── Carte de log combat (version MJ) ──────────────────────────────────────

function DMCombatCard({
  log,
  isLatest,
}: {
  log: any;
  isLatest: boolean;
}) {
  // Sécurité renforcée
  const header = String(log?.header || "");
  const targets = Array.isArray(log?.targets) ? log.targets : [];
  const subLines = Array.isArray(log?.subLines) ? log.subLines : [];

  const attackName = extractAttackName(header);
  const attackerName = extractAttackerName(header);
  const isSpell = header.includes("incante") || header.includes("[");
  const isAoE = header.includes("zone") || header.includes("cibles");

  return (
    <div
      className={`rounded-lg border overflow-hidden transition-all relative ${isLatest
          ? "bg-red-900 border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.4)]"
          : "bg-stone-950/80 border-stone-800"
        }`}
    >
      {/* Header */}
      <div
        className={`flex items-center gap-2 px-3 py-2 border-b ${isLatest ? "border-red-700 bg-red-950/40" : "border-stone-800 bg-stone-900/60"
          }`}
      >
        <span className="text-sm">{isSpell ? "🔥" : "⚔️"}</span>
        <div className="flex flex-col min-w-0">
          <span className={`font-black text-[11px] ${isLatest ? "text-white" : "text-stone-100"}`}>
            {attackName || "Action de combat"}
          </span>
          {attackerName && (
            <span className="text-[9px] text-stone-400 font-bold">{attackerName}</span>
          )}
        </div>
        {isAoE && (
          <span className="ml-auto shrink-0 text-[9px] px-1.5 py-0.5 border border-amber-500 text-amber-500 font-black rounded">
            ZONE
          </span>
        )}
      </div>

      {/* Lignes cibles */}
      {targets.length > 0 && (
        <div className="flex flex-col divide-y divide-stone-800/40 bg-black/20">
          {targets.map((line: string, i: number) => {
            const cleaned = String(line || "").replace(/^➤\s+(?:Sur\s+)?/, "");
            const colonIdx = cleaned.indexOf(":");
            let targetPart = colonIdx > -1 ? cleaned.slice(0, colonIdx) : "";
            const detailPart = colonIdx > -1 ? cleaned.slice(colonIdx + 1).trim() : cleaned;
            targetPart = stripMarkdown(targetPart);

            return (
              <div key={i} className="px-3 py-2 flex flex-col gap-1">
                {targetPart && (
                  <span className="text-[10px] font-black text-amber-200">
                    {targetPart}
                  </span>
                )}
                <div className="text-[11px] leading-relaxed font-mono text-stone-200">
                  <RichLine text={detailPart} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ✅ FIX : Sous-lignes multiattaque affichées APRÈS toutes les cibles */}
      {targets.length > 0 && subLines.length > 0 && (
        <div className="flex flex-col gap-0.5 px-3 py-2 border-t border-stone-700/30 bg-black/10">
          {subLines.map((sub: string, j: number) => (
            <div
              key={j}
              className="text-[10px] leading-relaxed font-mono pl-2 border-l-2 border-stone-700 text-stone-400"
            >
              <RichLine text={String(sub || "").replace(/^-\s*/, "")} dim />
            </div>
          ))}
        </div>
      )}

      {/* Sous-lignes sans cibles */}
      {targets.length === 0 && subLines.length > 0 && (
        <div className="px-3 py-2 flex flex-col gap-1 border-t border-stone-800 bg-black/10">
          {subLines.map((sub: string, j: number) => (
            <div key={j} className="text-[10px] leading-relaxed font-mono text-stone-300">
              <RichLine text={String(sub || "")} dim={String(sub).startsWith("-")} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


// ─── Carte système (MJ) ─────────────────────────────────────────────────────

function DMSystemCard({
  message,
  isLatest,
}: {
  message: string;
  isLatest: boolean;
}) {
  let accent = "text-stone-400 border-stone-800/40";
  let bg = isLatest
    ? "bg-stone-900 border-stone-700"
    : "bg-stone-950/40 border-stone-800/40";

  if (message.startsWith("🔔")) {
    accent = "text-amber-300";
    bg = isLatest
      ? "bg-amber-950/20 border-amber-900/30"
      : "bg-stone-950/40 border-stone-800/40";
  }
  if (message.startsWith("🏆")) {
    accent = "text-yellow-200";
    bg = "bg-yellow-950/20 border-yellow-800/40";
  }
  if (message.startsWith("💀")) {
    accent = "text-red-400";
    bg = "bg-red-950/20 border-red-900/30";
  }
  if (message.startsWith("🧪")) {
    accent = "text-emerald-300";
  }
  if (message.startsWith("⚡")) {
    accent = "text-orange-300";
    bg = isLatest
      ? "bg-orange-950/10 border-orange-900/20"
      : "bg-stone-950/40 border-stone-800/40";
  }
  if (message.startsWith("⚠️") || message.startsWith("✨")) {
    accent = "text-purple-300";
  }
  if (
    message.startsWith("🛡️") ||
    message.includes("Concentration")
  ) {
    accent = "text-sky-300";
  }

  return (
    <div
      className={`rounded px-3 py-2 text-[10px] leading-relaxed font-mono border transition-all ${bg} ${accent}`}
    >
      <RichLine text={stripMarkdown(message)} />
    </div>
  );
}

// ─── Carte round ────────────────────────────────────────────────────────────

function RoundCard({ message }: { message: string }) {
  const roundMatch = message.match(/ROUND\s*(\d+)/i);
  return (
    <div className="flex items-center gap-2 py-1">
      <div className="flex-1 h-px bg-stone-700" />
      <span className="text-[9px] font-black uppercase tracking-widest text-stone-500 shrink-0">
        {roundMatch ? `Round ${roundMatch[1]}` : "Nouveau round"}
      </span>
      <div className="flex-1 h-px bg-stone-700" />
    </div>
  );
}

// ─── Rendu principal d'un log (MJ) ─────────────────────────────────────────

function DMLogEntry({
  log: raw,
  isLatest,
}: {
  log: any;
  isLatest: boolean;
}) {
  const message = typeof raw === "string" ? raw : raw?.message || "MESSAGE_VIDE";
  const parsed = parseLog(message);

  return (
    <div className="flex flex-col gap-1">

      {parsed.type === "round" && <RoundCard message={message} />}
      {parsed.type === "chat" && (
        <div
          className={`px-3 py-2 rounded border text-[10px] font-serif italic leading-relaxed ${isLatest
              ? "bg-stone-900 border-stone-700 text-stone-200"
              : "bg-stone-950/30 border-stone-800/40 text-stone-400"
            }`}
        >
          <RichLine text={message} />
        </div>
      )}
      {parsed.type === "combat" && <DMCombatCard log={parsed} isLatest={isLatest} />}
      {parsed.type === "system" && <DMSystemCard message={message} isLatest={isLatest} />}
    </div>
  );
}

// ─── Composant principal ────────────────────────────────────────────────────

export default function DMSidebarLogs({
  campaign,
  logs,
  dmMessage,
  setDmMessage,
  handleSendLog,
  npcs = [],
  setLogsOpen,
  activeMap
}: any) {
  const [tab, setTab] = useState<"system" | "chat" | "quests">("system");
  const [speaker, setSpeaker] = useState("MD");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Filtrer les PNJ pour ne montrer que ceux de la carte active
  const npcOnActiveMap = npcs.filter((npc: any) => {
    if (!activeMap) return false; // Pas de carte active, pas de PNJ disponibles
    return npc.map_id === activeMap.id;
  });

  const chatLogs = (logs || []).filter(
    (l: any) =>
      l.message &&
      (l.message.startsWith("🗣️") ||
        l.message.startsWith("📢") ||
        l.message.startsWith("🎭"))
  );
  const systemLogs = (logs || []).filter(
    (l: any) =>
      l.message &&
      !l.message.startsWith("🗣️") &&
      !l.message.startsWith("📢") &&
      !l.message.startsWith("🎭")
  );
  const displayedLogs = tab === "chat" ? chatLogs : systemLogs;

  // ─── Les logs sont en ordre descendant (plus récent en premier) ──────────────
  useEffect(() => {
    if (scrollRef.current) {
      // scrollRef.current.scrollTop = 0; // Pas de défilement vers le bas car on est descendant
    }
  }, [displayedLogs.length]);

  return (
    <div className="flex flex-col h-full bg-stone-900 border-l border-stone-800 p-4">
      <div className="flex items-center justify-between mb-4 border-b border-stone-800 pb-2">
        <h2 className="text-xs font-black text-red-700 uppercase tracking-[0.2em] font-serif">Journal du MJ</h2>
        <button data-testid="btn-dmsidebarlogs-1" onClick={() => setLogsOpen(false)} className="text-stone-400 hover:text-red-500 font-black text-xs uppercase tracking-widest transition-colors">
          × Fermer
        </button>
      </div>

      {/* Navigation (Onglets) */}
      <div className="flex gap-1 mb-4 shrink-0 bg-stone-950 p-1.5 rounded-xl border border-stone-800 shadow-inner">
        <button data-testid="btn-dmsidebarlogs-2"
          onClick={() => setTab("system")}
          className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all border ${tab === "system"
              ? "bg-red-900 border-red-950 text-amber-50 shadow-lg"
              : "bg-stone-800 border-stone-700 text-stone-400 hover:bg-stone-700"
            }`}
        >
          ⚔️ Combat ({systemLogs.length})
        </button>
        <button data-testid="btn-dmsidebarlogs-3"
          onClick={() => setTab("chat")}
          className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all border ${tab === "chat"
              ? "bg-red-900 border-red-950 text-amber-50 shadow-lg"
              : "bg-stone-800 border-stone-700 text-stone-400 hover:bg-stone-700"
            }`}
        >
          💬 Chat ({chatLogs.length})
        </button>
        <button data-testid="btn-dmsidebarlogs-4"
          onClick={() => setTab("quests")}
          className={`flex-1 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg transition-all border ${tab === "quests"
              ? "bg-amber-900 border-amber-950 text-amber-50 shadow-lg"
              : "bg-stone-800 border-stone-700 text-stone-400 hover:bg-stone-700"
            }`}
        >
          🗺️ Quêtes
        </button>
      </div>

      {/* Contenu principal */}
      <div className="flex-1 overflow-hidden flex flex-col mb-4">
        {tab === "quests" ? (
          <QuestLog campaign={campaign} isDM={true} />
        ) : (
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 custom-scrollbar"
          >
            {displayedLogs.map((log: any, i: number) => {
              // Le log le plus récent est au DÉBUT du tableau (i === 0)
              const isLatest = i === 0;
              try {
                return (
                  <DMLogEntry
                    key={`${log.id ?? i}-${i}`}
                    log={log}
                    isLatest={isLatest}
                  />
                );
              } catch (e) {
                return null;
              }
            })}
            {displayedLogs.length === 0 && (
              <div className="text-center text-stone-600 text-xs italic mt-4 font-serif">
                La taverne est silencieuse...
              </div>
            )}
          </div>
        )}
      </div>

      {/* Saisie message */}
      <form data-testid="form-dmsidebarlogs-8"
        onSubmit={(e) => {
          e.preventDefault();
          handleSendLog(speaker);
        }}
        className="flex flex-col gap-2 shrink-0"
      >
        {npcs.length > 0 && (
          <select data-testid="select-dmsidebarlogs-7" value={speaker} onChange={e => setSpeaker(e.target.value)} className="bg-stone-950 border border-stone-800 rounded p-1 text-xs text-stone-400 focus:outline-none">
            <option value="MD">Maître de Jeu</option>
            {npcs.map((npc: any) => (
              <option key={npc.id} value={npc.firstname ? `${npc.firstname} ${npc.name}` : npc.name}>
                {npc.firstname ? `${npc.firstname} ${npc.name}` : npc.name}
              </option>
            ))}
          </select>
        )}
        <div className="flex gap-2">
          <input data-testid="input-dmsidebarlogs-6"
            type="text"
            value={dmMessage}
            onChange={(e) => setDmMessage(e.target.value)}
            placeholder="Message au groupe..."
            className="flex-1 bg-stone-950 border border-stone-800 rounded p-2 text-sm focus:outline-none focus:border-red-900/50 text-stone-300 placeholder-stone-700 shadow-inner"
          />
          <button data-testid="btn-dmsidebarlogs-5"
            type="submit"
            className="bg-red-900 border border-red-950 hover:bg-red-800 text-amber-50 font-black px-4 py-2 rounded transition-all shadow-md uppercase text-[10px] tracking-widest"
          >
            Envoyer
          </button>
        </div>
      </form>
    </div>
  );
}
