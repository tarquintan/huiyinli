import { z } from "zod";

import { runRedis } from "./redis";

const profileTtlSeconds = 60 * 60; // 公开资料最多缓存一小时

const publicProfileSchema = z.strictObject({
  id: z.uuid(),
  nickname: z.string(),
  avatarUrl: z.string().nullable(),
  bio: z.string().nullable(),
});

type PublicProfile = z.infer<typeof publicProfileSchema>;

function buildProfileKey(userId: string) {
  return `user:${userId}`; // 用用户主键定位资料，同一账号的多个会话共用
}

export async function getCachedUserProfile(userId: string) {
  const profileKey = buildProfileKey(userId);
  const fields = await runRedis(
    (redis) => redis.hmget(profileKey, "nickname", "avatarUrl", "bio"),
    true, // 只读查询可以沿用一次断线重试
  );

  if (fields === undefined) return undefined; // Redis 不可用，直接查数据库

  const [nickname, avatarUrl, bio] = fields; // 返回顺序与 HMGET 的字段顺序一致
  if (nickname === null || avatarUrl === null || bio === null) return null; // 缺字段，回源重建

  try {
    const result = publicProfileSchema.safeParse({
      id: userId, // 用户 ID 已包含在键名中
      nickname,
      avatarUrl: JSON.parse(avatarUrl),
      bio: JSON.parse(bio),
    });

    return result.success ? result.data : null; // 类型不符合预期，按未命中处理
  } catch {
    return null; // JSON 损坏也允许回源
  }
}

export async function cacheUserProfile(profile: PublicProfile) {
  const profileKey = buildProfileKey(profile.id);
  const saved = await runRedis((redis) =>
    redis.hsetex(
      profileKey,
      "EX",
      profileTtlSeconds,
      "FIELDS",
      3, // 三对字段和值，在同一条命令中设置过期时间
      "nickname",
      profile.nickname,
      "avatarUrl",
      JSON.stringify(profile.avatarUrl), // 区分 null、空字符串和普通文本
      "bio",
      JSON.stringify(profile.bio),
    ),
  );

  return saved === 1; // 回填失败时仍可返回数据库查到的资料
}

export async function invalidateUserProfileCache(userId: string) {
  const profileKey = buildProfileKey(userId);
  const deleted = await runRedis((redis) => redis.del(profileKey), true); // 只删除这个用户的公开资料

  return deleted !== undefined; // 1 表示已删除，0 表示键已不存在，两种都成功
}
