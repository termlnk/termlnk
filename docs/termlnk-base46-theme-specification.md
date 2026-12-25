# 主题系统规范

> 终端配色基于 [NvChad/base46](https://github.com/NvChad/base46) v3.0 分支；应用界面使用独立的外壳配色。

## 概述

Base46 是 NvChad 项目创建的主题系统，将颜色分为两个主表：

| 系统 | 颜色数量 | 用途 |
|-----|---------|------|
| **base_30** | 30 种 | UI 元素（背景、边框、按钮、卡片等） |
| **base_16** | 16 种 | 语法高亮（代码编辑器、终端颜色） |

Termlnk 内置 71 款主题（56 暗色 + 15 亮色），定义在 `packages/themes/src/themes/{dark,light}/`，数据与上游 base46 一致。

base46 是编辑器配色，它的背景梯度和灰阶不适合做桌面应用的界面。所以主题数据只完整用于终端，应用界面由「外壳配色」提供：

```
主题数据（base_30 + base_16）
        │
        ├──► 终端：base46ToXterm()                完整使用，71 款各不相同
        ├──► 状态色：red / green / yellow …       直接使用，只表达状态
        └──► 外壳：deriveShellColors()            借用终端背景的色相；暗色终端偏亮时随之提亮
```

---

## Base_30 颜色规范

### 梯度算法

Base46 使用**精确的百分比关系**来确保颜色和谐。所有颜色都以 `black`（主背景色）为基准计算。

```
┌─────────────────────────────────────────────────────────────────┐
│                     背景色梯度 (从深到浅)                         │
├─────────────────────────────────────────────────────────────────┤
│  darker_black  ←─── -6%  ───┐                                   │
│                             │                                   │
│  black (基准)  ←────────────┼─── 0% (主背景)                    │
│                             │                                   │
│  black2       ←─── +6%  ───┘                                   │
│                                                                 │
│  one_bg       ←─── +10% ─── 卡片/面板背景                       │
│                                                                 │
│  one_bg2      ←─── +16% ─── hover 状态 (one_bg + 6%)           │
│                                                                 │
│  one_bg3      ←─── +22% ─── active/focus 状态 (one_bg2 + 6%)   │
└─────────────────────────────────────────────────────────────────┘
```

### 完整颜色定义

#### 中性色梯度（Neutral Gradient）

| 颜色名 | 梯度算法 | base46 / NvChad 中的用途 | 说明 |
|-------|---------|--------|---------|
| `white` | 纯白或接近白 | 主题的正文前景色 | 终端前景色 |
| `black` | **基准色 (0%)** | 主背景 | 页面/窗口的默认背景色，所有其他颜色的计算基准 |
| `darker_black` | black - 6% | 深色强调 | 用于禁用状态背景、更深层次的嵌套背景 |
| `black2` | black + 6% | 次级背景 | 用于区分层级，如侧边栏与主内容区的微妙区分 |
| `one_bg` | black + 10% | 卡片/面板背景 | **最常用**：卡片、模态框、下拉菜单的背景 |
| `one_bg2` | one_bg + 6% (总 +16%) | hover 状态 | 鼠标悬停时的背景色变化 |
| `one_bg3` | one_bg2 + 6% (总 +22%) | active/focus 状态 | 点击/聚焦时的背景色，最浅的中性背景 |

#### 前景色梯度（Foreground Gradient）

| 颜色名 | 梯度算法 | 在 base46 / NvChad 中的用途 |
|-------|---------|---------------------------|
| `grey` | black + 40% | 行号、缩进线、未激活元素 |
| `grey_fg` | grey + 10% | 注释、弱化图标 |
| `grey_fg2` | grey + 20% | 非活动标签文字 |
| `light_grey` | grey + 28% | 状态栏次要信息 |

> **背景梯度和前景灰阶都不会输出成 CSS 变量，界面代码里没有对应的类名。** 它们只供终端适配器和主题编辑器使用。灰阶在 71 款主题里对 `black` 的对比度全部低于 4.5:1，不能当文字色。

#### UI 专用色

| 颜色名 | 梯度算法 | UI 用途 | 最佳实践 |
|-------|---------|--------|---------|
| `line` | black + 15% | 编辑器分隔线 | 界面分隔线用外壳的 `border` / `divider` |
| `statusline_bg` | black + 4% | 状态栏背景 | 底部状态栏、工具栏背景 |
| `lightbg` | statusline_bg + 13% | 浅背景强调 | 悬停状态、选中状态的背景 |
| `pmenu_bg` | 通常为主题强调色 | 弹出菜单高亮 | 下拉菜单选中项、自动补全高亮 |
| `folder_bg` | 通常为 blue | 文件夹图标 | 文件树中文件夹的颜色 |

#### 语义色（Semantic Colors）

| 颜色名 | 变体关系 | UI 用途 | 最佳实践 |
|-------|---------|--------|---------|
| `red` | 基础红色 | 错误、删除、危险 | Error 状态、Delete 按钮、警告提示 |
| `baby_pink` | red + 15% (变浅) | 柔和错误 | 错误背景色、次要警告 |
| `pink` | 独立粉色 | 装饰、标记 | 标签、装饰性元素 |
| `green` | 基础绿色 | 成功、新增、确认 | Success 状态、新增标记、确认按钮 |
| `vibrant_green` | green 的鲜艳版 | 强调成功 | 高亮成功状态、活跃指示器 |
| `blue` | 基础蓝色 | 主操作、信息、链接 | Primary 按钮、链接、信息提示 |
| `nord_blue` | blue - 13% (变深) | 次要蓝色 | 次要操作、深色蓝色装饰 |
| `yellow` | 基础黄色 | 警告、修改 | Warning 状态、修改标记 |
| `sun` | yellow + 8% (变亮) | 高亮黄色 | 搜索高亮、重要提示 |
| `purple` | 基础紫色 | 特殊、高级 | 特殊功能标记、高级功能 |
| `dark_purple` | purple 的深色版 | 次要紫色 | 次要特殊标记 |
| `teal` | 青绿色 | 信息、次要 | Info 状态、次要信息 |
| `orange` | 橙色 | 警告、待处理 | 待处理状态、中等优先级 |
| `cyan` | 青色 | 装饰、特殊 | 装饰性元素、特殊高亮 |

---

## Base_16 颜色规范

Base_16 遵循 [Base16 标准](https://github.com/chriskempson/base16/blob/master/styling.md)，主要用于代码语法高亮。Termlnk 的 `base_16` 类型为 `Partial<IBase16Colors>`，部分主题不提供全部 16 个值。

### 背景/前景渐变 (base00-base07)

这 8 种颜色形成从暗到亮的灰度梯度：

| 颜色 | 语义 | 代码用途 | 终端映射 |
|-----|------|--------|---------|
| `base00` | 默认背景 | 编辑器主背景 | 背景色 |
| `base01` | 浅背景 | 状态栏、行号背景 | - |
| `base02` | 选择背景 | 文本选区背景 | - |
| `base03` | 注释色 | 注释、不可见字符 | ANSI bright black |
| `base04` | 深前景 | 状态栏文本 | - |
| `base05` | 默认前景 | **正常文本颜色** | 前景色 |
| `base06` | 浅前景 | 强调前景 | - |
| `base07` | 最浅前景 | 最亮文本 | ANSI white |

### 语法高亮色 (base08-base0F)

| 颜色 | 语义 | 代码元素 | 示例 |
|-----|------|--------|------|
| `base08` | 红色 - 变量 | 变量名、HTML 标签 | `let x`, `<div>` |
| `base09` | 橙色 - 常量 | 整数、布尔值、常量 | `42`, `true`, `NULL` |
| `base0A` | 黄色 - 类 | 类名、搜索高亮 | `class Foo`, 搜索结果 |
| `base0B` | 绿色 - 字符串 | 字符串字面量 | `"hello"`, `'world'` |
| `base0C` | 青色 - 转义 | 正则表达式、转义字符 | `/regex/`, `\n` |
| `base0D` | 蓝色 - 函数 | 函数名、方法名 | `function()`, `.map()` |
| `base0E` | 紫色 - 关键字 | 语言关键字 | `if`, `for`, `return` |
| `base0F` | 棕色 - 废弃 | 废弃代码标记 | deprecated API |

---

## 外壳配色

> 实现在 `packages/themes/src/utils/shell-colors.ts`；71 款主题的对比度和层级顺序由同目录的 `shell-colors.test.ts` 断言。

### 1. 为什么不直接用 base46

- **背景梯度是为编辑器设计的。** `one_bg` 在亮色主题里比主背景深，卡片、菜单都成了灰块；弹出层比页面还暗，层级是反的。
- **71 款主题的明度差异太大。** 同一个 token 在不同主题里的对比度相差数倍，界面没法调到统一的观感。
- **场景不同。** 终端配色是用户的个人偏好，界面需要的是稳定、克制、可读。

### 2. 算法

1. 亮色、暗色各有一套中性色板（`PALETTES`），所有主题共用。
2. 暗色主题的终端背景比色板亮时，外壳随之提亮：`chrome` 的 OKLab 明度保持在终端以下 `TERMINAL_GAP = 0.035`。其余 token 按 `LIFT_SHARE` 跟随，`segment`、`track` 只取一半，`fg-muted`、`fg-subtle` 取 1.15 倍，以满足对比度要求。终端本来就暗的主题和亮色主题不变。
3. 取终端背景 `base_30.black` 在 OKLab 中的色相，按 `BASE_TINT`（强度 0.4，彩度上限 0.012）混入背景类 token；提亮后逐渐过渡到 `LIFTED_TINT`（0.8，0.026），避免外壳比终端灰。蓝灰主题的界面略偏蓝，暖色主题略偏暖，中性主题保持中性；纯白不着色。
4. `terminal` 直接等于 `base_30.black`。
5. 每个强调色配一个 `on-<accent>` 前景：默认白字；白字对比度低于 2 时（浅色强调色，如 aquarium 的 `blue`）改用主题 `black` / `white` 中对比更强的一个。

派生发生在注入阶段（`generateCSSVariables()`），扩展提供的主题自动适用。背景色不是 hex 时外壳保持中性。

### 3. Token

表中是提亮和着色前的基准值。

| Token | 亮色 | 暗色 | 用途 |
|-------|------|------|------|
| `terminal` | 主题 `black` | 主题 `black` | 终端、聚焦分屏的标题栏、与终端相接的区域 |
| `chrome` | `#fafafa` | `#1a1a1c` | 标题栏、活动栏、侧栏、AI 面板、工具栏、状态条、设置导航 |
| `surface` | `#ffffff` | `#141416` | 页面、对话框、输入框 |
| `popover` | `#ffffff` | `#242427` | 菜单、下拉层、Popover、Tooltip |
| `fill` | `#f1f1f2` | `#28282c` | 分段控件轨道、标签、代码块标题、用户消息 |
| `hover` | `#f1f1f2` | `#27272b` | 悬停、菜单高亮 |
| `selected` | `#e9e9eb` | `#323237` | 持久选中 |
| `segment` | `#ffffff` | `#414148` | 分段控件的选中段 |
| `track` | `#d6d6db` | `#414148` | 关闭状态的开关、滚动条 |
| `fg` | `#18181b` | `#ededf0` | 正文、标题、选中项 |
| `fg-muted` | `#5b5b63` | `#acacb5` | 描述、表单标签、未选中的图标 |
| `fg-subtle` | `#6a6a73` | `#94949e` | 时间、计数、placeholder、分组标题；复选框和单选框的描边 |
| `border` | 15% 黑 | 15% 白 | 控件和卡片的轮廓 |
| `divider` | 12% 黑 | 11.5% 白 | 区域之间、行之间的线 |
| `primary` / `on-primary` | `#18181b` / `#ffffff` | `#f1f1f3` / `#111113` | 主按钮、选中的复选框和开关 |
| `accent` | `#0b69c7` | `#7dbbfa` | 焦点、链接、进度 |

阴影 `shadow-popover`、`shadow-dialog` 自带 1px 描边，浮起面不再另加边框。`scrim` 固定为 45% 黑，明暗主题相同。

### 4. 对比度要求

| Token | 最低对比度 | 对哪些背景 |
|-------|-----------|-----------|
| `fg` | 7 | 全部外壳背景，包括 `hover`、`selected` |
| `fg-muted` | 5.5 | `chrome`、`surface`、`popover`、`fill`、`hover`、`selected` |
| `fg-subtle` | 4.5 | `chrome`、`surface`、`popover`、`fill` |
| `accent` | 4.5 | `chrome`、`surface`、`popover` |
| `on-primary` | 7 | `primary` |

- 弹出层在任何主题下都不比页面暗，由单测保证。
- 禁用态统一用 `opacity-50`，不设单独的灰色。
- 状态色作文字时（`text-red` 等）没有统一校验，新增用法需要人工确认。

### 5. 透明模式

`injectTransparencyToDOM()` 只给 `terminal`、`chrome`、`surface` 加 alpha；菜单、文字、线条保持不透明。

**每个区域只画一层背景。** 半透明背景叠加后接近不透明，透明效果会消失。根布局没有底色，1px 的分隔条自己带 `chrome` 或 `terminal` 底色；不透明时由 `html` 的 `surface` 垫底，透明模式会清掉它。

---

## UI 字号层级

> **状态：已实施（2026-12-07）。** 字号 token 定义在 `internal/shared/tailwind/theme.css`，`cn()` 的 tailwind-merge 配置在 `packages/design/src/common/cn.ts`。

### 1. 问题

- **根字号就是「界面字号」设置。** `injectUIFontToDOM()` 写入 `html { font-size: <设置值>px }`，默认 14px。Tailwind 默认的 `text-xs`（0.75rem）因此只有 10.5px，`text-sm` 只有 12.25px。
- **整体偏小。** 迁移前 798 处字号声明里，用得最多的是 `text-xs`（288 处，10.5px），加上 `text-[10px]`、`text-[9px]`、`text-[6px]` 和 0.6–0.8rem 的小数，约 58% 的文字渲染在 11px 以下。macOS 与 VS Code 的正文都是 13px。
- **px 与 rem 混用。** 约 250 处写死的 `text-[10px]`、`text-[13px]` 不随界面字号设置缩放，于是出现面板标题（`text-xs`，10.5px）比树节点（`text-[13px]`）还小的倒挂。
- **没有档位。** 共 24 种字号，相邻的 10、10.5、11、12、12.25px 肉眼分不出层级，只能靠加粗（`font-medium` 136 处、`font-semibold` 86 处）。

### 2. 字号档位

五档正文字号加一档图标角标，全部用 rem，随「界面字号」设置一起缩放。下表以默认 14px 为准：

| Token | Tailwind 类名 | 默认 px | rem | 行高 | 字重 | 用途 |
|-------|--------------|--------|-----|-----|-----|------|
| `heading` | `tm:text-heading` | 17 | 1.2143 | 24px | 600 | 空状态标题、关于页、引导页 |
| `title` | `tm:text-title` | 15 | 1.0714 | 22px | 600 | 页面标题 |
| `body` | `tm:text-body` | 13 | 0.9286 | 20px | 400；面板标题、卡片标题 600 | 列表项、树节点、设置项、菜单项、输入框、按钮、聊天正文；对话框标题 600 |
| `small` | `tm:text-small` | 12 | 0.8571 | 18px | 400 | 设置项描述、分组标题、侧栏标题、tooltip、表单说明 |
| `caption` | `tm:text-caption` | 11 | 0.7857 | 16px | 400 | 时间戳、快捷键、计数、行内徽标、IP 等元信息 |
| `badge` | `tm:text-badge` | 8 | 0.5714 | 1 | 400 | **只用于**叠在图标右上角的计数圆点（`h-3` 圆，配 `text-on-<accent>`），不加粗 |

- **11px 是正文下限**。唯一例外是 `badge`：图标角标的圆只有 `h-3`（10.5px），11px 放不下；它不承载需要阅读的正文，只是计数。
- **Tailwind 默认字号已重置**（`--text-*: initial`），`text-xs`、`text-sm`、`text-base`、`text-[13px]` 这类写法不再生成样式。唯一例外是用 `em` 表达的相对字号（如行内代码的 `text-[0.85em]`）和图标、emoji 的尺寸。
- **层级先靠字号和颜色，再靠字重。** 加粗只给标题类（面板标题、卡片标题、页面标题、对话框标题）。导航、列表、菜单的普通项一律 400，选中项最多 500。
- 颜色与字号的常见搭配：`body` + `fg`；`small` + `fg-muted`（描述）；`caption` + `fg-subtle`（元信息）。
- CSS 里用 `var(--text-body)` 等变量（`@theme static` 保证始终输出）。

---

## UI 组件应用指南

### 1. 布局

- **不用灰底卡片分组。** 设置是用 `divider` 隔开的平铺行，列表是通栏行，卡片只有轮廓没有填充。
- **区域边界都有 1px `divider`**，相邻区域的线要接上：标题栏与侧栏的竖线、侧栏标题与分屏标题的下沿。
- **固定高度用命名 token。** 根字号默认 14px，Tailwind 的 0.25rem 步长是 3.5px，会产生半像素；下面这些在默认字号下都是整像素：

| Token | px | 用途 |
|-------|----|------|
| `control` | 24 | 小按钮、图标按钮 |
| `segment` | 26 | 分段控件、标签页、对话框底部按钮 |
| `row` | 28 | 树节点、默认按钮 |
| `field` | 30 | 输入框、下拉框、导航项、活动栏按钮 |
| `subbar` | 32 | 侧栏、分屏、AI 面板、SFTP 的标题栏 |
| `bar` | 36 | 窗口标题栏、对话框标题、连接状态条 |
| `footer` | 40 | 对话框底部 |
| `item` | 48 | 两行列表项 |
| `gutter` | 12 | 标题栏、列表、对话框的左右内边距 |

- **圆角**：控件 `md`（4px），卡片、菜单、对话框 `lg`（6px）。终端标签页是胶囊形。

### 2. 组件对照

| 组件 | 背景 | 文字 | 轮廓 | hover | 选中 / 焦点 |
|------|------|------|------|-------|------------|
| 对话框 | `surface` | 标题 `body` 600 | `shadow-dialog`；标题、底部用 `divider` 隔开 | - | - |
| 侧栏 | `chrome` | 标题 `small` 500 `fg-muted` | `divider` | `hover` | `selected` |
| 活动栏 | `chrome` | 图标 `fg-muted` | `divider` | 图标 `fg` | `selected`，左侧 2px `accent` 竖条 |
| 菜单、下拉层、Tooltip | `popover` | `body` `fg` | `shadow-popover` | `hover` | - |
| 按钮 primary | `primary` | `on-primary` | - | 90% | - |
| 按钮 outline | 透明 | `fg` | `border` | `hover` | - |
| 按钮 ghost | 透明 | `fg-muted` | - | `hover` + `fg` | `selected` + `fg` |
| 按钮 destructive | `red` | `on-red` | - | 90% | - |
| 输入框、下拉框 | `surface` | `fg`，placeholder `fg-subtle` | `border` | - | 边框变 `accent` |
| 复选框、单选框 | `surface`；选中 `primary` | 勾 `on-primary` | `fg-subtle` | - | - |
| 开关 | `track`；打开 `primary` | - | - | - | - |
| 分段控件 | `fill` | `fg-muted` | - | `fg` | `segment` + `fg` |
| 卡片 | 无 | `fg` | `border` | - | - |

焦点只用一条 1px 的线，不加光晕。输入框改自身边框颜色，其他控件用 `theme.css` 里全局的 `:focus-visible` 轮廓。

### 3. 语义状态颜色

状态色来自当前主题，只表达状态，不用于装饰和主按钮：

| 状态 | 背景 | 文字 | 边框 |
|------|------|------|------|
| 成功 | `green/10` | `green` | `green/30` |
| 错误 | `red/10` | `red` | `red/30` |
| 警告 | `yellow/10` | `yellow` | `yellow/30` |

---

## 主题定义示例

主题接口定义见 `packages/themes/src/types/theme.ts`（`ITheme`、`IBase30Colors`、`IBase16Colors`）。

### 主题示例 (OneDark)

```typescript
const oneDarkTheme: ITheme = {
  name: 'OneDark',
  displayName: 'theme.one-dark',
  type: 'dark',

  base_30: {
    // 中性色梯度 (以 #1e222a 为基准)
    white: '#abb2bf',
    black: '#1e222a',           // 基准
    darker_black: '#1b1f27',    // -6%
    black2: '#252931',          // +6%
    one_bg: '#282c34',          // +10%
    one_bg2: '#353b45',         // +16%
    one_bg3: '#3e4451',         // +22%

    // 前景色梯度（编辑器装饰色，UI 文字不直接使用）
    grey: '#42464e',            // +40%
    grey_fg: '#565c64',         // grey +10%
    grey_fg2: '#6f737b',        // grey +20%
    light_grey: '#6f737b',

    // 语义色
    red: '#e06c75',
    baby_pink: '#de8c92',       // red +15%
    pink: '#ff75a0',
    green: '#98c379',
    vibrant_green: '#7eca9c',
    blue: '#61afef',
    nord_blue: '#519fdf',       // blue -13%
    yellow: '#e7c787',
    sun: '#f1cf8a',             // yellow +8%
    purple: '#c882e7',
    dark_purple: '#b77bdf',
    teal: '#4db5bd',
    orange: '#d19a66',
    cyan: '#56b6c2',

    // UI 专用
    line: '#31353d',            // black +15%
    statusline_bg: '#22262e',   // black +4%
    lightbg: '#2d3139',         // statusline_bg +13%
    pmenu_bg: '#61afef',        // blue (强调色)
    folder_bg: '#61afef',       // blue
  },

  base_16: {
    base00: '#1e222a',  // 与 black 相同
    base01: '#353b45',
    base02: '#3e4451',
    base03: '#545862',
    base04: '#565c64',
    base05: '#abb2bf',  // 主文本色
    base06: '#b6bdca',
    base07: '#c8ccd4',
    base08: '#e06c75',  // red
    base09: '#d19a66',  // orange
    base0A: '#e5c07b',  // yellow
    base0B: '#98c379',  // green
    base0C: '#56b6c2',  // cyan
    base0D: '#61afef',  // blue
    base0E: '#c678dd',  // purple
    base0F: '#be5046',  // brown
  },
};
```

---

## 梯度计算工具

### 亮度调整函数

```typescript
/**
 * 调整颜色亮度
 * @param hex - 十六进制颜色值
 * @param percent - 百分比 (正数变亮，负数变暗)
 */
function adjustBrightness(hex: string, percent: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const amt = Math.round(2.55 * percent);

  const R = Math.min(255, Math.max(0, (num >> 16) + amt));
  const G = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amt));
  const B = Math.min(255, Math.max(0, (num & 0x0000FF) + amt));

  return '#' + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}

// 使用示例
const black = '#1e222a';
const darker_black = adjustBrightness(black, -6);  // #1b1f27
const one_bg = adjustBrightness(black, 10);        // #282c34
const one_bg2 = adjustBrightness(black, 16);       // #353b45
const grey = adjustBrightness(black, 40);          // #42464e
const line = adjustBrightness(black, 15);          // #31353d
```

### 在线工具

- [NvChad Hex Tools](https://siduck.github.io/hex-tools/) - 官方梯度计算器
- [Coolors](https://coolors.co/) - 调色板生成
- [Color Review](https://color.review/) - 对比度检查

---

## Termlnk 项目集成指南

### Tailwind CSS 类名映射

Tailwind v4 使用 `tm:` 前缀（冒号语法），颜色名中的下划线转为连字符。Token 在 `internal/shared/tailwind/theme.css` 的 `@theme inline` 中注册，各 UI 包的 `global.css` 通过 `@import '@termlnk/shared/tailwind/theme.css'` 引入。默认 Tailwind 调色板已被重置（`--color-*: initial`），只能使用主题 token。

```tsx
<header className="tm:flex tm:h-subbar tm:items-center tm:border-b tm:border-divider tm:bg-chrome tm:px-gutter">
<div className="tm:rounded-lg tm:border tm:border-border tm:p-3">    {/* 卡片 */}
<button className="tm:bg-primary tm:text-on-primary">                {/* 主按钮 */}
<span className="tm:text-small tm:text-fg-muted">                    {/* 描述 */}
<span className="tm:text-red">                                       {/* 错误 */}
<span className="tm:bg-red tm:text-on-red">                          {/* 纯色强调背景配对前景 */}
```

### CSS 变量命名

`ThemeSwitcherService` 调用 `injectThemeToDOM()`，把主题以 `--tm-*` CSS 变量注入 `:root`（`<style id="tm-theme-variables">`）；开启终端透明度时，`injectTransparencyToDOM()` 会额外注入 `<style id="tm-transparency-override">`，只给 `terminal`、`chrome`、`surface` 加 alpha。

输出的变量有三组：外壳 token（`--tm-chrome`、`--tm-fg-muted`、`--tm-accent` …）、14 个强调色及其 `--tm-on-<accent>`、`base_16`。AI 生成的组件（`agent-ui` 的 iframe 外壳）使用同一组变量，模型须遵守 `packages/agent-core/src/tools/widget-guidelines.ts`。

### 主题切换

用户可见的主题选择由 `IThemeModeService`（`@termlnk/ui`）管理：模式为 `auto | dark | light`，暗色和亮色各保存一个主题名，持久化在 `ui.config` 的 `themeMode`、`darkThemeName`、`lightThemeName` 字段。`IThemeService`（`@termlnk/core`）只持有当前生效的 `ITheme`。

```typescript
import { IThemeModeService } from '@termlnk/ui';

const themeMode = injector.get(IThemeModeService);

await themeMode.setMode('dark');
await themeMode.setDarkTheme('Aquarium'); // ITheme.name
themeMode.effectiveTheme$.subscribe((theme) => { /* ... */ });
```

### 可用主题

- 暗色 56 款：`packages/themes/src/themes/dark/`，默认 `termlnk-dark`
- 亮色 15 款：`packages/themes/src/themes/light/`，默认 `termlnk-light`
- 汇总导出：`ALL_THEMES`（`@termlnk/themes`）

---

## 参考资源

- [NvChad/base46](https://github.com/NvChad/base46) - 官方仓库
- [Base16 Styling Guide](https://github.com/chriskempson/base16/blob/master/styling.md) - Base16 标准
- [NvChad Theming Docs](https://nvchad.com/docs/config/theming/) - 官方文档
- [Tinted Theming](https://github.com/tinted-theming/home) - Base16 主题集合
- [WCAG Contrast Guidelines](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html) - 对比度标准
