# Mynovel Station

一个面向长篇小说持续创作的本地 AI 写作工作站。

## 功能概览

- 书籍管理
- 章节生成、重写、润色
- 章节目标卡、角色卡、伏笔池、状态卡管理
- 审计、连续性检查、爽点检测
- 写后资料自动更新
- 本地持久化保存
- OpenAI-compatible 模型接口接入

## 技术栈

- Frontend: React + TypeScript + Vite + Ant Design
- Backend: Fastify + TypeScript
- Storage: 本地 JSON / Markdown 文件

## 本地启动

先安装依赖：

```bash
npm install
```

启动开发环境：

```bash
npm run dev
```

也可以直接双击项目根目录下的 `启动网站.bat`。

## 构建

```bash
npm run build
```

## 数据与配置说明

这个仓库**不会提交**你的本地运行数据和模型密钥。

以下内容已被 `.gitignore` 排除：

- `apps/api/data/`
- `data/`
- `.env*`
- `node_modules/`
- `dist/`
- `.claude/`

应用启动时会自动创建所需的本地数据目录与空白配置文件。

## 模型配置

请在应用界面中自行填写你的模型供应商地址与 API Key。不要把真实密钥提交到仓库。

## 公开上传前已做的清理

- 删除了本地小说正文、角色卡、伏笔池、工作流记录等运行数据
- 删除了本地模型供应商配置与默认模型选择
- 增加了更完整的公开仓库忽略规则，避免再次提交私密内容
