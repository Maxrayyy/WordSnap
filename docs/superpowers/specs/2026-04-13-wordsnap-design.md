# WordSnap - AI 驱动的浏览器划词翻译插件设计文档

## 概述

WordSnap 是一个 Chrome 浏览器划词翻译扩展，核心定位为**英语学习工具**（英→中）。通过 AI API 提供高质量翻译，支持划词/划句翻译、单词本管理和闪卡复习。

### 核心功能

- 划词/划句翻译（AI 驱动）
- 多触发方式：划词图标、快捷键、右键菜单
- 单词本：添加、管理、导入/导出
- 闪卡复习：基础翻转卡片模式
- 统一 AI API 适配层，支持多厂商

### 技术选型

- **语言**：TypeScript，原生开发无框架
- **平台**：Chrome，Manifest V3
- **构建**：esbuild
- **存储**：IndexedDB
- **架构**：模块化消息总线

---

## 项目结构

```
WordSnap/
├── src/
│   ├── manifest.json              # Chrome MV3 manifest
│   ├── background/
│   │   ├── index.ts               # Service Worker 入口，消息路由
│   │   ├── api-adapter/           # AI API 统一适配层
│   │   │   ├── types.ts           # 统一接口定义
│   │   │   ├── openai-adapter.ts  # OpenAI 兼容协议
│   │   │   └── registry.ts        # adapter 注册/获取
│   │   ├── storage/               # 数据存储模块
│   │   │   ├── db.ts              # IndexedDB 封装
│   │   │   └── word-store.ts      # 单词本 CRUD
│   │   └── translator/            # 翻译业务逻辑
│   │       └── index.ts           # 组装 adapter + prompt
│   ├── content/
│   │   ├── index.ts               # Content Script 入口
│   │   ├── selection.ts           # 文本选取检测
│   │   ├── trigger.ts             # 触发图标/快捷键/右键
│   │   ├── popup.ts               # 翻译弹窗 UI
│   │   └── styles.css             # 弹窗样式（Shadow DOM 内）
│   ├── popup/                     # 扩展图标点击弹出面板
│   │   ├── index.html
│   │   ├── index.ts
│   │   └── styles.css
│   ├── options/                   # 设置页面
│   │   ├── index.html
│   │   ├── index.ts
│   │   └── styles.css
│   └── shared/
│       ├── messages.ts            # 消息类型定义（核心）
│       ├── types.ts               # 共享类型
│       └── constants.ts           # 常量
├── tsconfig.json
├── esbuild.config.ts              # 构建脚本
└── package.json
```

- 构建用 esbuild，分别打包 background、content、popup、options 四个入口，输出到 `dist/`
- Content Script 的弹窗 UI 用 Shadow DOM 隔离样式，避免和宿主页面 CSS 冲突

---

## 消息总线

Content Script 和 Service Worker 通过类型安全的消息协议通信。

### 消息类型

```typescript
enum MessageType {
  // 翻译
  TRANSLATE = 'TRANSLATE',
  TRANSLATE_RESULT = 'TRANSLATE_RESULT',

  // 单词本
  ADD_WORD = 'ADD_WORD',
  REMOVE_WORD = 'REMOVE_WORD',
  UPDATE_WORD = 'UPDATE_WORD',
  GET_WORDS = 'GET_WORDS',
  EXPORT_WORDS = 'EXPORT_WORDS',
  IMPORT_WORDS = 'IMPORT_WORDS',

  // 设置
  GET_SETTINGS = 'GET_SETTINGS',
  UPDATE_SETTINGS = 'UPDATE_SETTINGS',
}
```

### 类型映射

