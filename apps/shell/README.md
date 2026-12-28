# 回音里社区 · Shell

在仓库根目录按[项目指南](../../doc/项目指南/README.md#运行当前仓库)准备工作区。在本目录运行 `bun run dev`，打开 [服务状态页](http://localhost:5173/health)。首页 `/` 是欢迎页。

[当前组件与路由](../../doc/项目指南/03-微前端与TanStack.md#当前-shell-与路径别名)使用 TanStack Router。项目沿用[根目录 Oxc 配置](../../doc/项目指南/02-工程与工具.md)，无需按模板示例重新创建 `.oxlintrc.json`。

## 原始 Vite 模板参考

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
