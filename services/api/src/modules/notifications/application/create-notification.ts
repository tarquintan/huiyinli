import {
  buildNotification,
  type InteractionEvent,
  type Notification,
} from "../domain/notification";

// 新增时返回通知 ID，重复时返回 null，写入异常交给调用方处理
export type InsertNotification = (notification: Notification) => Promise<string | null>;

export function createNotificationApplication(insertNotification: InsertNotification) {
  function saveNotification(event: InteractionEvent) {
    const notification = buildNotification(event);
    return insertNotification(notification); // 将写入结果原样交给消费者
  }

  return { saveNotification };
}