```typescript
interface MessageMap {
  [MessageType.TRANSLATE]: {
    request: { text: string; context?: string; detailed?: boolean };
    response: { translation: string; details?: TranslationDetails };
  };
  [MessageType.ADD_WORD]: {
    request: { word: string; translation: string; phonetic?: string; context?: string; sourceUrl?: string };
    response: { success: boolean; duplicate?: boolean };
  };
  [MessageType.REMOVE_WORD]: {
    request: { id: string };
    response: { success: boolean };
  };
  [MessageType.UPDATE_WORD]: {
    request: { id: string; updates: Partial<WordEntry> };
    response: { success: boolean };
  };
  [MessageType.GET_WORDS]: {
    request: { query?: string; offset?: number; limit?: number };
    response: { words: WordEntry[]; total: number };
  };
  [MessageType.EXPORT_WORDS]: {
    request: {};
    response: { data: WordEntry[] };
  };
  [MessageType.IMPORT_WORDS]: {
    request: { data: WordEntry[] };
    response: { imported: number; skipped: number };
  };
  [MessageType.GET_SETTINGS]: {
    request: {};
    response: { settings: Settings };
  };
  [MessageType.UPDATE_SETTINGS]: {
    request: { settings: Partial<Settings> };
    response: { success: boolean };
  };
}
```

### 工作流程

1. Content Script 调用 `sendMessage(MessageType.TRANSLATE, { text: "hello" })`
2. Service Worker 消息路由分发给对应模块处理
3. 模块调用 adapter/storage 完成业务，返回响应
4. Content Script 收到类型安全的响应，渲染 UI

TypeScript 的 `MessageMap` 类型映射确保发送/接收消息时编译期捕获类型错误。

---

## AI API 统一适配层

### 接口定义

```typescript
interface TranslateRequest {
  text: string;           // 要翻译的单词或句子
  context?: string;       // 原文上下文（帮助 AI 理解语境）
  detailed?: boolean;     // 是否需要详细信息（展开时用）
}

interface TranslateResponse {
  translation: string;    // 核心翻译
  details?: {
    phonetic?: string;    // 音标
    partOfSpeech?: string; // 词性
    definitions: string[];  // 释义列表
    examples?: string[];   // 例句
    synonyms?: string[];   // 近义词
  };
}

interface AIAdapter {
  name: string;
  translate(req: TranslateRequest): Promise<TranslateResponse>;
  testConnection(): Promise<boolean>;
}
```

### 实现策略

V1 只实现 `OpenAICompatibleAdapter`，通过配置 `baseUrl`、`apiKey`、`model` 兼容 OpenAI、DeepSeek、Moonshot、零一万物等厂商。

### Prompt 设计

在 `translator/index.ts` 中统一管理：

- **简洁模式**：要求 AI 只返回翻译结果。单词返回释义，句子返回自然中文翻译。
- **详细模式**（展开时）：要求 AI 返回 JSON 格式的结构化数据，包含音标、词性、例句等。

响应解析：AI 返回 JSON 字符串，adapter 负责 parse 并映射到 `TranslateResponse`。格式异常时 fallback 显示原始文本。

---

## Content Script UI 与交互

### 触发流程

```
用户选中文本
    ├─ 划词图标模式（默认）→ 文本旁出现小图标 → 点击 → 弹出翻译弹窗
    ├─ 快捷键模式 → 直接弹出翻译弹窗
    └─ 右键菜单模式 → 点击"WordSnap 翻译" → 弹出翻译弹窗
```

### 弹窗 UI

简洁模式（默认）：

```
┌──────────────────────────┐
│  hello  🔊               │  ← 原文 + 发音按钮
│  你好                     │  ← 简洁翻译
│                          │
│  [+ 单词本]  [▼ 详情]     │  ← 操作按钮
└──────────────────────────┘
```

展开详情后：

```
┌──────────────────────────┐
│  hello  🔊               │
│  /həˈloʊ/  interj.      │  ← 音标 + 词性
│──────────────────────────│
│  释义：                   │
│  1. 你好（打招呼用语）     │
│  2. 喂（电话用语）         │
│──────────────────────────│
│  例句：                   │
│  Hello, how are you?     │
│                          │
│  [+ 单词本]  [▲ 收起]     │
└──────────────────────────┘
```

### 交互细节

- **弹窗定位**：出现在选中文本附近，智能避免溢出视窗边界
- **关闭方式**：点击弹窗外部区域关闭，或按 Esc 关闭
- **添加单词本**：点击后按钮变为 "✓ 已添加"，自动保存原文上下文句子
- **发音**：使用浏览器内置 `SpeechSynthesis API`
- **样式隔离**：整个弹窗挂载在 Shadow DOM 内

