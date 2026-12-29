export { getDatabase, closeDatabase, DatabaseNotConfiguredError, type AppDb } from "./client"; // 让其他工作区可以通过包名导入数据库实例
export { checkDatabase } from "./health"; // 统一导出数据库健康检查
