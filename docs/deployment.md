# GitHub Pages 发布

当前生产入口是 [裂域回响](https://adoin.github.io/ultraman-play/)。发布仓库 https://github.com/adoin/ultraman-play 使用 `main` 根目录作为 GitHub Pages 来源，存放构建后的静态站点。

## 发布

1. 在源码仓库运行 `npm test` 和 `npm run build`。发布构建不设置 `ASSET_BASE_URL`，通过 `SOURCE_REVISION` 记录被发布的源码提交。
2. 同步 `dist/` 的站点文件到独立发布仓库根目录，包括隐藏文件 `.nojekyll`，并清理前一版本残留的文件。提交并推送发布仓库的 `main`。
3. 等待 GitHub Pages 构建，再从 HTTPS 站点读取 `deployment.json`，核对 `version` 和 `revision`。检查入口、模型和姿态识别 WASM 都可从仓库子路径加载。

源码仓库的 GitHub Actions 只运行测试、构建及产物上传。EdgeOne 的仓库构建配置会主动退出，因此平台触发时也不会产生新的游戏发布。需在 EdgeOne 控制台关闭 Production 和 Preview 的 Auto Deploy 才能停止触发。LXI 旧站由文件管理器手动维护，发布同步只使用上面的 GitHub Pages 仓库。

独立资源域只作为兼容性测试保留。用 `ASSET_BASE_URL=https://assets.example.test` 构建，在 `npm run dev -- --dist` 运行时另开终端执行 `npm run test:cdn`，验证七个模型、WASM 及姿态 Worker 可以从模拟的 HTTPS 资源域加载。
