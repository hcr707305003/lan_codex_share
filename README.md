# 局域网共享 Codex 会话

在 Windows、macOS 或 Linux 本机共享 Codex Session，通过浏览器查看聊天历史和实时任务进度、发送文字、图片与文档，并在配置权限内操作本地工作区。支持固定会话列表或按“项目 → Session”发现全部会话，也可通过同机 Cloudflare Tunnel 或 frpc 提供公网入口，单个共享端口支持反代多个服务。

同一个 Web 端口还可动态反代本机和局域网 HTTP 服务，无需为每个服务添加子域名或配置条目。

[下载版本包](https://github.com/hcr707305003/lan_codex_share/releases/latest) · [配置示例](lan_config.example.toml) · [v0.6.5 更新说明](docs/releases/v0.6.5.md)

**公网部署请设置项目密码，并且只代理可信服务。无密码不是只读：访问者可以发送 Codex 任务、读取授权文件并操作可达的内网服务。**

## 导航

- [桌面控制台](#桌面控制台)：可视化启停、配置、组件管理与日志。
- [原生版本包](#原生版本包) / [源码安装](#首次安装)
- [运行与配置](#运行)
- [Cloudflare Tunnel 公网访问](#cloudflare-tunnel-公网访问)
- [frp 单端口公网访问](#frp-单端口公网访问)
- [动态反代与跨端口接口](#动态反代本机及局域网服务)
- [故障排查](#故障排查) / [升级](#升级)

社区：[LINUX DO](https://linux.do/)

## 界面预览

以下截图更新于 2026-10-13，使用 v0.5.1 源码与演示数据：网页会话为模拟数据，控制台未启动真实服务或隧道，不包含真实凭证或业务文件。

### 网页工作台

![LAN Codex Share 网页界面：项目分组、共享会话与 Markdown 回复](docs/screenshots/lan-codex-share-overview.png)

网页端提供项目与 Session 导航、实时执行过程、流式回复、模型切换和消息输入，多个局域网访问者可以同步查看同一任务进度。

### ZIP 压缩包预览

![ZIP 内 PDF 预览：紧凑工具栏与可调宽面板](docs/screenshots/lan-codex-share-pdf-preview.png)

返回目录、面包屑和下载入口集中在顶部，PDF 撑满面板剩余高度。PDF 使用浏览器原生阅读器，其内部工具栏、缩略图和缩放样式可能随浏览器而不同。

桌面端可拖动右侧预览面板的左边界调整宽度，当前浏览器会记住设置；双击分隔线恢复默认。分隔线获得键盘焦点后，可用左右方向键调整、Home 重置。手机窄屏继续使用全屏预览，拖动不会重新加载文件。

点击聊天中的本地 `.zip` 文件链接，可在右侧逐层浏览目录，通过面包屑返回上级；每页最多 100 项。顶部可下载整个 ZIP，每个文件也有独立下载入口。文件必须位于工作目录或 `preview_roots` 授权目录，预览和下载都沿用项目密码校验。

- 支持 Markdown、代码/文本、图片、PDF；工作区 `.doc`（Word 97 及之后的二进制格式）和 `.docx` 链接支持正文阅读预览，使用居中阅读区，不还原原始分页、图片、复杂排版、批注或修订。Word 预览不需要安装 Office，不执行宏或加载外部资源；文件损坏、加密或超出预览范围时会显示原因和原文件下载入口。Word 文件最多 20 MiB、正文最多 100,000 字符；下载不受正文预览字符范围影响。上传入口的旧版 `.doc` 仍需另存为 `.docx`。XLSX 可切换工作表，每张最多显示前 200 行、50 列，仅显示已保存的值，不计算公式；没有缓存结果会明确提示，日期可能显示原始数值。
- 旧版 DOC/XLS、XLSM、嵌套 ZIP 等仅提供下载；不支持浏览 RAR、7z、加密、多卷及 ZIP64。上传 ZIP/TAR.GZ 附件见下方“文档附件”。
- 浏览限制：ZIP 最多 200 MiB、5,000 个条目、32 层目录，中央目录最多 8 MiB；声明解压总量最多 500 MiB、单文件最多 25 MiB、压缩比最多 100:1。文本预览最多 2 MiB，DOCX 最多 100,000 字符。超限或损坏时会提示，仍可下载原包到本机查看。
- 解析在隔离子进程执行，超时 30 秒、监测内存上限 512 MiB，同时最多解析两个请求；繁忙时可稍后重试。不解压整包到工作区，不执行宏、公式或外部资源。关闭预览或切换文件会取消旧请求；压缩包内容变化后需要重新读取目录。

源码更新后请自行重启 Share 并刷新网页；这些预览能力不需要安装 Office。

### 创建聊天分叉

在当前会话右上角“…”菜单选择“创建聊天分叉”，确认后复制完整聊天历史，生成同项目的独立 Session，名称默认加“（分叉）”。新会话自动加入左侧共享任务并打开，也会登记到本机 Codex 客户端；客户端可能需要刷新或重新打开项目。原会话、项目文件和任务队列保持不变，不会自动向模型发送消息。

目前支持本机原生会话，需先等待来源任务和队列完成；大历史复制可能需要一些时间。创建中请等待结果。登记结果不确定时会提示已导入的 ID，请先在已有会话中查找，避免再次创建。分叉的历史记录可能保留原项目中的文件路径，项目文件及账号凭证不会随会话克隆。

### 原生会话历史管理（v0.6.0 新增）

在当前会话开启多选，点击记录或旁边的复选框，选择后删除。用户消息各自独立；“查看过程”和对应 Codex 回复共用一个复选框。删除会同步修改本机 Codex 原会话，Session ID 不变，不只是隐藏网页内容。

删除前会在 Codex 数据目录的 `history-edit-backups/` 保存原历史与索引备份，原生校验失败则恢复。支持长会话和已压缩历史；重建后保留其余原始记录供查看，后续模型上下文使用保留的近期内容。成功后自动重新接管原先由 Share 接管的会话；原先已释放的保持释放。当前仅开放已验证写锁兼容性的 Windows 原生历史删除。

### 文档附件（v0.3.0 新增）

常用开发附件也可直接选择或拖入：CSS、JS、TS、JSX、TSX、Vue、PY、Java、Go、PHP、SH、PS1、JSON、YAML/YML、TOML、XML、CSV、SQL、LOG、SVG，以及 ZIP、TAR.GZ 项目包。代码和 SVG 以文本显示，不执行或加载外部资源；压缩包显示目录预览，保留完整原包供 Codex 按需读取，不自动解压到项目目录。目录预览最多 1,000 项或约 20,000 字符，不改变原文件。

源码、配置、数据、MD/TXT 和日志在 100,000 字符内直接提供全文，超过后自动切换为原文件方式，不截取正文、不要求拆分，网页可查看完整文本并下载原文件。Word/PDF 的提取限制不变，Excel 沿用工作表节选和原文件读取。

点击发送框回形针或拖入 `.md`、`.txt`、`.html`、`.htm`、`.docx`、`.pdf`、`.xlsx`、`.xls`，可单独发送文档，或与问题、图片一起发送。文档以文件卡片显示，可下载原文件；AI 接收提取的文字和 Excel 各工作表的单元格内容，不需要安装 Word 或 Excel。图片仍支持 Ctrl+V 粘贴。

发送后点击附件文件名，即可在右侧预览，顶部支持刷新、下载和关闭；发送前的附件卡片仍仅用于选择和移除。MD 显示 Markdown 排版，TXT 显示纯文本，HTML/HTM 预览完整源码（包含标签和脚本源码），不执行脚本或加载外部资源；源码在消息文字范围内直接提供全部内容，超过 100,000 字符自动切换为完整原文件方式，让 Codex 读取文件，不截取源码、不要求拆分，DOCX 显示提取的段落及表格文字（不还原原始版式），PDF 使用浏览器内嵌查看器，不支持内嵌的浏览器可下载查看。Excel 支持切换工作表，每张表预览前 200 行、50 列；消息附带工作表目录、至多 20,000 字符的内容节选和完整原文件的本机路径，Codex 可按需读取全部工作表。Excel 不会因提取文字超过 100,000 字符而拒绝上传，原文件仍受单文件大小等上传限制。之前上传且原文件仍在的附件也支持预览，首次可能需要重新解析。

- `max_document_bytes` 默认 `20971520`（20 MiB，允许 1 字节至 20 MiB）；`max_documents` 默认 `5`（允许 1～20）；每条文档合计最多 100 MiB。配置可在控制台高级文件编辑模式中修改，保存后手动重启 Share。图片限额独立；公网 Tunnel 还可能限制整个 HTTP 请求大小。
- 源码、配置、数据及文本支持 UTF-8、带 BOM 的 UTF-16 和 GB18030；DOCX 提取正文段落和表格；PDF 按页提取可复制文字。**不包含文档图片、复杂排版、批注、修订及 OCR**。旧版 `.doc` 需另存为 `.docx`；扫描或加密 PDF 会给出明确提示。
- XLSX/XLS 读取单元格保存值，包含工作表名称和单元格坐标；不计算公式，不执行宏或访问外部链接。未缓存的 XLSX 公式结果会标记；日期可能显示原始数值。不还原样式、合并单元格、图片、图表或批注。加密工作簿请先移除密码，宏工作簿请另存为 XLSX。
- DOCX/PDF 每份最多提取 100,000 字符、每条此类文档总计最多 200,000 字符；超限需拆分，不静默截断。Excel 使用有明确提示的内容节选加完整原文件；源码、配置、数据和文本超出消息文字范围自动切换为完整原文件方式，不受上述提取文字上限拦截。复杂文档解析在独立进程内执行，单文件超时 30 秒；服务一次解析一个文件，繁忙时请重试。
- 浏览器刷新、会话切换后保留附件；原文件及消息关联位于配置同目录的 `runtime/lan/documents/`。已发送历史的下载依赖保留该目录；取消尚未开始的排队消息会清除对应附件，不删除其他消息文件。服务重启不恢复未执行的内存队列。
- 预览与下载沿用项目密码并核对 Session，Markdown/文字预览不会执行文档 HTML 或脚本，也不会运行宏或自动加载远程图片。PDF 预览仅允许同源内嵌。项目成员共享访问权限，不提供逐用户私密附件；不要上传不适合当前共享成员查看的材料。原文件和提取缓存保存在本机，缓存不会随聊天历史全量下发；提取文字会通过现有 Codex 配置交给模型服务。

源码升级需要在实际运行 Share 的 Python 环境执行 `python -m pip install -r requirements.txt`，然后由你手动重启服务并刷新页面。v0.3.0 及之后的发布包已包含文档处理依赖，无需安装 Word 或额外 Python 包。

仓库维护者发布新版本时，请按 [流水线构建与版本发布](PIPELINE_RELEASE.md) 操作；每个 Release 必须详细说明与功能相关的新增、修复、行为变化和升级提示。

## 桌面控制台

无需一直手改配置或切换终端，在本机窗口中管理 Share、frpc 和 Cloudflare Tunnel。**从 v0.2.1 起，五平台版本包同时包含桌面控制台和原有 Share/CLI 程序。**

![桌面控制台：服务总览](docs/screenshots/desktop-console-overview.png)

服务卡片显示状态、端口和可点击的访问入口。三个服务可分别启停，支持 FRP 与 Cloudflare 同时映射一个 Share 端口；打开控制台不会自动启动服务或连接隧道。

- **配置管理**：工作目录和预览目录支持选择文件夹；Session 使用列表管理；可设置权限、项目密码及任务结束提示。TOML/YAML 支持表单与高级文本模式，字段下方提供键名、用途及注意事项，点击“校验并保存”才写入。
- **隧道配置**：frpc 可设置服务器、Token、公网端口及随机代理名，并通过“应用 Share 端口”更新当前代理的本地端口草稿；Cloudflare 表单提供 Tunnel 名称、凭证文件选择、域名和回源地址。修改并保存 Share 端口时，可同步明确匹配的 FRP / 本地 YAML 回源，其他规则保留；Token 模式的回源需在 Cloudflare 控制台修改。
- **组件管理**：扫描默认安装路径或手动选择程序；可获取 GitHub 官方最新稳定版 frpc，也可打开官方下载页。安装和版本检测不会连接隧道。
- **运行日志**：按服务筛选、搜索、暂停显示及导出。暂停显示不会停止服务；导出或分享前仍需检查业务敏感内容。
- **外观**：石墨薄荷、暖白森林、午夜蓝、柔和紫四套主题，弹窗与表单统一换肤，设置本机保存。

![桌面控制台：Cloudflare 表单配置](docs/screenshots/desktop-console-cloudflare.png)

截图来自当前源码，使用演示配置和示例地址，不包含真实凭证或个人项目路径。多条已有 HTTP(S) 域名规则可选择编辑；复杂 YAML 仍可使用高级模式，原有未知字段与注释保留。

### 启动控制台

版本包解压后，Windows 双击 `lan_codex_desktop.exe`，macOS 打开 `LAN Codex Share.app`，Linux 运行 `./lan_codex_desktop`；均无需安装 Python。命令行可用 `--config=./lan_config.toml` 指定配置，默认读取发行目录中的配置（macOS 在 `.app` 外侧）。

源码桌面版推荐独立 CPython 3.12，在项目目录运行以下命令（桌面平台要求见 [完整说明](DESKTOP.md#发行平台)）。上游 Codex CLI 仍需本机安装并登录。

Windows PowerShell：

```powershell
python -m venv .venv-desktop
.\.venv-desktop\Scripts\python.exe -m pip install -r requirements-desktop.txt
.\start_lan_codex_desktop.cmd --config=./lan_config.toml
```

macOS / Linux：

```sh
python3 -m venv .venv-desktop
.venv-desktop/bin/python -m pip install -r requirements-desktop.txt
bash start_lan_codex_desktop.sh --config=./lan_config.toml
```

首次运行可在配置管理中创建示例，再选择工作目录并填写配置。保存不会自动重启运行中的服务。控制台只管理自己启动的进程；外部 Share 和明确匹配配置的单个外部 FRP 可在再次确认后关闭，外部 Cloudflare / Windows 隧道服务仅检测，不自动接管。

关闭窗口时可以选择：

- **后台运行 · 保留服务**：窗口隐藏到系统托盘，控制台继续运行；服务、日志、下载和未保存的配置保持原状。点击托盘图标或菜单“打开控制台”恢复窗口。无可用托盘时不可隐藏，可以取消并最小化。
- **仅退出控制台 · 保留服务**：退出窗口、托盘及 Qt 控制台进程，Share、frpc、Cloudflare 继续运行。控制台新启动的服务由不加载界面的轻量运行进程维持控制管道，脱敏滚动日志保存在配置目录的 `runtime/desktop/services/<服务名-随机标识>/desktop.log`（单份 5 MiB、保留两份轮转备份）。未保存配置会先提示；组件操作需先完成或取消。再次打开控制台会按原有规则检测外部服务，防止重复启动，不会自动接管。外部 Cloudflare 仍仅检测。
- **停止本客户端服务并退出**：再次确认后停止本客户端启动的服务，不关闭原本外部启动的服务。
- **取消**：不关闭窗口。

旧启动方式或正在停止的服务不能安全脱离时会提示，控制台不会偷偷重启服务；可继续保留窗口或使用托盘模式。只有明确确认独立运行后才退出控制台。以上功能不是开机自启，也不保证注销、关机后继续运行；托盘模式从终端启动时应保留终端。

详细配置、外部进程边界、平台要求和打包说明见 [桌面控制台文档](DESKTOP.md)。原有 `start_lan_codex_share.cmd/.sh` 仍只启动 Share，不会连带启动 frpc 或 Cloudflare。

## 前置条件

- Python 3.11 或更高版本；Windows 通常使用 `python`，macOS/Linux 通常使用 `python3`。
- Codex CLI 已安装并登录，`codex --version` 可用。

从 GitHub Release 下载原生版本包时不需要安装 Python，但仍需安装并登录 Codex CLI。

## 原生版本包

Release 提供 Windows x64、Linux x64、Linux ARM64、macOS Intel 和 macOS Apple Silicon 五个平台的 ZIP。解压后将 `lan_config.example.toml` 复制为 `lan_config.toml`，然后直接运行：

```text
lan_codex_share --config=lan_config.toml
```

Windows 程序名为 `lan_codex_share.exe`。未指定 `--config` 时，程序只读取可执行文件同目录的 `lan_config.toml`；显式相对路径按当前终端目录解析。一个程序同时支持 Share 和本机 CLI：

```text
lan_codex_share
lan_codex_share cli --config=lan_config.toml
lan_codex_share cli --config=lan_config.toml --session <Session ID>
```

版本包未进行 Windows 代码签名或 macOS 公证，首次运行可能出现未知发布者提示。Release 同时提供 `SHA256SUMS.txt`，建议在运行前核对 ZIP 的 SHA-256。

## 首次安装

Windows PowerShell：

```powershell
git clone https://github.com/hcr707305003/lan_codex_share.git lan-codex-share
cd lan-codex-share
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item lan_config.example.toml lan_config.toml
```

macOS/Linux：

```sh
git clone https://github.com/hcr707305003/lan_codex_share.git lan-codex-share
cd lan-codex-share
python3 -m venv .venv
./.venv/bin/python -m pip install -r requirements.txt
cp lan_config.example.toml lan_config.toml
chmod +x start_lan_codex_share.sh open_lan_codex_cli.sh
```

编辑 `lan_config.toml`，至少确认工作区、共享会话、权限模式、端口和文件预览目录。

## 运行

Windows 可以双击 `start_lan_codex_share.cmd`；macOS/Linux 在终端运行：

```sh
./start_lan_codex_share.sh
```

启动窗口会显示类似 `http://192.168.1.20:8765/` 的分享地址和 Session 数量。所有共享模式统一在网页左侧按“项目 → Session”导航，不再依赖顶部下拉框。选中的 ID 会写入地址栏，因此复制当前网址就能让同事直接打开同一会话。不同浏览器可以同时停留在不同 Session，互不抢占选择状态。其他设备无法连接时，请在当前系统防火墙中允许 Python/Codex 访问局域网；脚本不会自动修改防火墙。

左侧任务或当前任务菜单可选择“移出共享并释放”：释放占用、从当前配置的 `session_ids` 删除，并同步移出所有浏览器的任务列表；不删除真实会话、历史或文件。正在处理任务或仍有排队消息时不能移出。需要恢复共享时通过“新任务 → 已有会话”重新添加。

### 项目别名与公共公告（源码新增，尚未发布）

点击左侧项目名称旁的「说明」，即可在右侧查看、编辑项目资料：

- **项目别名**：替代目录名显示在左侧分组、当前项目名称和新任务项目选择中；留空恢复默认名称。不修改真实目录或 Session 标题。
- **公共公告**：使用 Markdown 记录项目用途、相关网站、测试说明和注意事项，支持编辑预览、链接与表格。别名最多 100 字符，公告最多 64 KiB。
- **多人共享**：同一工作目录的 Session 共用资料。保存后其他网页同步更新；同时编辑发生冲突时保留当前草稿，重新加载后再修改，避免覆盖他人的内容。

资料仅供人查看，**不会自动发送给 AI**，也不会改写业务项目的 README 或 AGENTS.md。文件预览仍受原有目录权限限制。

设置非空公告后，同项目的会话标题旁会显示「项目公告」，默认收起。点击入口以浮层阅读 Markdown，不挤压聊天布局，长公告独立滚动；点击外部、关闭按钮或按 Esc 收起。「编辑公告」直接打开右侧资料编辑。刷新或切换会话后恢复收起，其他人更新公告不会强制展开；清空公告后自动隐藏。正文仅在展开时读取，不随每条聊天进度重复加载。

沿用 Share 访问认证：所有能访问 Share 的人均可查看和编辑资料；未设置项目密码时，所有可访问该服务的人都可修改，请仅向可信用户开放。

资料保存于配置目录下的 `runtime/lan/project_profiles.json`，刷新、重启后仍然保留。升级迁移时请备份并保留 runtime，不要提交此文件到 Git。项目资料按规范化工作目录关联，移动业务项目目录后不会自动迁移旧资料。

### 网页新任务（源码新增，尚未发布）

点击左侧「＋ 新任务」后有两种操作：

- **已有会话**：按项目查看本机 Codex 会话，搜索标题或 ID，选择后点击「添加到共享任务」；也可粘贴完整 Session ID。只添加选中的会话，当前页面不跳转，点击左侧新条目再进入。列表每页最多 50 项，向下滚动继续加载；元数据最多缓存最近 10,000 项、缓存 30 秒，更早的会话可尝试直接粘贴 ID。
- **新建会话**：选择项目工作目录，默认当前任务所在项目，否则使用 Share 配置的 workspace。点击「创建并打开」后创建独立空 Session、加入左侧并打开；不向原会话发送消息，不自动开始 AI 任务。新会话使用当前 Share 的权限配置，工作目录只能从服务端核实的已有项目中选择。

原会话的任务和队列不受影响。切换时，当前页面内未发送文字及附件会按 Session 保留，切回可恢复；这些未发送草稿不跨页面刷新保存。其他浏览器会实时看到共享列表变化，但不会被强制切换。

当前会话右上角「⋯ → 重命名」可修改 Codex 会话名称（1～100 个字符）。保存成功后同步更新共享列表和会话标题，保留 Session ID、历史和队列；失败会保留输入供重试。此操作会写回 Codex，所有可访问 Share 的用户均可操作，旧版 Codex 不支持时会提示升级。

**访问范围提示：** 能访问此 Share 的用户可以浏览候选会话的标题、ID、项目信息并添加或新建会话；候选查询不读取历史正文、不恢复会话，只有明确添加后才纳入共享。候选元数据范围不受 `session_ids` 白名单限制，不适合把同一 Codex 账户中的项目元数据隔离给不同访客；有此隔离要求请使用独立账户/服务实例。应设置项目密码，仅向可信成员开放。新增会话不会自动扩大文件预览白名单。

共享名单统一保存在启动时实际使用的 `lan_config.toml`（或 `--config` 指定的 TOML）。网页添加/创建成功会写回 `session_ids`，移出共享同时释放占用并删除配置项。`runtime/lan/shared_sessions.json` 仅保留创建请求去重及旧数据迁移记录，不再自动补入名单；首次增删时若发现旧版额外记录，会询问导入还是仅使用配置名单。请保留 `runtime/`，不要提交到 GitHub。配置保存保留其他字段及注释，控制台旧草稿遇到网页修改会提示重新加载；手工或控制台更改仍需自行重启服务生效。

新增 `session_mode = "selected" | "all" | "auto"`。网页在 all/auto 模式增删前，会询问是否固定当前共享名单为 selected，防止被移出的会话自动重现。selected 模式删到 `session_ids = []` 时不共享任何会话，仍能使用新任务入口。省略 session_mode 的旧配置继续按下面的旧规则解释。

添加/创建失败会在弹框中提示，已有任务保持不变。创建超时或连接断开时重试同一请求不会重复创建；结果不确定时先到「已有会话」刷新确认。若提示“会话已创建，共享保存失败”，保留提示中的 ID，修复写入权限或磁盘空间后按 ID 添加，不必再次创建。已有 Session 被其他客户端占用时仍遵循原来的释放/重连规则，不强制关闭外部进程。

源码环境也可以直接使用统一入口：

```sh
python -m lan_codex_share --config=lan_config.toml
python -m lan_codex_share cli --config=lan_config.toml --session <Session ID>
```

网页端采用 Codex 风格的任务界面，支持 Enter 发送、Shift+Enter 换行、拖拽图片和 Ctrl+V 粘贴图片。它直接投影真实 Session：回复、可读的思考摘要、命令输出、工具调用和文件修改都会实时流式显示；执行中自动展开过程，完成后默认折叠，可随时手动重开。隐藏的原始推理链不会对外展示。

长会话首屏只获取最近 **20 轮问答**，向上滚动接近顶部时自动再读取 20 轮，无需点击加载按钮，完整历史不会删除。加载中显示状态并防止重复请求，失败时提供“重试加载历史”。加载旧消息会保持阅读位置；流式更新复用未变化的消息节点，不重建整段历史。“查看过程”展开后才读取工具输出、思考摘要和 Diff，每页 20 项，可查看更早或最新过程；图片懒加载。点击“回到最近 20 轮”可释放已加载旧内容，持续跟随底部时页面也会限制自动累积的轮次。切换 Session 或刷新页面不影响后台任务。

此优化减少浏览器传输和渲染量，但共享服务首次恢复 Session 仍会读取完整记录，单条极长回复也仍有渲染成本。源码更新后需要重启共享程序并刷新浏览器；重新同步历史导致旧分页游标失效时，刷新页面后可重新翻页。

### 公网加载与缓存

- 首页始终 `no-store`，引用带内容哈希的 JS/CSS 地址。仅前端应用代码和样式允许浏览器/CDN 长期公共缓存；文件内容变化后自动生成新地址，不会把新内容放到旧指纹地址下。资源提供 ETag，浏览器再次打开页面可复用未变化的文件。Cloudflare 是否命中缓存还取决于节点及已有缓存规则。
- 已经打开的页面不会被强制刷新；更新程序后刷新页面即可加载新版静态资源。服务端代码更新仍需要在任务空闲时重启共享程序。
- 新版实时连接直接发送最近 20 轮基线，后续只推送变化字段、消息及文字追加，不再每收到一次通知就额外 GET 快照。断线重连发送新的基线，避免文字重复追加；旧版通知模式仍兼容。主动上滑、展开过程等操作仍按需请求对应数据。
- 首页、登录、会话、图片、文件、下载和反代内容不纳入公共静态缓存。不要给整个域名设置“缓存所有内容”；尤其不能缓存带 CSRF Token 的首页或私有接口。实时流使用 `no-store, no-transform`，避免中间层缓存或转换影响推送。
- 这些优化减少重复下载及往返，不消除公网网络、TLS、Tunnel 链路或上游模型自身延迟。

回复中的本地文件 Markdown 链接可以点击，并在会话右侧预览。Markdown 会格式化显示，常见源码和文本提供行号；`文件路径:行号:列号` 会自动定位并高亮。图片和 PDF 也可内嵌查看。只允许读取 `workspace` 和 `preview_roots` 显式授权的目录。

共享服务和本机 CLI 启动器都连接 `127.0.0.1:app_server_port` 上的同一个 App Server，因此可以同时查看和操作 Session，不会争抢会话文件锁。若该端口已经由兼容的 Codex App Server 占用，启动器会直接复用。Windows 可以双击 `open_lan_codex_cli.cmd`；macOS/Linux 运行 `./open_lan_codex_cli.sh`。多会话配置默认打开第一项，也可以指定 Session：

```sh
./open_lan_codex_cli.sh --session <Session ID>
```

Windows 终端对应使用 `open_lan_codex_cli.cmd --session <Session ID>`。不要另起一个不同的 App Server 同时写入同一 Session。

Windows Git Bash 可以直接运行 `.sh`，脚本会自动识别 `.venv/Scripts/python.exe`。WSL 属于独立的 Linux 环境，应在 WSL 内创建 `.venv`、安装依赖并登录 Codex CLI，不要直接复用 Windows 虚拟环境。

配置文件为 `lan_config.toml`：

```toml
workspace = "../workspace"
session_ids = [
  "01xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "01yyyyyyyyyyyyyyyyyyyyyyyyyyyyyy",
]
permission_mode = "danger-full-access"
password = ""
notify_on_task_complete = false
cloudflare_origin = ""
frp_origin = ""
host = "0.0.0.0"
port = 8765
app_server_port = 4500
preview_roots = [
  "../another-project",
]
```

相对路径以 `lan_config.toml` 所在目录为基准。`lan_config.toml` 是本机配置，已被 Git 忽略；仓库只提交不含个人路径的 `lan_config.example.toml`。

### 任务结束提示与预览目录

`notify_on_task_complete = true` 开启网页常驻提示，缺省或 `false` 关闭。也可以在桌面控制台「配置管理 → Share」勾选“任务结束提示”并保存。保存后需手动重启 Share、刷新网页，不会自动启停任何服务。

开启后，当前查看 Session 的任务完成、失败或中断会在输入区上方靠右显示提示，必须点击 × 关闭；连续任务的提示可逐个关闭。多人查看时各自收到、各自关闭。刷新、切换 Session 或加载更早历史不会补弹旧任务；短暂重连对仍在当前快照内的任务去重，长时间断线且任务离开历史窗口则不补查。仅网页打开并已登录时工作，没有系统通知、声音或全 Session 后台提醒。

控制台中的 `preview_roots` 使用目录列表，通过“添加目录…”逐次选择目录，选中后可移除。新增路径优先相对配置文件保存，跨磁盘使用绝对路径，并自动去重；旧路径保持原样。只有点击“校验并保存”才写入配置，移除项不会删除磁盘文件。原始 TOML 编辑仍支持直接修改数组。

### 其他配置项

桌面控制台可在“配置管理 → Session 共享范围”选择指定会话、共享全部或自动单会话。指定会话以列表展示，支持批量添加、复制 ID、移除；无需手写数组。未添加输入会阻止保存，删除最后一项不会自动共享全部，移除也不会删除真实会话。保存后需手动重启 Share 生效；详情见 [桌面控制台说明](DESKTOP.md)。

- `session_ids = []`：获取本机全部未归档主 Session，排除子代理任务，并按“项目 → Session”分组。Session 首次打开时才建立连接；新任务会自动出现在目录中，无需重启服务。
- `session_ids = ["Session A", "Session B"]`：固定共享这些会话。每个会话拥有独立历史投影、处理状态、模型设置和等待队列，并可同时执行任务；任一会话恢复失败时启动会直接报错，不会自动创建替代会话。
- 完全删除 `session_ids` 和 `session_id` 配置项：单会话自动模式。复用 `runtime/lan/state.json` 保存的会话；没有记录时自动创建。
- 旧版 `session_id = "..."` 仍可读取，便于升级，但不能与 `session_ids` 同时配置。
- `permission_mode = "read-only"`：只读访问。
- `permission_mode = "workspace-write"`：允许修改工作区。
- `permission_mode = "danger-full-access"`：完全访问本机文件系统。
- `password = ""`：不启用登录；设置非空字符串后，浏览器需要先输入该密码。登录凭证从登录起固定有效 **30 天**（不会因访问自动延期），期间重启共享程序或关闭浏览器无需再次输入密码。浏览器禁用/清除 Cookie、无痕窗口关闭或切换访问域名时仍需登录。真实密码只应写入已忽略的 `lan_config.toml`。
- 登录签名密钥保存在配置文件旁的 `runtime/lan/auth.json`，升级时需保留该文件及其所在目录；它属于敏感运行数据，不要提交或分享。首次从旧版升级需重新登录一次。修改密码并重启后旧凭证失效；以空密码启动后再次开启密码也会使旧登录失效。需要主动撤销全部登录时，可停止共享程序、删除该文件后重新启动；不要恢复旧密钥备份来撤销登录。文件损坏、不可读或密钥无法写入时拒绝启动，不会退化为免登录。
- Cookie 使用 `HttpOnly`、`SameSite=Strict`，公网 HTTPS 入口附加 `Secure`。局域网 HTTP 登录不加 `Secure`，凭证没有传输加密，仅适合可信网络；公网请继续使用 HTTPS。浏览器不保存密码明文。
- `cloudflare_origin = ""`：Cloudflare 公网入口，填写完整 HTTPS 地址后启用，留空或省略关闭该入口。
- `frp_origin = ""`：frp 公网入口，支持 `http://IPv4:端口` 或 HTTPS 地址，留空或省略关闭该入口。HTTP 默认端口为 80，必须设置非空白项目密码。
- 两项都不配置/都留空时仅本机和局域网可访问；只填一项启用对应公网入口，两项同时填写则共用同一 Web 端口、Session、任务队列和项目密码。不同域名/IP 的浏览器登录各自保存 30 天，不能自动跨域免登录。这些字段是允许访问的入口，不会自动启动或停止 cloudflared/frpc。
- 旧版 `public_origin` 仍可单独使用；迁移到新字段时必须删除旧字段，即使其值为 `""`。旧字段与任意新字段同时出现会报配置冲突。不支持通配符、路径或查询参数；同一个 Host 和端口不能配置两种不同协议，以免回源无法区分。

网页目前没有交互式审批弹窗，因此审批策略固定为 `never`；实际访问范围由 `permission_mode` 限制。本机 CLI 会连接所选 Session，并采用相同权限模式。

模型选择器优先使用 App Server 返回的模型目录，同时为尚未列出 Astra 的旧版目录补充 `GPT-6 Astra`（请求 ID：`gpt-6-astra`）。兼容条目提供 low / medium / high / xhigh / max / ultra 思考强度和默认 / Fast 速度；服务端返回 Astra 时以服务端能力为准。条目可选不代表上游已开放权限，实际调用仍需账号及服务支持该模型。更新源码后重启共享服务即可加载新目录。

密码留空时，任何能访问地址的设备都可以读取共享聊天记录、发送任务、上传图片、取消当前任务，并在配置的权限范围内操作本机文件。配置非空密码可以阻止误入和普通未授权访问，但默认局域网 HTTP 仍可能被嗅探。`session_ids = []` 还会把发现到的所有 Session 项目目录加入文件预览授权范围。不要直接把 HTTP 端口映射到公网。

## Cloudflare Tunnel 公网访问

在本机配置中设置（域名和端口按实际替换）：

```toml
port = 9000
cloudflare_origin = "https://codex.example.com"
password = "请替换为你自己的长随机密码"
```

同一台电脑运行 `cloudflared`，在 Cloudflare Tunnel 中添加该域名的 Published application 路由，Service URL 填 `http://localhost:9000`，Path 留空。保留原始 Host，不要将 HTTP Host Header 覆写为 localhost；建议在 Cloudflare 开启 HTTP 到 HTTPS 重定向。若希望只用项目密码，可不创建 Cloudflare Access 应用（已经创建的则移除该域名对应的 Access 保护），Tunnel 本身仍保留。随后重启共享服务并刷新网页。

- 此入口只接受 `cloudflare_origin` 指定的域名和端口，发送操作仍校验对应 HTTPS Origin 和 CSRF；可同时配置 `frp_origin`，现有局域网 HTTP 入口不变。
- 公网域名的回源连接必须来自本机回环地址；不接受其他局域网设备冒充代理，不信任 `X-Forwarded-Host`、`X-Forwarded-Proto`、`X-Forwarded-For` 或 `CF-Connecting-IP` 来放行请求。`cloudflared` 不应运行在另一台电脑或独立容器网络中。
- 设置密码后，会话、事件流、图片、文件预览和下载、任务操作均要求项目登录。HTTPS 登录 Cookie 使用 `Secure`、`HttpOnly`、`SameSite=Strict`；局域网 HTTP 登录单独保留兼容行为。
- 允许临时设置 `password = ""` 完全免登录，启动时会输出公网安全警告。**这不是匿名只读模式：所有访问者均可发送任务、读取授权文件，并按配置权限操作本机。** 强烈建议设置密码，并限制共享 Session 和权限。
- 登录失败限流按直接连接地址计算，同一个本机 Tunnel 的访问者共享限流额度：一分钟内五次失败后暂时禁止登录。忽略转发 IP 是为了防止伪造请求头绕过限流。
- 修改密码或公网地址需要重启共享服务；仅重启仍保留 30 天登录，改密码会撤销旧凭证，换域名/IP 需重新登录。域名和真实密码只放在已忽略的本机配置中。

程序不会自动安装、启动或管理 Tunnel。

## frp 单端口公网访问

适用于已有 frps、使用服务器 **IP＋端口** 访问的场景。frpc 只配置一条 TCP 转发：`公网 IP:20000 → 同机 frpc → 127.0.0.1:9000`，其他服务继续由 Share 的 `/proxy/目标:端口/` 分发，不需要逐个增加 frp 代理。

以下 `192.0.2.10` 是文档专用示例地址，必须替换为实际服务器 IP。在已有 `lan_config.toml` 中修改对应字段（不要重复添加同名字段）：

```toml
port = 9000
frp_origin = "http://192.0.2.10:20000"
password = "请替换为自己的长随机项目密码"
```

1. 下载与 frps 兼容的平台版 frpc，将 `frpc.exe`（Windows）或可执行的 `frpc`（macOS/Linux）放在项目同目录，或加入 PATH。
2. 复制 [frpc.example.toml](frpc.example.toml) 为 `frpc.toml`，修改 `serverAddr` 和 `auth.token`。保留 `localIP = "127.0.0.1"`、`localPort = 9000`；`remotePort = 20000` 必须在 frps 允许范围内且未被其他代理占用。
3. 手动启动共享程序，再在另一终端运行 `start_frpc.cmd` 或 `sh ./start_frpc.sh`。脚本默认读取同目录 `frpc.toml`；可传入配置路径，例如 `start_frpc.cmd "D:\configs\team.toml"` 或 `sh ./start_frpc.sh ./configs/team.toml`。自定义相对路径按当前终端目录解析；脚本不安装程序、不后台托管，也不会启动或停止 Share/业务服务。
4. 访问以下入口：

```text
http://192.0.2.10:20000/
http://192.0.2.10:20000/?session=会话ID
http://192.0.2.10:20000/proxy/localhost:13333/
http://192.0.2.10:20000/proxy/localhost:3301/#/login
```

`serverPort = 7000` 是 frpc 连接 frps 的控制端口，`remotePort = 20000` 才是浏览器业务端口；“一个端口”指多个业务复用一个访问端口，不表示服务器总共只需开放一个端口。新增本地服务直接换 `/proxy/` 路径，不改 frpc 配置。frp TCP 转发方式参见 [frp 官方说明](https://github.com/fatedier/frp#access-your-computer-in-a-lan-network-via-ssh)。

注意事项：

- HTTP 公网必须设置项目密码，frp token 只用于 frpc/frps 连接认证，不能替代网页登录密码。登录、30 天凭证、SSE 流式回复、图片和文件权限继续沿用现有机制。
- **浏览器到公网服务器的 HTTP 流量是明文，包括密码、Cookie 和聊天内容。`transport.tls.enable = true` 只保护 frpc/frps 链路。** 敏感使用请在公网入口增加可信 HTTPS，不能把设置密码理解为传输加密。
- 浏览器 Cookie 不按端口隔离。同一公网 IP 的其他端口不构成可靠的 Cookie 安全边界，不应与不可信服务共用此 IP；公网多租户部署优先使用专属 HTTPS 域名。
- frpc 必须在共享程序同机运行并回源 `127.0.0.1:9000`。独立容器网络或另一台设备回源会被拒绝；不启用 PROXY protocol，不改写原始 Host，不依赖伪造转发头。对外只开放 frps 所需端口，不要直接暴露本机 Share 或 App Server。
- `frp_origin` 与 `cloudflare_origin` 可同时填写；两个客户端都回源 `127.0.0.1:9000` 即可，不需要启动两个 Share。任选一项或都不配置也支持，原有局域网入口不变。更改配置后手动重启 Share；程序不改 frps、安全组、防火墙或服务器证书。
- `frpc.toml`、`frpc.local.toml` 及同目录 frpc 二进制已忽略，不会自动提交；不要把真实 IP/token 写入示例文件。当前 frpc 脚本作为源码配套使用，不代表版本包已内置 frpc。

## 动态反代本机及局域网服务

### 网页公网入口与代理地址怎么用

已配置 `frp_origin` / `cloudflare_origin` 且检测到对应本机隧道运行时，左上角 Codex 右侧会显示蓝色 FRP、橙色 Cloudflare 图标。点击会在新标签页打开该公网入口并保留当前 Session；悬停可查看地址和代理示例。检测到进程不代表它的配置与当前 Share 匹配，也不代表公网可达。未启动、权限不足或检测失败时隐藏，约每 10 秒更新一次。

要访问其他服务，使用 **公网入口 + `/proxy/目标主机:目标端口/`**，不需要给 FRP 或 Tunnel 新增端口映射。例如公网入口为 `https://codex.example.com`：

| 想访问的服务（从 Share 电脑看） | 浏览器访问地址 |
| --- | --- |
| 本机 `http://127.0.0.1:13333/` | `https://codex.example.com/proxy/127.0.0.1:13333/` |
| 本机前端 `http://127.0.0.1:3301/#/login` | `https://codex.example.com/proxy/127.0.0.1:3301/#/login` |
| 局域网 `http://192.168.1.20:1122/` | `https://codex.example.com/proxy/192.168.1.20:1122/` |

FRP 的 IP＋端口入口同理，例如 `http://192.0.2.10:20000/proxy/127.0.0.1:13333/`。这里只是示例地址，请替换为自己的配置。

注意：`127.0.0.1` / `localhost` 指 **运行 Share 的电脑**，不是打开浏览器的电脑；目标服务必须已启动且 Share 电脑能访问。代理地址无需附加 `?session=...`，也不要把目标服务的 `http://` 放进 `/proxy/` 后面。已有项目密码仍需登录；共享反代会让有权限的访问者访问这些本机/内网服务，请只向可信人员开放。

无需配置服务列表，也无需新增子域名。保持同一条 Tunnel 路由回源到共享程序的 Web 端口，在网址后加 `/proxy/目标:端口/` 即可。例如：

```text
https://codex.example.com/proxy/localhost:1122/
https://codex.example.com/proxy/localhost:13333/
https://codex.example.com/proxy/192.168.1.20:3301/
https://codex.example.com/proxy/192.168.1.20:3301/#/login
http://192.168.1.20:9000/proxy/localhost:1122/
```

`localhost` 指运行共享程序的电脑，不是访客电脑。末尾可以继续添加目标路径及查询参数，例如 `/proxy/localhost:1122/api/items?page=1`。原来的根路径和 `?session=...` 仍用于 Codex 会话。未带结尾 `/` 的服务根入口会自动补齐。

`#/login` 等片段保留给目标前端路由，不会发送到服务器；选择代理服务必须使用 `/proxy/目标:端口/` 路径，不能只在首页后面添加 `#端口`。例如前端运行在 3301、API 运行在 13333 时，打开前端的代理入口即可，常见 HTTP API 请求会按实际端口自动映射。

### 支持范围

- 目标使用 `localhost`、规范 IPv4 地址或 `[::1]`，必须显式填写端口；仅允许回环地址及 `10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`。不解析任意域名，不代理公网、链路本地或云元数据地址。
- 禁止代理当前共享 Web 端口和配置的 Codex App Server 端口（默认 4500），该限制对所有目标 IP 生效。
- 回源协议是 HTTP；支持 GET、HEAD、POST、PUT、PATCH、DELETE、OPTIONS，以及 WebSocket 双向转发。不是任意 TCP 代理，不支持 CONNECT、数据库协议或 HTTPS-only 回源。
- 支持查询参数、普通表单、二进制和 multipart 上传、chunked 上传、文件下载及 SSE 流式响应。单次上传最多 128 MiB，超过 1 MiB 时临时写盘，结束后清理；HTTP 读写超时为 30 秒，WebSocket 单方向空闲超时为 30 分钟。Tunnel 自身的限制也仍然适用。
- 不启动、重启或修改目标服务；连接失败返回 502，非法地址返回 400/403。

### 登录与安全边界

项目密码统一保护反代入口。设置密码时，首次直接打开反代网址会提示先去共享首页登录，登录后刷新反代页即可。密码为空时完全免登录，**任何能访问入口的人都可以访问允许范围内的本机和内网 HTTP 服务，而不只是查看网页**；`permission_mode` 仅约束 Codex 任务，不约束目标服务自身的功能。目标服务原有登录保护仍保留。

反代写入和 WebSocket 请求要求本站 Origin，不能直接套用 Codex 的 JSON/CSRF 请求格式。转发时移除共享登录 Cookie、共享 CSRF Token 及访客伪造的代理头；目标的 `Set-Cookie` 路径限制到对应 `/proxy/目标:端口/` 下，不能覆盖共享登录 Cookie。

**同域名子路径并不是浏览器安全隔离。** 代理页的 JavaScript 与共享页面同源，必须只接入可信服务；Cookie 路径处理不等于沙箱，不能防止恶意同源脚本访问共享接口。不要把无密码动态代理长期公开到互联网。

### 子路径兼容性

程序会尽力处理常见 HTML/CSS 资源地址、重定向、服务 Cookie，以及浏览器的 fetch、XHR、WebSocket、EventSource 和 History API。根路径模块或资源请求若带有同源反代页 Referer，会重定向回该服务前缀，不依赖全局“当前服务”状态。

支持前后端跨端口自动转发。例如打开 `/proxy/127.0.0.1:3301/` 后，页面里的 `http://localhost:13333/api/users` 会自动经同域名的 `/proxy/localhost:13333/api/users` 请求共享电脑上的后端，无需再配置一个 Tunnel 或修改前端 API 地址。覆盖 fetch/Request、XHR（包括使用 XHR 的 Axios）、WebSocket、EventSource，以及支持改写的 HTML/CSS 资源地址和重定向。`localhost`、回环及 RFC1918 地址会按各自端口转发，已有 `/proxy/` 链接不会重复加前缀，公网地址保持不变。

浏览器侧的自动跨服务映射仅适用于 HTTP/WS 回源（未指定端口时为 80）；不会把写明 `https://` 或 `wss://` 的其他本地服务降级为 HTTP。下文针对 JSON 中当前后端资源地址的兼容处理是限定例外。协议相对的本地资源地址（例如 `//localhost:13333/image.png`）按 HTTP 回源处理。所有映射仍受项目密码、目标地址及禁止端口规则约束。

跨地址改写带正文的 `Request` 对象时，会先在浏览器内存中读取正文再发送，以兼容共享服务的 HTTP/1.1；这种调用方式不保留浏览器端流式上传。普通 fetch/XHR 上传仍沿用原调用方式，服务端上传大小限制不变。

不超过 2 MiB 的未压缩 JSON（`application/json` 或 `application/*+json`）支持一个限定的资源地址适配：如果完整 URL 字符串值指向当前响应后端的同一主机和端口，会转换为当前分享域名及该后端的反代路径。例如 HTTP 后端根据转发协议头生成 `https://内网IP:端口/二维码地址`，也能通过原 HTTP 反代加载。查询参数保留；不改对象键、普通文字、数字、公网域名或其他后端地址，不等于支持任意 HTTPS 回源。压缩、超限及部分响应不改写。

只有不超过 2 MiB 的未压缩 HTML/CSS/JSON 会缓冲适配；其他内容保持流式透传。不批量替换 JavaScript，JSON 只替换上述完整资源 URL，不重新序列化业务数字。严格 CSP、资源完整性校验、前端路由 base、Worker、JavaScript 直接设置 Cookie 或动态导航等场景可能仍需应用侧适配。不会取消目标应用的 CSP 或原有权限限制，也不保证所有 Web 应用零配置兼容。

## 故障排查

长会话启动使用 Codex 原生历史分页，恢复会话时先取元信息，再按时间顺序加载全部历史，避免单次整段传输。每页记录已读取轮次；不支持分页的旧版 Codex 会回退到原有读取方式。超时错误会显示具体请求方法和等待秒数。

右上角“…”菜单 → **压缩会话上下文**，确认后调用 Codex 原生压缩，所有访问者可同步查看进度。需先等待当前任务和队列结束；此操作会调整后续模型使用的上下文，已有聊天记录仍保留，不保证历史文件体积或磁盘读取时间变小。压缩可能调用当前模型，上游不可用时会失败；不支持此接口的旧 Codex 会提示升级。

多会话启动可在 `lan_config.toml` 顶层设置 `session_init_workers = 4`（默认 4，必须为正整数，1 为串行），或在桌面控制台配置管理中修改“会话初始化线程数”。固定共享会话按此上限并行加载，等待所有会话初始化完成或失败后才开放网页，日志逐项显示进度和耗时。失败会话显示原因，不影响已成功的会话；模型目录另行后台查询，不阻塞会话就绪。修改后需自行重启 Share。

| 现象 | 检查方法 |
| --- | --- |
| 内网能打开，公网返回 Cloudflare 502 | 先确认共享程序仍在运行，再从 Tunnel 所在电脑访问 `http://127.0.0.1:Web端口/`。检查 Tunnel 回源端口及 HTTP 协议；仅凭 502 不能断定是应用、网络还是 Tunnel 出错。 |
| 页面返回 200，但仍然白屏 | 在浏览器 Network 中检查必需的 JS/CSS 是否失败。Vite 开发页面会产生大量模块请求；v0.1.6 增大连接等待队列以缓解突发连接重置，但不保证消除所有 502。 |
| 二维码或接口返回的图片加载失败 | 检查返回 URL 的主机、端口及协议。同一后端 JSON 资源 URL 可自动适配；其他 HTTPS 服务、压缩或超限 JSON 不在该处理范围。 |
| 代理页提示先登录或返回 401 | 先在共享首页输入项目密码，再刷新代理页；目标服务自己的登录可能仍然需要。 |
| 返回 400/403 | 核对对应的 `cloudflare_origin` / `frp_origin`（或旧 `public_origin`）、Host、Origin、显式端口和目标地址范围；共享端口与 App Server 端口不能作为反代目标。不要通过伪造转发头绕过检查。 |
| 某项 WebSocket 功能失败 | 确认对应端口确实运行 WebSocket 服务。目标服务本身不可用时，反代不会将它启动。 |

停止程序时按一次 Ctrl+C，等待后台连接清理结束。连续中断可能打断现有清理流程并显示 `KeyboardInterrupt`；本版本没有修复重复 Ctrl+C 的退出体验。CMD 出现 `Terminate batch job (Y/N)?` 时输入 `Y`，不必反复按 Ctrl+C。

## 升级

1. 备份并保留本机 `lan_config.toml` 和 `runtime/`，不要用示例配置覆盖真实配置。
2. 停止旧共享程序，替换对应平台程序；源码用户更新代码并使用现有虚拟环境安装 `requirements.txt`。
3. 仅需内网访问时将 `cloudflare_origin` 和 `frp_origin` 都留空；需要公网时任选一项或同时配置两项，按上文设置同机穿透客户端和项目密码。由旧配置迁移时删除 `public_origin`，不要与新字段混用。
4. 重新启动共享程序并刷新浏览器。本版本包含服务端改动，仅刷新页面不能使全部修复生效。

升级不会自动安装或重启 Tunnel，也不需要本工具修改或重启被代理的业务服务。版本包不包含个人配置、聊天运行数据或日志；完整功能变更见 [版本发布记录](https://github.com/hcr707305003/lan_codex_share/releases)。

## 跨电脑迁移原生 Codex 会话

在源电脑的 Share 网页右上角菜单选择 **导出会话迁移包**，在共享任务列表中勾选一个或多个会话（支持全选，每个会话分别下载独立迁移包）；等待当前任务及队列结束后再导出。
在目标电脑运行 Share，在网页右上角菜单选择 **导入会话迁移包**，选择 ZIP 和目标电脑的项目目录，再点击 **导入并加入共享**。

- 导入的是运行 Share 的电脑，不是浏览器所在的电脑。目标电脑需安装并登录 Codex，先在 Codex 打开项目，使其出现在项目列表。
- 保留 Session ID、名称及原生历史，映射运行时工作目录，并加入配置中的 `session_ids`；不覆盖同 ID 会话。
- 项目别名和公告会随包导出，仅在目标项目尚无资料时写入。
- 迁移包不包含账号凭据、项目代码或历史中引用的外部文件。请另行迁移项目代码和附件；历史中的原路径不会自动重写。
- 当前只支持本机原生历史文件，迁移包及原生历史不设固定大小上限，服务端使用临时文件分块传输与逐条校验；受可用磁盘、浏览器及反向代理上传限制约束。使用 Codex 的实验性原生恢复接口，版本不兼容时会报告错误。
- 原生 Codex 列表可能需要刷新或重新打开项目。Share 与客户端同时操作同一会话时仍受原生单写入者约束；需要切回客户端时先在 Share 释放会话。
- 若提示“文件已导入，登记或共享未完成”，保留提示的 Session ID，在已有会话列表查找；不会自动覆盖或重复导入。

- 同机复制或目标电脑已有同 ID 时，可勾选 **导入为副本**：生成新 Session ID，名称附加“（副本）”，原会话不变。默认不勾选，仍按原 ID 迁移。