---

## 单词本与复习

### 数据模型

```typescript
interface WordEntry {
  id: string;              // UUID
  word: string;            // 原文
  translation: string;     // 翻译
  phonetic?: string;       // 音标
  context?: string;        // 原文所在句子
  sourceUrl?: string;      // 来源网页 URL
  createdAt: number;       // 添加时间戳
  reviewCount: number;     // 复习次数
  lastReviewAt?: number;   // 上次复习时间
}
```

### IndexedDB 结构

- 数据库名：`wordsnap-db`
- Object Store：`words`，keyPath 为 `id`
- 索引：`word`（去重查找）、`createdAt`（排序）

### 单词本功能（Options 页面 Tab 2）

- 列表展示：按添加时间倒序，显示单词、翻译、来源 URL
- 搜索过滤：按单词或翻译内容搜索
- 删除：单个删除 + 批量删除
- 导出：导出为 JSON 文件，包含完整 WordEntry 数据
- 导入：导入 JSON 文件，按 `word` 字段去重（已存在的跳过）

### 闪卡复习（Options 页面 Tab 3）

```
正面：
┌─────────────────────────┐
│        hello            │
│       /həˈloʊ/          │
│     [ 翻转查看 ]         │
└─────────────────────────┘

背面：
┌─────────────────────────┐
│        hello            │
│       /həˈloʊ/          │
│ ─────────────────────── │
│   你好；喂               │
│   "Hello, how are you?" │
│   [ 下一个 ]  [ 认识了 ] │
└─────────────────────────┘
```

- 随机抽取单词展示，复习次数少的优先
- "认识了" 增加 `reviewCount`，更新 `lastReviewAt`

---

## 设置页面与 Popup 面板

### Options 设置页面（三个 Tab）

**Tab 1 — API 设置**：

- API Endpoint 输入框（预设常见厂商下拉快速选择：OpenAI、DeepSeek、Moonshot 等）
- API Key 输入框（密码模式，可切换显示）
- 模型名称输入框
- "测试连接" 按钮，调用 `testConnection()` 验证
- 选择预设厂商后自动填充 Endpoint 和推荐模型名，用户只需填 Key

**Tab 2 — 单词本**：单词列表管理

**Tab 3 — 闪卡复习**：闪卡复习界面

**通用设置**（API 设置 Tab 底部）：

- 触发方式切换：划词图标 / 快捷键 / 右键菜单（多选）
- 快捷键自定义（默认 `Alt+T`）

### Popup 面板

```
┌───────────────────────┐
│  WordSnap             │
│───────────────────────│
│  🔍 输入单词查询...    │  ← 手动输入查词
│───────────────────────│
│  最近添加：            │
│  · hello   你好       │  ← 最近 5 个单词快速预览
│  · world   世界       │
│  · apple   苹果       │
│───────────────────────│
│  📖 单词本 (42)       │  ← 跳转 Options 单词本 Tab
│  ⚙️ 设置              │  ← 跳转 Options 设置 Tab
└───────────────────────┘
```

Popup 保持轻量，复杂操作跳转 Options 页面。

---

## 错误处理

- **未配置 API Key**：首次划词时弹窗提示"请先配置 API"，附跳转链接
- **API 调用失败**：弹窗内显示简短错误信息（网络错误、Key 无效等）
- **响应格式异常**：fallback 显示原始文本内容
- **重复划词**：上一个弹窗自动关闭，只保留最新一个
- **长文本**：选中文本最大 500 字符，超出提示"文本过长"
- **页面跳转**：自动清理弹窗和触发图标
- **重复添加单词**：提示"已在单词本中"

不做过度防御，信任浏览器 API 和 Chrome 扩展框架本身的保障。

---

## 未来扩展方向（不在 V1 范围内）

- 多语言翻译支持
- 技术文档/论文专业术语翻译
- 更多 AI 厂商 adapter（Anthropic Claude、Google Gemini 等原生协议）
- 生词高亮：已添加单词在网页上自动高亮
- 上下文例句保存
- 间隔重复算法（FSRS）
- 云同步
