import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const nodeSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  note: z.string().max(1000).default(""),
  color: z.string().max(24).default("ink"),
  x: z.number().finite(),
  y: z.number().finite(),
});

const edgeSchema = z.object({
  id: z.string().min(1).max(64),
  from: z.string().min(1).max(64),
  to: z.string().min(1).max(64),
  label: z.string().trim().max(80).default(""),
});

const mapDataSchema = z.object({
  nodes: z.array(nodeSchema).max(500),
  edges: z.array(edgeSchema).max(1000),
});

const mapSummarySchema = z.object({
  id: z.number(),
  title: z.string(),
  nodeCount: z.number(),
  edgeCount: z.number(),
  updated_at: z.string(),
});

function summarize(row: typeof schema.maps.$inferSelect) {
  let nodeCount = 0;
  let edgeCount = 0;
  try {
    const parsed = mapDataSchema.parse(JSON.parse(row.data));
    nodeCount = parsed.nodes.length;
    edgeCount = parsed.edges.length;
  } catch {
    // A malformed stored graph still lists; opening it surfaces the problem.
  }
  return {
    id: row.id,
    title: row.title,
    nodeCount,
    edgeCount,
    updated_at: row.updatedAt.toISOString(),
  };
}

export const Actions = {
  listMaps: defineAction({
    description: "概念マップの一覧を、概念数・関係数とともに新しい順に返す。",
    request: z.object({}),
    response: z.object({ maps: z.array(mapSummarySchema) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.maps)
        .orderBy(desc(schema.maps.updatedAt));
      return { maps: rows.map(summarize) };
    },
  }),

  getMap: defineAction({
    description: "指定した概念マップのタイトルとグラフ（概念と関係）全体を返す。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({
      map: z
        .object({
          id: z.number(),
          title: z.string(),
          data: mapDataSchema,
          updated_at: z.string(),
        })
        .nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.maps)
        .where(eq(schema.maps.id, args.id))
        .limit(1);
      if (!row) return { map: null };
      return {
        map: {
          id: row.id,
          title: row.title,
          data: mapDataSchema.parse(JSON.parse(row.data)),
          updated_at: row.updatedAt.toISOString(),
        },
      };
    },
  }),

  createMap: defineAction({
    description: "新しい概念マップを作成する。初期グラフを渡せば例や取り込みデータで始められる。",
    request: z.object({
      title: z.string().trim().min(1).max(80),
      data: mapDataSchema.default({ nodes: [], edges: [] }),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.maps)
        .values({ title: args.title, data: JSON.stringify(args.data) })
        .returning();
      if (!inserted) throw new Error("マップを作成できませんでした。");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  saveMap: defineAction({
    description: "概念マップのタイトルとグラフ全体を保存する（自動保存用）。",
    request: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(80),
      data: mapDataSchema,
    }),
    response: z.object({ ok: z.boolean(), updated_at: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const updated = await db
        .update(schema.maps)
        .set({ title: args.title, data: JSON.stringify(args.data), updatedAt: now })
        .where(eq(schema.maps.id, args.id))
        .returning();
      if (updated.length === 0) throw new Error("このマップは見つかりませんでした。");
      ctx.invalidateQueries();
      return { ok: true, updated_at: now.toISOString() };
    },
  }),

  deleteMap: defineAction({
    description: "概念マップを1つ削除する。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.maps).where(eq(schema.maps.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
