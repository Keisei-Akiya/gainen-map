import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One concept map: a title plus its graph (nodes + labeled edges) as JSON.
// The graph is edited as a whole on the canvas and saved as a whole, so it
// lives in one column rather than normalized node/edge tables.
export const maps = sqliteTable("maps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  data: text("data").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
