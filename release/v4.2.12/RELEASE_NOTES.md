# X2MD v4.2.12

## 修复

- 适配新版 X 文章详情页带计数的书签按钮，恢复加入书签后自动保存 Markdown。
- 使用按钮的 `aria-pressed` 状态区分加入和取消书签，取消书签不再误触发保存。
- 适配新的文章标题、正文标记，保存完整正文、链接和列表，正确关联文章作者和原始帖子链接。
- 支持文章详情和专注模式，避免将正文引用的其他帖子误认为文章来源，或将评论附加为引用推文。
- 包含 v4.2.10–v4.2.11 的宽屏及底部精简按钮修复。

## 安装与限制

- `X2MD_Extension.zip`：Chrome 扩展，解压覆盖原扩展目录后重新加载。
- `X2MD_Mac.zip`：Apple Silicon Mac App，内置同版本扩展。
- Mac 包沿用本地 ad-hoc fallback，未进行 Developer ID 签名、Apple 公证或 Staple。
- 既有依赖的 npm audit 存在 10 moderate、9 high、1 critical；本次未升级依赖，未关闭审计门禁。本地验证发布不代表 GitHub Actions 全绿。
- 本次仅发布 Mac 与 Chrome 安装包，不提供新的 Windows 构建或 CI provenance 证明。

## 验证

- 在真实 Chrome 的新版文章详情页实测：加入书签触发 App `/save` 并生成完整 Markdown；取消书签不触发保存；重复收藏保留原有去重行为。
- 对用户反馈的文章核验完整正文、末尾参考资料、作者主页和来源链接，并确认不混入 CSS、评论或评论引用。
- TypeScript 检查、407 项 JS/TS 测试、11 项 Python 测试通过。
- 最终 Mac ZIP 解压后的 API、保存流程以及安装包结构、版本检查通过。
