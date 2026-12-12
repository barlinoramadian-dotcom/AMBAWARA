// Export your models here. Add one export per file
// export * from "./posts";
//
// Each model/table should ideally be split into different files.
// Each model/table should define a Drizzle table, insert schema, and types:
//
//   import { pgTable, text, serial } from "drizzle-orm/pg-core";
//   import { createInsertSchema } from "drizzle-zod";
//   import { z } from "zod/v4";
//
//   export const postsTable = pgTable("posts", {
//     id: serial("id").primaryKey(),
//     title: text("title").notNull(),
//   });
//
//   export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true });
//   export type InsertPost = z.infer<typeof insertPostSchema>;
//   export type Post = typeof postsTable.$inferSelect;

import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const fileHistoryTable = pgTable("file_history", {
  id: serial("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  kind: text("kind").notNull(),
  filename: text("filename").notNull(),
  content: text("content").notNull(),
  count: integer("count").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const downloadFilesTable = pgTable("download_files", {
  token: text("token").primaryKey(),
  sessionId: text("session_id").notNull(),
  filename: text("filename").notNull(),
  content: text("content").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export type FileHistory = typeof fileHistoryTable.$inferSelect;