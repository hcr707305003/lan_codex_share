# Word 文件预览优化

目标：工作区 DOC/DOCX 链接在右侧显示可阅读的正文，下载始终保留原文件。

方案：沿用已有目录授权与独立解析进程；DOCX 复用正文提取，DOC 按 MS-DOC 的 FIB/CLX/PlcPcd 读取主文档字符，不启动 Office，不执行宏或访问外部资源。只读正文，不承诺原版排版、图片、修订、批注或页眉页脚。损坏、加密、旧格式、超限文件返回下载卡片及原因。

参考：https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-doc/01d5d8c4-cf9c-4ef9-80fd-439e763cfe01

实施（当前分支，用户已约定自主按推荐方案处理）：
- [x] 新增 word_preview.py，使用现有 xlrd 的 OLE 读取能力及严格边界校验解析 Word 97+ 主文档。
- [x] archive_worker.py 增加 word 操作，工作区路由按已有授权后调用，失败保留下载。
- [x] app.js/style.css 增加文档阅读视图和友好的不支持格式卡片；不把文档内容插入 HTML。
- [x] 覆盖 Unicode/压缩及混合片段、字段结果、损坏及加密输入、HTTP 预览与下载、前端渲染；复用原有目录边界测试，核对实际 DOC/DOCX 正文。
- [x] 本地模拟页面查看宽/窄预览；更新 README。用户随后要求打包发布，纳入 v0.6.3；不操作真实服务。

验证：全量 Python 1027 项、JavaScript 105 项通过；追加混合片段及顺序校验后，相关 Python 25 项和前端 13 项通过。实际 DOC 提取 12176 字符、DOCX 12047 字符，均含预期标题和接口字段，原文未修改。Playwright 检查 1440/900 宽度的文档阅读页及解析失败下载卡片，900 宽度下页面无横向溢出。截图位于 output/playwright/word-preview-*.png（模拟资料，未加入版本库）。

发布验证：最终全量 Python 1029 项及 JavaScript 105 项通过；Windows GUI/CLI 组装包启动及冻结解析进程的 Word 预览检查通过。并行构建期间曾有一项既有桌面 SIGINT 定时退出测试超时，独立复测 4 项及无构建并发的全量回归均通过。
