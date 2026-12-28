import { pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(), // 主键，插入时由 PostgreSQL 生成 UUID

  username: varchar("username", { length: 32 }).notNull().unique(), // 登录名，必填且唯一
  passwordHash: text("password_hash").notNull(), // 只保存服务端算出的密码哈希

  nickname: varchar("nickname", { length: 32 }).notNull(), // 社区昵称，允许重名
  avatarUrl: text("avatar_url"), // 头像地址，可以为空
  bio: varchar("bio", { length: 200 }), // 个人简介，最多 200 个字符，可以为空

  // 注册时默认使用数据库当前时间
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),

  // 注册时同样有默认值，后续修改资料时需要显式更新
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type UserRow = typeof users.$inferSelect; // 查询整行的类型，包含密码哈希
export type NewUser = typeof users.$inferInsert; // 插入一行时可以传入的字段类型
