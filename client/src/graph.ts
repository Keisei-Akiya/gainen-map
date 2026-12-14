export interface ConceptNode {
  id: string;
  label: string;
  note: string;
  color: string;
  x: number;
  y: number;
}

export interface ConceptEdge {
  id: string;
  from: string;
  to: string;
  label: string;
}

export interface MapData {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

export const PALETTE: Record<string, { bg: string; fg: string; name: string }> = {
  ink: { bg: "#26365c", fg: "#ffffff", name: "紺" },
  teal: { bg: "#0e9594", fg: "#ffffff", name: "青緑" },
  coral: { bg: "#f0512f", fg: "#ffffff", name: "朱" },
  amber: { bg: "#e9a13b", fg: "#3a2703", name: "山吹" },
  violet: { bg: "#7c5cd6", fg: "#ffffff", name: "紫" },
  pink: { bg: "#d94f8e", fg: "#ffffff", name: "桃" },
  green: { bg: "#4c9a4c", fg: "#ffffff", name: "緑" },
  blue: { bg: "#3a7bd5", fg: "#ffffff", name: "青" },
};

export const COLOR_KEYS = Object.keys(PALETTE);

export function paletteOf(color: string) {
  return PALETTE[color] ?? PALETTE.ink!;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export interface RelationPreset {
  label: string;
  /** "newToParent": the new concept points at the selected one. */
  dir: "newToParent" | "parentToNew";
}

export const RELATION_PRESETS: RelationPreset[] = [
  // 分類
  { label: "の一種である", dir: "newToParent" },
  { label: "の例である", dir: "newToParent" },
  // 部分（一方向に統一）
  { label: "の一部である", dir: "newToParent" },
  // 属性・役割：選択中の概念が、新しい概念という性質／役割を持つ
  { label: "という性質を持つ", dir: "parentToNew" },
  { label: "という役割を持つ", dir: "parentToNew" },
  // 因果・機能
  { label: "を引き起こす", dir: "parentToNew" },
  { label: "に使われる", dir: "newToParent" },
  // その他
  { label: "に関係する", dir: "parentToNew" },
];

/** A small worked example the user can explicitly choose to start from. */
export function exampleMap(): MapData {
  const n = (
    id: string,
    label: string,
    color: string,
    x: number,
    y: number,
    note = "",
  ): ConceptNode => ({ id, label, color, x, y, note });
  const e = (id: string, from: string, to: string, label: string): ConceptEdge => ({
    id,
    from,
    to,
    label,
  });
  return {
    nodes: [
      n("seibutsu", "生物", "ink", 0, -70, "生きているもの全体"),
      n("doubutsu", "動物", "teal", -125, 40),
      n("shokubutsu", "植物", "green", 125, 40),
      n("inu", "犬", "coral", -195, 170),
      n("neko", "猫", "amber", -55, 180),
      n("sakura", "桜", "pink", 125, 180),
      n("kougousei", "光合成", "violet", 228, 5, "光のエネルギーで糖を作る"),
      n("taiyou", "太陽光", "amber", 228, -125),
    ],
    edges: [
      e("e1", "doubutsu", "seibutsu", "の一種である"),
      e("e2", "shokubutsu", "seibutsu", "の一種である"),
      e("e3", "inu", "doubutsu", "の一種である"),
      e("e4", "neko", "doubutsu", "の一種である"),
      e("e5", "sakura", "shokubutsu", "の一種である"),
      e("e6", "shokubutsu", "kougousei", "を行う"),
      e("e7", "kougousei", "taiyou", "を必要とする"),
    ],
  };
}

function labelOf(data: MapData, id: string): string {
  return data.nodes.find((n) => n.id === id)?.label ?? id;
}

export function exportText(title: string, data: MapData): string {
  const lines: string[] = [`# ${title}`, "", "## 概念"];
  for (const node of data.nodes) {
    lines.push(`- ${node.label}${node.note ? `（${node.note}）` : ""}`);
  }
  lines.push("", "## 関係");
  for (const edge of data.edges) {
    lines.push(
      `- ${labelOf(data, edge.from)} —${edge.label || "関係"}→ ${labelOf(data, edge.to)}`,
    );
  }
  return lines.join("\n");
}

export function exportMarkdown(title: string, data: MapData): string {
  const idMap = new Map(data.nodes.map((n, i) => [n.id, `n${i + 1}`]));
  const esc = (s: string) => s.replace(/"/g, "'");
  const lines: string[] = [`# ${title}`, "", "```mermaid", "graph LR"];
  for (const node of data.nodes) {
    lines.push(`  ${idMap.get(node.id)}["${esc(node.label)}"]`);
  }
  for (const edge of data.edges) {
    const from = idMap.get(edge.from);
    const to = idMap.get(edge.to);
    if (!from || !to) continue;
    lines.push(
      edge.label
        ? `  ${from} -->|"${esc(edge.label)}"| ${to}`
        : `  ${from} --> ${to}`,
    );
  }
  lines.push("```", "", "## 関係の一覧");
  for (const edge of data.edges) {
    lines.push(
      `- ${labelOf(data, edge.from)} —${edge.label || "関係"}→ ${labelOf(data, edge.to)}`,
    );
  }
  const noted = data.nodes.filter((n) => n.note);
  if (noted.length > 0) {
    lines.push("", "## メモ");
    for (const node of noted) lines.push(`- **${node.label}**: ${node.note}`);
  }
  return lines.join("\n");
}

export function exportTurtle(title: string, data: MapData): string {
  const idMap = new Map(data.nodes.map((n, i) => [n.id, `n${i + 1}`]));
  const relMap = new Map<string, string>();
  for (const edge of data.edges) {
    if (!relMap.has(edge.label)) relMap.set(edge.label, `r${relMap.size + 1}`);
  }
  const lit = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
  const lines: string[] = [
    `# ${title}`,
    "@prefix ex: <urn:concept-map:> .",
    "@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .",
    "",
  ];
  for (const [label, rid] of relMap) {
    lines.push(`ex:${rid} rdfs:label ${lit(label || "関係")} .`);
  }
  if (relMap.size > 0) lines.push("");
  for (const node of data.nodes) {
    const id = idMap.get(node.id);
    lines.push(`ex:${id} a ex:Concept ; rdfs:label ${lit(node.label)}${node.note ? ` ; rdfs:comment ${lit(node.note)}` : ""} .`);
  }
  if (data.edges.length > 0) lines.push("");
  for (const edge of data.edges) {
    const from = idMap.get(edge.from);
    const to = idMap.get(edge.to);
    const rel = relMap.get(edge.label);
    if (!from || !to || !rel) continue;
    lines.push(`ex:${from} ex:${rel} ex:${to} .`);
  }
  return lines.join("\n");
}

export function exportJson(title: string, data: MapData): string {
  return JSON.stringify({ title, nodes: data.nodes, edges: data.edges }, null, 2);
}

/** Parse an exported JSON map back in. Returns null when the shape is wrong. */
export function parseImportedJson(text: string): { title: string; data: MapData } | null {
  try {
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== "object" || raw === null) return null;
    const obj = raw as Record<string, unknown>;
    if (!Array.isArray(obj.nodes) || !Array.isArray(obj.edges)) return null;
    const nodes: ConceptNode[] = [];
    for (const item of obj.nodes) {
      if (typeof item !== "object" || item === null) return null;
      const n = item as Record<string, unknown>;
      if (typeof n.label !== "string" || !n.label.trim()) return null;
      nodes.push({
        id: typeof n.id === "string" && n.id ? n.id : uid(),
        label: n.label.trim().slice(0, 120),
        note: typeof n.note === "string" ? n.note.slice(0, 1000) : "",
        color: typeof n.color === "string" && PALETTE[n.color] ? n.color : "ink",
        x: typeof n.x === "number" && Number.isFinite(n.x) ? n.x : 0,
        y: typeof n.y === "number" && Number.isFinite(n.y) ? n.y : 0,
      });
    }
    const ids = new Set(nodes.map((n) => n.id));
    const edges: ConceptEdge[] = [];
    for (const item of obj.edges) {
      if (typeof item !== "object" || item === null) continue;
      const e = item as Record<string, unknown>;
      if (typeof e.from !== "string" || typeof e.to !== "string") continue;
      if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
      edges.push({
        id: typeof e.id === "string" && e.id ? e.id : uid(),
        from: e.from,
        to: e.to,
        label: typeof e.label === "string" ? e.label.slice(0, 80) : "",
      });
    }
    const title =
      typeof obj.title === "string" && obj.title.trim()
        ? obj.title.trim().slice(0, 80)
        : "取り込んだマップ";
    return { title, data: { nodes, edges } };
  } catch {
    return null;
  }
}

/**
 * Deterministic force layout: springs along edges, repulsion between nodes,
 * gentle gravity to the centroid. Starts from current positions so the map
 * tidies up rather than jumping to an unrelated arrangement.
 */
export function tidyLayout(data: MapData): ConceptNode[] {
  const nodes = data.nodes.map((n) => ({ ...n }));
  if (nodes.length < 2) return nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const iterations = nodes.length > 120 ? 60 : 260;
  const rest = 200;
  for (let iter = 0; iter < iterations; iter++) {
    const cooling = 1 - iter / iterations;
    const fx = new Map<string, number>();
    const fy = new Map<string, number>();
    for (const n of nodes) {
      fx.set(n.id, 0);
      fy.set(n.id, 0);
    }
    // Repulsion
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!;
        const b = nodes[j]!;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let dist = Math.hypot(dx, dy);
        if (dist < 1) {
          dx = (i - j) * 3 + 1;
          dy = 2;
          dist = Math.hypot(dx, dy);
        }
        const force = Math.min(90000 / (dist * dist), 6);
        const ux = dx / dist;
        const uy = dy / dist;
        fx.set(a.id, (fx.get(a.id) ?? 0) + ux * force);
        fy.set(a.id, (fy.get(a.id) ?? 0) + uy * force);
        fx.set(b.id, (fx.get(b.id) ?? 0) - ux * force);
        fy.set(b.id, (fy.get(b.id) ?? 0) - uy * force);
      }
    }
    // Springs
    for (const edge of data.edges) {
      const a = byId.get(edge.from);
      const b = byId.get(edge.to);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.max(Math.hypot(dx, dy), 1);
      const force = ((dist - rest) / dist) * 0.045;
      fx.set(a.id, (fx.get(a.id) ?? 0) + dx * force);
      fy.set(a.id, (fy.get(a.id) ?? 0) + dy * force);
      fx.set(b.id, (fx.get(b.id) ?? 0) - dx * force);
      fy.set(b.id, (fy.get(b.id) ?? 0) - dy * force);
    }
    // Gravity to centroid
    const cx = nodes.reduce((s, n) => s + n.x, 0) / nodes.length;
    const cy = nodes.reduce((s, n) => s + n.y, 0) / nodes.length;
    for (const n of nodes) {
      const step = 0.35 + cooling * 0.65;
      n.x += ((fx.get(n.id) ?? 0) + (cx - n.x) * 0.004) * step;
      n.y += ((fy.get(n.id) ?? 0) + (cy - n.y) * 0.004) * step;
    }
  }
  return nodes;
}

/** A free spot near a parent node, preferring directions away from others. */
export function spotNear(parent: ConceptNode, nodes: ConceptNode[]): { x: number; y: number } {
  let best = { x: parent.x + 200, y: parent.y };
  let bestScore = -Infinity;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const candidate = {
      x: parent.x + Math.cos(angle) * 205,
      y: parent.y + Math.sin(angle) * 165,
    };
    let minDist = Infinity;
    for (const n of nodes) {
      minDist = Math.min(minDist, Math.hypot(n.x - candidate.x, n.y - candidate.y));
    }
    if (minDist > bestScore) {
      bestScore = minDist;
      best = candidate;
    }
  }
  return best;
}
