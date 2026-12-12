"use client";

/**
 * @file SidebarLogs.tsx
 * Vue joueur des logs : nom d'attaque, dégâts, conditions.
 * Les CA, DD et jets bruts sont masqués (filtrés via simplifyTargetLine).
 */
import React, { useState } from "react";
import { useDiceRoller } from "../../../app/components/DiceProvider";
import {
  parseLog,
  extractAttackName,
  extractAttackerName,
  simplifyTargetLine,
  stripMarkdown,
  isDeath,
  extractDamage,
} from "../../../app/components/logParser";
import QuestLog from "./QuestLog";

// ─── Rendu d'une ligne cible (version joueur) ──────────────────────────────

function PlayerTargetLine({ raw }: { raw: string }) {
  const simplified = simplifyTargetLine(raw);
  const clean = stripMarkdown(simplified);

  // Extraire nom de la cible : "➤ Gobelin : ..."
  const targetMatch = clean.match(/^➤\s*\*?\*?([^:*]+)\*?\*?\s*[:-]\s*(.*)/);
  const targetName = targetMatch ? targetMatch[1].trim() : null;
  const content = targetMatch ? targetMatch[2].trim() : clean.replace(/^➤\s*/, "");

  const dmg = extractDamage(raw);
  const death = isDeath(raw);

  const isMiss    = /raté|🛡️\s*Raté/i.test(content);
  const isSaved   = /✅|réussi|esquivé|résisté/i.test(content);
  const isImmune  = /immunisé/i.test(content);
  const isCrit    = /critique/i.test(raw);
  const isHit     = !isMiss && !isSaved && !isImmune && dmg !== null;

  // [État: X]
  const condMatch = content.match(/\[État:\s*([^\]]+)\]/);
  const condition = condMatch ? condMatch[1] : null;

  // Concentration (résultat uniquement, sans jets)
  const concMatch = raw.match(/🧠\s+(Concentration\s+\w+|Perte\s+de\s+concentration)/i);
  const concResult = concMatch ? concMatch[0] : null;

  return (
    <div className="flex items-baseline gap-1.5 text-[10px] leading-relaxed pl-1 border-l border-stone-700 ml-1">
      {targetName && (
        <span className="text-stone-300 font-semibold shrink-0">{targetName}</span>
      )}

      {isMiss && <span className="text-stone-500 italic">🛡️ Raté</span>}
      {isSaved && !isMiss && <span className="text-emerald-400 italic">✅ Résisté</span>}
      {isImmune && <span className="text-sky-400 italic">🛡️ Immunisé</span>}
      {isHit && dmg !== null && (
        <span className={`font-black ${isCrit ? "text-orange-400" : "text-red-400"}`}>
          {isCrit ? "🎯 CRITIQUE" : "🩸"} {dmg} dégâts
        </span>
      )}
      {!isHit && !isMiss && !isSaved && !isImmune && dmg !== null && (
        <span className="text-red-400 font-black">🩸 {dmg} dégâts</span>
      )}

      {condition && (
        <span className="px-1.5 py-0.5 rounded-full bg-amber-950 border border-amber-800 text-amber-300 text-[9px] font-bold">
          {condition}
        </span>
      )}

      {death && (
        <span className="text-red-500 font-black animate-pulse">💀 Meurt !</span>
      )}

      {concResult && (
        <span className="text-purple-400 text-[9px] italic">{concResult}</span>
      )}
    </div>
  );
}

// ─── Carte de log combat (version joueur) ──────────────────────────────────

