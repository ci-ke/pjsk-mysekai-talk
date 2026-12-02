# My SEKAI 蓝图与对话查看器

追踪你在「世界计划」My SEKAI 中的家具蓝图收集和角色家具对话观看进度的网页工具。

## 功能

- **全量家具目录** — 涵盖所有家具（含门 Gate），每个家具都有对应的蓝图条目（真实蓝图或无蓝图家具）
- **多语言支持** — 简体中文 / 日本語 / 繁體中文 / English / 한국어，独立数据文件
- **蓝图收集追踪** — 分别上传 My SEKAI 和 Suite JSON，自动解析蓝图持有与对话进度
- **Haruki 数据源获取** — 填写区服与游戏 ID，直接拿到 Haruki 工具箱公开的抓包 JSON（下载后上传，或本地运行时一键导入）
- **角色家具对话进度** — 以对话组为单位统计已读/未读状态（组内任一对话已读即算整组已读），含隐藏对话标记；未读对话组可手动标记为已读（浏览器缓存）
- **多维度筛选** — 持有状态（全部家具 / 全部蓝图 / 已持有 / 未持有 / 无需蓝图）、角色（多选，Miku 按团体拆分）、对话状态（仅未读 / 仅已读 / 全部已读）、主副分类、关键词搜索
- **获取时间排序** — 按蓝图获取时间（`obtainedAt`）排序；无需蓝图的条目回退到家具获取时间，卡片上会显示对应时间（本机时区，括号内标注 UTC 偏移）
- **对话脚本查看** — 展开对话组，加载并查看具体对话台本

## 快速开始

```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 运行测试
npm test

# 生产构建
npm run build

# 拉取最新数据（从 Haruki 仓库生成 catalog 文件）
npm run data:sync
```

## 使用方式

1. 打开页面，选择语言（默认简体中文）
2. 分别上传 My SEKAI 抓包和 Suite 响应 JSON，浏览器自动合并蓝图与对话进度
3. 页面自动计算蓝图持有状态和对话已读进度
4. 使用筛选器定位目标家具和对话

支持的输入格式：
- **My SEKAI 抓包** — 含 `updatedResources.userMysekaiBlueprints`（蓝图），`userMysekaiCharacterTalks`（对话）可能存在也可能不存在
- **Suite 响应** — 仅含 `userMysekaiCharacterTalks`（仅对话进度，无蓝图数据）

## 从 Haruki 获取数据

[Haruki 工具箱](https://haruki.seiunx.com/) 收集玩家上传的 Suite / My SEKAI 抓包，并在数据公开后提供只读接口。页面上的「用区服和游戏 ID 获取数据」面板会按区服和游戏 ID 生成两个链接：

| 数据源 | 接口 | 内容 |
| --- | --- | --- |
| My SEKAI | `/public/{server}/mysekai/{gameId}` | 蓝图 + 对话（完整响应） |
| Suite | `/public/{server}/suite/{gameId}?key=userMysekaiCharacterTalks,upload_time` | 仅对话进度（已裁剪成最小子集） |

两种用法：

1. **下载后上传（任何环境可用）** — 点「打开 JSON」，在浏览器里按 `Ctrl+S` / 右键另存为，再把保存的文件拖到上面的上传框。浏览器打开链接属于普通导航，不受跨域限制。
2. **一键导入（需要代理）** — 点「通过代理导入」由页面直接解析。Haruki 接口只为白名单来源返回 `Access-Control-Allow-Origin`，所以必须走同源代理：
   - 本地 `npm run dev` / `npm run preview` 已内置代理：`/api/haruki-public` → `https://suite-api.haruki.seiunx.com/public`。
   - 静态部署（GitHub Pages）没有服务端转发，可用「高级：接口地址」填入自建反代（需允许跨域），或用构建期环境变量 `VITE_HARUKI_API_BASE` 指定。

区服可选 `cn`（简中）/ `jp`（日服）/ `tw`（繁中）/ `kr`（韩服）/ `en`（国际服）。接口按数据类型分别授权，某个账号可能只公开了 Suite 而 My SEKAI 返回 404。

## 项目结构

```
├── .github/workflows/     # CI/CD
│   ├── deploy-pages.yml   # 页面部署（push 触发或手动）
│   └── update-data.yml    # 每日定时拉取最新数据并提交到 main，间接触发部署
├── public/data/           # 编译时 COPY 到 dist，运行时 fetch 加载
├── scripts/
│   └── generate-catalog.mjs  # 从 Haruki master 生成多语言 catalog JSON
├── src/
│   ├── components/        # React UI 组件
│   │   ├── BlueprintCard.tsx   # 蓝图卡片（含对话组展开）
│   │   ├── FilterBar.tsx       # 筛选栏
│   │   ├── HarukiImportPanel.tsx # Haruki 数据源面板（区服 + 游戏 ID）
│   │   ├── NoticeBanner.tsx    # 提示横幅
│   │   ├── ProgressSummary.tsx # 统计概览
│   │   ├── TalkViewer.tsx      # 对话脚本查看器
│   │   └── UploadPanel.tsx     # 数据上传面板
│   ├── domain/            # 纯逻辑（无 React 依赖）
│   │   ├── assets.ts      # 资源 URL 构建
│   │   ├── cache.ts       # localStorage 缓存
│   │   ├── catalog.ts     # 蓝图条目构建与统计
│   │   ├── filters.ts     # 筛选与排序
│   │   ├── format.ts      # 格式化工具
│   │   ├── haruki.ts      # Haruki 公开接口链接构建与抓取
│   │   ├── userData.ts    # 用户 JSON 解析（双格式自动识别）
│   │   ├── domain.test.ts # 单元测试
│   │   └── haruki.test.ts # Haruki 链接与错误映射测试
│   ├── types.ts           # 类型定义
│   ├── styles.css         # 全局样式
│   ├── App.tsx            # 根组件
│   └── main.tsx           # 入口
├── vite.config.ts        # 含 /api/haruki-public 开发代理
└── tsconfig.json
```

## 数据生成

`scripts/generate-catalog.mjs` 从 Team Haruki 的 GitHub 仓库拉取 master 数据，生成本地 catalog JSON。

```bash
# 生成全部五种语言
node scripts/generate-catalog.mjs

# 仅生成简体中文
node scripts/generate-catalog.mjs --lang=cn

# 从本地目录读取
node scripts/generate-catalog.mjs --lang=cn --source=../local-data/master

# 支持的语言: cn jp tw en kr
```

输出到 `public/data/catalog-{lang}.json` 和 `.min.json`。

## 部署

项目通过 GitHub Actions 部署到 GitHub Pages：

- **`deploy-pages.yml`** — 代码 push 到 main 时自动构建并部署完整网站，也可手动触发
- **`update-data.yml`** — 每日 UTC 00:00 自动从 Haruki 仓库拉取最新 master 数据，提交到 main 分支；该提交会间接触发 `deploy-pages.yml` 完成重新部署

需要在仓库 Settings → Pages 中设置 Source 为 **GitHub Actions**。

## 技术栈

- React 18 + TypeScript
- Vite 5
- Vitest（单元测试）
- 纯 CSS（无 UI 框架）

## 致谢

- 家具缩略图等静态资源由 [Moesekai (pjsk.moe)](https://pjsk.moe) 的公益 CDN 提供（`storage.pjsk.moe`，备用 `storage.exmeaning.com`）。
- 游戏 master 数据来自 [Team Haruki](https://github.com/Team-Haruki) 的公开仓库。
