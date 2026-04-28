/**
 * @file logParser.ts
 * Utilitaires de parsing des messages de logs de campagne.
 */

export interface ParsedCombatLog {
  type: "combat";
  header: string;
  targets: string[];
  subLines: string[];
}

export interface ParsedSimpleLog {
  type: "round" | "chat" | "system";
  header: string;
  targets: [];
  subLines: [];
}

export type ParsedLog = ParsedCombatLog | ParsedSimpleLog;

export function parseLog(message: string): ParsedLog {
  if (!message) {
    return { type: "system", header: "", targets: [], subLines: [] };
  }

  // ⚠️ CORRECTION : On retire l'éventuel préfixe [NomJoueur] pour ne pas casser la détection
  const trimmed = message.trim().replace(/^\[.*?\]\s*/, "");

  // Séparateur de round
  if (/^🔔\s*-{0,3}\s*(DÉBUT|FIN|ROUND)/i.test(trimmed) || /ROUND\s*\d+/i.test(trimmed)) {
    return { type: "round", header: trimmed, targets: [], subLines: [] };
  }

  // Messages de chat
  if (trimmed.startsWith("🗣️") || trimmed.startsWith("📢") || trimmed.startsWith("🎭")) {
    return { type: "chat", header: trimmed, targets: [], subLines: [] };
  }

  // Messages de combat : attaque joueur ou monstre
  if (trimmed.startsWith("⚔️") || trimmed.startsWith("🔥")) {
    const lines = trimmed.split("\n").map((l) => l.trim()).filter(Boolean);
    const header = lines[0] ?? trimmed;
    const targets: string[] = [];
    const subLines: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith("➤")) targets.push(line);
      else subLines.push(line);
    }
    return { type: "combat", header, targets, subLines };
  }

  return { type: "system", header: trimmed, targets: [], subLines: [] };
}

export function extractAttackName(header: string): string {
  const bracketMatch = header.match(/\[([^\]]+)\]/);
  if (bracketMatch) return bracketMatch[1];
  const lanceMatch = header.match(/\*\*.*?\*\*\s+(?:lance|utilise|attaque avec)\s+\*\*([^*]+)\*\*/i);
  if (lanceMatch) return lanceMatch[1];
  const boldMatches = [...header.matchAll(/\*\*([^*]+)\*\*/g)];
  if (boldMatches.length >= 2) return boldMatches[boldMatches.length - 1][1];
  if (boldMatches.length === 1) return boldMatches[0][1];

  const cleaned = stripMarkdown(header).replace(/^[⚔️🔥]\s*/, "");
  if (cleaned.length > 30) {
      const verbMatch = cleaned.match(/(?:lance|utilise|attaque avec)\s+(.*)/i);
      if (verbMatch) return verbMatch[1].trim();
  }
  return cleaned;
}

export function extractAttackerName(header: string): string | null {
  const boldFirst = header.match(/^[⚔️🔥]\s*\*\*([^*]+)\*\*/);
  if (boldFirst) return boldFirst[1];
  const namedMatch = header.match(/^[⚔️🔥]\s*([^\[✨⚔️🔥]+?)\s+(?:attaque|incante|lance)/);
  if (namedMatch) return namedMatch[1].trim();
  return null;
}

export function stripMarkdown(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1").trim();
}

export function isDeath(text: string): boolean {
  return /💀\s*(MEURT|meurt)/i.test(text);
}

export function extractDamage(text: string): number | null {
  // format bold markdown généré par SpellActionEngine → 💥 **7** dégâts
  const boldBombMatch = text.match(/💥\s*\*\*(\d+)\*\*/);
  if (boldBombMatch) return parseInt(boldBombMatch[1]);
  const boldDegatsMatch = text.match(/\*\*(\d+)\*\*\s*(?:dégâts|dmg)/i);
  if (boldDegatsMatch) return parseInt(boldDegatsMatch[1]);

  // patterns existants inchangés
  const degatsMatch = text.match(/(\d+)\s*(?:dégâts|dmg)/i);
  if (degatsMatch) return parseInt(degatsMatch[1]);
  const arrowMatch = text.match(/->\s*(\d+)\s*\)/);
  if (arrowMatch) return parseInt(arrowMatch[1]);
  const toucheSimplifiedMatch = text.match(/Touché\s*\(\s*(?:💥)?\s*(\d+)/i);
  if (toucheSimplifiedMatch) return parseInt(toucheSimplifiedMatch[1]);
  const critMatch = text.match(/CRITIQUE\s*\(\s*(?:💥)?\s*(\d+)/i);
  if (critMatch) return parseInt(critMatch[1]);
  const bombMatch = text.match(/💥\s*(\d+)/);
  if (bombMatch) return parseInt(bombMatch[1]);
  return null;
}

export function simplifyTargetLine(raw: string): string {
  let t = raw;
  t = t.replace(/🎲.*?(?:->|:)\s*/g, ""); 
  t = t.replace(/Jet.*?(?:->|:)\s*/gi, ""); 
  t = t.replace(/\(🎲[^)]+\)/g, "");
  t = t.replace(/\(vs\s+CA\s*\d+\)/gi, "");
  t = t.replace(/\(CA\s*:\s*\d+\)/gi, "");
  t = t.replace(/vs\s+CA\s*\d+/gi, "");
  t = t.replace(/\(DD\s*\d+\)/gi, "");
  t = t.replace(/DD\s*\d+/gi, "");
  t = t.replace(/(?:\*\*Raté\*\*|Raté)\s*\([^)]*\)/gi, "🛡️ Raté");
  t = t.replace(/(?:\*\*Touché\*\*|Touché)\.?/gi, "🩸 Touché");
  t = t.replace(/(?:🎯\s*)?CRITIQUE\s*!?/gi, "🎯 CRITIQUE");
  t = t.replace(/\(\d+[\+\-]\d+=\d+\)/gi, "");
  return t.replace(/\s{2,}/g, " ").replace(/\.\s*\./g, ".").trim();
}