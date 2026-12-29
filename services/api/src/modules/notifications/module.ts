import { insertNotification } from "./adapters/persistence/insert-notification";
import { createNotificationApplication } from "./application/create-notification";

// 在模块加载时把 Drizzle 写入函数交给应用层，点赞和评论共用这套实现
export const { saveNotification } = createNotificationApplication(insertNotification);
