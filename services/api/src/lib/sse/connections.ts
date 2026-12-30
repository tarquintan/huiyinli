import type { SSEMessage } from "hono/streaming";

type SendEvent = (message: SSEMessage) => Promise<void>;

// 一个用户对应一组发送函数，每条 SSE 连接都有自己的发送函数
const connections = new Map<string, Set<SendEvent>>();

export function addConnection(userId: string, send: SendEvent) {
  const group = connections.get(userId) ?? new Set<SendEvent>();
  group.add(send);
  connections.set(userId, group);

  return () => {
    if (!group.delete(send)) return; // 已经清理过，重复调用直接返回
    if (group.size === 0) connections.delete(userId); // 最后一条断开才移除用户
  };
}

export function sendToUser(userId: string, message: SSEMessage) {
  const group = connections.get(userId);
  if (!group) return; // 当前进程没有这个用户的连接

  for (const send of group) {
    // 每条连接独立发送，慢连接不阻塞已读接口
    void send(message).catch(() => console.error("SSE 推送失败"));
  }
}
