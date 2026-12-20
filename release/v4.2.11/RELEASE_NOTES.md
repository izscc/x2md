# X2MD v4.2.11

## 修复与调整

- 包含 v4.2.10 的新版 X 页面宽屏修复：恢复宽屏按钮，隐藏右侧栏，主栏与信息流最高扩至 900px。
- 适配新版 X 帖子结构，恢复复制正文、显示翻译按钮，统一放到帖子底部操作栏。
- 隐藏底部转帖按钮及对应计数，释放按钮空间。
- 视频及录音下载按钮只显示下载箭头，保留悬停提示、无障碍名称和长按检测 CC 字幕功能。
- 适配新版正文节点，修复复制和翻译按钮恢复后仍无法定位正文的问题。

## 安装与限制

- `X2MD_Extension.zip`：Chrome 扩展；解压覆盖原扩展目录后，在扩展管理页重新加载。
- `X2MD_Mac.zip`：Apple Silicon Mac App，内置同版本 Chrome 扩展。
- 当前 Mac 包沿用本地 ad-hoc fallback，未进行 Developer ID 签名、Apple 公证或 Staple。
- 既有依赖的 npm audit 检查存在 10 moderate、9 high、1 critical，本次未升级依赖，未修改或关闭审计门禁；本地验证产物不代表 GitHub Actions 全绿。
- 本次仅更新 Mac 和 Chrome 安装包，不提供新的 Windows 构建或 CI provenance 证明。

## 验证

- Chrome 实测：复制与翻译按钮位于底部且无重复；复制成功反馈、内联翻译及原文切换正常，转帖按钮隐藏，下载按钮无文字。
- TypeScript 检查、404 项 JS/TS 测试、11 项 Python 测试通过。
- 最终 Mac ZIP 解压后的 `/ping`、`/save`、`/status`、`/log`、`/open` 冒烟及包结构/版本检查通过。