function PlayerCombatCard({
  log,
  isLatest,
}: {
  log: ReturnType<typeof parseLog>;
  isLatest: boolean;
}) {
  const attackName   = extractAttackName(log.header);
  const attackerName = extractAttackerName(log.header);
  const isSpell = log.header.includes("incante") || log.header.includes("[");
  const isAoE   = log.header.includes("zone") || log.header.includes("cibles");

  return (
    <div
      className={`rounded-lg border p-3 flex flex-col gap-2 transition-all ${
        isLatest
          ? "bg-red-900/20 border-red-900/40 shadow-[inset_0_0_12px_rgba(153,27,27,0.15)]"
          : "bg-stone-950/50 border-stone-800/60"
      }`}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-base leading-none">{isSpell ? "🔥" : "⚔️"}</span>
        <div className="flex flex-col">
          <span
            className={`font-black text-[11px] ${
              isLatest ? "text-amber-100" : "text-stone-200"
            }`}
          >
            {attackName}
          </span>
          {attackerName && (
            <span className="text-[9px] text-stone-500 italic">{attackerName}</span>
          )}
        </div>
        {isAoE && (
          <span className="ml-auto text-[9px] px-1.5 py-0.5 rounded bg-orange-950 border border-orange-800 text-orange-300 font-bold">
            ZONE
          </span>
        )}
      </div>

      {(log as any).targets.length > 0 && (
        <div className="flex flex-col gap-1 pl-1">
          {(log as any).targets.map((t: string, i: number) => (
            <PlayerTargetLine key={i} raw={t} />
          ))}
        </div>
      )}

      {/* ✅ FIX : Coups supplémentaires de multiattaque (subLines) — version simplifiée joueur */}
      {(log as any).subLines.length > 0 && (
        <div className="flex flex-col gap-1 pl-1">
          {(log as any).subLines.map((sub: string, idx: number) => {
            const dmg = extractDamage(sub);
            const isMiss = /raté/i.test(sub);
            const isCrit = /critique/i.test(sub);
            // On n'affiche que les lignes avec un résultat concret
            if (!dmg && !isMiss) return null;
            return (
              <div
                key={idx}
                className="flex items-baseline gap-1.5 text-[10px] leading-relaxed pl-1 border-l border-stone-700 ml-1"
              >
                {isMiss ? (
                  <span className="text-stone-500 italic">🛡️ Raté</span>
                ) : (
                  <span className={`font-black ${isCrit ? "text-orange-400" : "text-red-400"}`}>
                    {isCrit ? "🎯 CRITIQUE" : "🩸"} {dmg} dégâts
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Carte de log système (version joueur) ─────────────────────────────────

function PlayerSystemCard({
  message,
  isLatest,
}: {
  message: string;
  isLatest: boolean;
}) {
  const clean = stripMarkdown(message);

  let accent = "text-stone-400";
  if (message.startsWith("🔔")) accent = "text-amber-400";
  else if (message.startsWith("🏆")) accent = "text-yellow-300";
  else if (message.startsWith("💀")) accent = "text-red-400";
  else if (message.startsWith("🧪")) accent = "text-emerald-400";
  else if (message.startsWith("✨") || message.startsWith("⚠️"))
    accent = "text-purple-400";
  else if (message.startsWith("⚡")) accent = "text-orange-400";

  return (
    <div
      className={`rounded px-3 py-2 text-[10px] leading-relaxed font-mono border transition-all ${
        isLatest
          ? "bg-stone-900 border-stone-700"
          : "bg-stone-950/40 border-stone-800/40"
      } ${accent}`}
    >
      {clean}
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

// ─── Rendu principal d'un log (joueur) ─────────────────────────────────────

function PlayerLogEntry({
  log: raw,
  isLatest,
}: {
  log: any;
  isLatest: boolean;
}) {
  const message = typeof raw === "string" ? raw : raw.message;
  const parsed = parseLog(message);

  if (parsed.type === "round") return <RoundCard message={message} />;

  if (parsed.type === "chat") {
    return (
      <div
        className={`px-3 py-2 rounded border text-[10px] font-serif italic leading-relaxed ${
          isLatest
            ? "bg-stone-900 border-stone-700 text-stone-200"
            : "bg-stone-950/30 border-stone-800/40 text-stone-400"
        }`}
      >
        {stripMarkdown(message)}
      </div>
    );
  }

  if (parsed.type === "combat") {
    return <PlayerCombatCard log={parsed} isLatest={isLatest} />;
  }

  return <PlayerSystemCard message={message} isLatest={isLatest} />;
}

// ─── Composant principal ────────────────────────────────────────────────────

export default function SidebarLogs({
  campaign,
  campaign_id,
  campaignLogs,
  diceLogs,
  playerMessage,
  setPlayerMessage,
  handleSendMessage,
  addDiceLog,
  setLogsOpen,
}: any) {
  const [tab, setTab] = useState<"system" | "chat" | "quests">("system");
  const { roll3DDice } = useDiceRoller();

  // campaignLogs est en ordre descendant (plus récent en premier) côté joueur
  const chatLogs = (campaignLogs || []).filter(
    (l: any) =>
      l.message &&
      (l.message.startsWith("🗣️") ||
        l.message.startsWith("📢") ||
        l.message.startsWith("🎭"))
  );
  const systemLogs = (campaignLogs || []).filter(
    (l: any) =>
      l.message &&
      !l.message.startsWith("🗣️") &&
      !l.message.startsWith("📢") &&
      !l.message.startsWith("🎭")
  );
  const displayedLogs = tab === "chat" ? chatLogs : systemLogs;

  return (
    <div className="w-full h-full flex flex-col bg-stone-900 text-stone-300">
      <div className="flex items-center justify-between mb-4 border-b border-stone-800 pb-2 shrink-0">
        <h2 className="text-xs font-black text-red-700 uppercase tracking-[0.2em] font-serif">Journal et Dés</h2>
        <button data-testid="btn-sidebarlogs-1" onClick={() => setLogsOpen(false)} className="text-stone-400 hover:text-red-500 font-black text-xs uppercase tracking-widest transition-colors">
          × Fermer
        </button>
      </div>

      <section className="mb-4 shrink-0 bg-stone-900/50 p-3 rounded-xl border border-stone-800 shadow-md">
        <div className="flex justify-between items-center bg-stone-950 p-2 border-b border-stone-800 rounded-lg mb-3 shadow-inner">
          <h3 className="font-black text-amber-500 font-serif uppercase tracking-widest text-xs flex items-center gap-2">
            🎲 Trousse à Dés
          </h3>
        </div>
        <div className="flex flex-wrap gap-2 justify-center">
          {[4, 6, 8, 10, 12, 20, 100].map((s) => (
            <button data-testid="btn-sidebarlogs-2"
              key={s}
              onClick={async () => {
                const res = await roll3DDice(`1d${s}`);
                addDiceLog(`Jet de d${s} : 🎲 1d${s} -> ${res}`);
              }}
              className="w-10 h-10 bg-red-900 hover:bg-red-800 rounded-lg font-black text-sm border border-red-950 text-amber-50 shadow-lg hover:-translate-y-0.5 transition-all active:scale-90"
            >
              d{s}
            </button>
          ))}
        </div>
      </section>

      {/* Logs */}
      <div className="bg-stone-900/90 p-4 rounded-xl shadow-2xl border border-stone-800 flex-1 flex flex-col max-h-[600px] backdrop-blur-md">
        {campaign_id && (
          <div className="flex gap-2 mb-4 shrink-0 bg-stone-950 p-1 rounded-lg border border-stone-800">
            <button data-testid="btn-sidebarlogs-3"
              onClick={() => setTab("system")}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-md transition-all ${
                tab === "system"
                  ? "bg-red-900 text-amber-50 shadow-lg"
                  : "text-stone-500 hover:text-stone-300"
              }`}
            >
              ⚔️ Combat
            </button>
            <button data-testid="btn-sidebarlogs-4"
              onClick={() => setTab("chat")}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-md transition-all ${
                tab === "chat"
                  ? "bg-red-900 text-amber-50 shadow-lg"
                  : "text-stone-500 hover:text-stone-300"
              }`}
            >
              💬 Chat
            </button>
            <button data-testid="btn-sidebarlogs-5"
              onClick={() => setTab("quests")}
              className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-widest rounded-md transition-all ${
                tab === "quests"
                  ? "bg-amber-900 text-amber-50 shadow-lg"
                  : "text-stone-500 hover:text-stone-300"
              }`}
            >
              🗺️ Quêtes
            </button>
          </div>
        )}

        {/* Liste — ordre descendant (plus récent en haut), i===0 = plus récent */}
        <div className="flex flex-col gap-2 overflow-y-auto pr-1 flex-1 custom-scrollbar mb-4">
          {tab === "quests" ? (
            <QuestLog campaign={campaign} isDM={false} />
          ) : campaign_id ? (
            displayedLogs.length === 0 ? (
              <div className="text-center text-stone-600 text-xs italic mt-6 font-serif">
                Aucune légende n&apos;est encore écrite...
              </div>
            ) : (
              displayedLogs.map((log: any, i: number) => (
                <PlayerLogEntry key={log.id ?? i} log={log} isLatest={i === 0} />
              ))
            )
          ) : (
            diceLogs.map((log: any, i: number) => (
              <div
                key={i}
                className={`p-3 rounded font-mono text-[11px] leading-relaxed border ${
                  i === 0
                    ? "bg-red-900/40 text-amber-50 border-red-900/30"
                    : "bg-stone-950/40 text-stone-300 border-stone-800/50"
                }`}
              >
                {log}
              </div>
            ))
          )}
        </div>

        {campaign_id && tab !== "quests" && (
          <form data-testid="form-sidebarlogs-8"
            onSubmit={handleSendMessage}
            className="flex gap-2 pt-3 border-t border-stone-800"
          >
            <input data-testid="input-sidebarlogs-7"
              type="text"
              value={playerMessage}
              onChange={(e) => setPlayerMessage(e.target.value)}
              placeholder="Parler au groupe..."
              className="flex-1 bg-stone-950 border border-stone-800 rounded-lg p-2.5 text-xs text-stone-200 focus:outline-none focus:border-red-900/50 transition-all font-serif italic"
            />
            <button data-testid="btn-sidebarlogs-6"
              type="submit"
              className="bg-red-900 hover:bg-red-800 px-4 py-2 rounded-lg font-black text-[10px] uppercase tracking-widest text-amber-50 transition-all active:scale-95 border border-red-950"
            >
              Envoyer
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
