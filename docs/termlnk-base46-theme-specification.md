# Base46 主题系统规范

> 基于 [NvChad/base46](https://github.com/NvChad/base46) v3.0 分支的深度研究；UI 语义层的对比度基准参考 [tweakcn](https://tweakcn.com/) 内置预设的统计结果。

## 概述

Base46 是 NvChad 项目创建的主题系统，将颜色分为两个主表：

| 系统 | 颜色数量 | 用途 |
|-----|---------|------|
| **base_30** | 30 种 | UI 元素（背景、边框、按钮、卡片等） |
| **base_16** | 16 种 | 语法高亮（代码编辑器、终端颜色） |

Termlnk 内置 71 款主题（56 暗色 + 15 亮色），定义在 `packages/themes/src/themes/{dark,light}/`。主题数据保持与上游 base46 一致，**不为 UI 可读性改动原始色值**；UI 文字和边框的可读性由「UI 语义层」在运行时派生保证（见下文）。

```
主题数据（base_30 + base_16，来自 base46，不改）
        │
        ├──► 背景层级：black / one_bg / one_bg2 / one_bg3 …   直接使用
        ├──► 强调与状态色：blue / red / green / yellow …       直接使用
        ├──► 终端配色：base46ToXterm()                         直接使用
        └──► UI 语义层：fg / fg-muted / fg-subtle / border     按对比度派生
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

| 颜色名 | 梯度算法 | UI 用途 | 最佳实践 |
|-------|---------|--------|---------|
| `white` | 纯白或接近白 | 主题的正文前景色 | UI 中不直接用于文字，改用派生的 `fg` |
| `black` | **基准色 (0%)** | 主背景 | 页面/窗口的默认背景色，所有其他颜色的计算基准 |
| `darker_black` | black - 6% | 深色强调 | 用于禁用状态背景、更深层次的嵌套背景 |
| `black2` | black + 6% | 次级背景 | 用于区分层级，如侧边栏与主内容区的微妙区分 |
| `one_bg` | black + 10% | 卡片/面板背景 | **最常用**：卡片、模态框、下拉菜单的背景 |
| `one_bg2` | one_bg + 6% (总 +16%) | hover 状态 | 鼠标悬停时的背景色变化 |
| `one_bg3` | one_bg2 + 6% (总 +22%) | active/focus 状态 | 点击/聚焦时的背景色，最浅的中性背景 |

#### 前景色梯度（Foreground Gradient）

> **这一组颜色不能作为 UI 文字色使用。** 在 NvChad 中它们服务于编辑器里的行号、注释、非活动标签等「刻意弱化」的元素，正文用的是 `white`。实测 71 款主题中 `light_grey` 对 `black` 的对比度全部低于 4.5:1（中位数 2.68），`grey_fg` 全部低于 3:1。详见下文「UI 语义层」。

| 颜色名 | 梯度算法 | 在 base46 / NvChad 中的用途 | Termlnk 中允许的用途 |
|-------|---------|---------------------------|-------------------|
| `grey` | black + 40% | 行号、缩进线、未激活元素 | 滚动条滑块、xterm 注释色默认值 |
| `grey_fg` | grey + 10% | 注释、弱化图标 | 滚动条 hover、xterm 浅前景默认值 |
| `grey_fg2` | grey + 20% | 非活动标签文字 | 装饰性图形（非文字） |
| `light_grey` | grey + 28% | 状态栏次要信息 | 滚动条 active、装饰性图形（非文字） |

#### UI 专用色

| 颜色名 | 梯度算法 | UI 用途 | 最佳实践 |
|-------|---------|--------|---------|
| `line` | black + 15% | 编辑器分隔线 | UI 边框改用派生的 `border`（`line` 中位对比度仅 1.30，27 款主题低于 1.25） |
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

## UI 语义层（对比度派生）

> **状态：已实施（2026-12-07）。** 实现在 `packages/themes/src/utils/semantic-colors.ts`，71 款主题的达标情况由同目录的 `semantic-colors.test.ts` 断言；UI 层旧类名已全部迁移。

### 1. 问题

UI 层长期把 base46 的前景灰阶直接当作文字层级使用（`light_grey` = 主要文本、`grey_fg` = 次要文本、`grey` = 禁用文本），边框直接用 `line`。这些颜色在 base46 里本来就是「刻意弱化」的编辑器装饰色，导致所有主题下 UI 整体对比度偏低。

**全部 71 款内置主题的实测对比度**（WCAG 2.x 相对亮度公式，对 `black`）：

| 颜色 | 暗色 56 款：最小 / 中位 / 最大 | 亮色 15 款：最小 / 中位 / 最大 | 低于 4.5:1 的主题数 |
|-----|-----------------------------|-----------------------------|-----------------|
| `white` | 5.86 / 12.46 / 19.30 | 4.83 / 9.80 / 14.67 | 0 |
| `light_grey` | 2.25 / 2.68 / 4.06 | 2.01 / 2.39 / 3.80 | **71** |
| `grey_fg2` | 1.83 / 2.33 / 3.35 | 1.80 / 2.10 / 3.11 | **71** |
| `grey_fg` | 1.75 / 2.03 / 2.76 | 1.67 / 1.86 / 2.57 | **71** |
| `line` | 1.14 / 1.30 / 1.56 | 1.14 / 1.23 / 1.58 | — |
| `one_bg`（背景层级） | 1.09 / 1.17 / 1.28 | 1.13 / 1.18 / 1.34 | — |

**受影响的代码规模**（2026-12-07 统计，`packages/*` + `apps/desktop/renderer`，不含测试）：

| 类名 | 次数 | | 类名 | 次数 |
|-----|-----|---|-----|-----|
| `text-white` | 354 | | `text-grey` | 43 |
| `text-grey-fg` | 204 | | `text-grey-fg2` | 31 |
| `text-light-grey` | 185 | | `border-line`（含 `/xx` 透明度变体） | 约 165 |

### 2. 外部基准：tweakcn 预设统计

[tweakcn](https://tweakcn.com/) 是 shadcn/ui 的主题编辑器，内置 42 套预设，每套都有 light / dark 两组值（源码 `jnsahaj/tweakcn` 的 `utils/theme-presets.ts`）。它与 base46 的模型差异：

| 维度 | base46 | tweakcn（shadcn token） |
|-----|--------|------------------------|
| 组织方式 | 以 `black` 为基准的一条梯度 | **背景 / 前景成对**：`background`↔`foreground`、`card`↔`card-foreground`、`muted`↔`muted-foreground`、`accent`↔`accent-foreground`、`primary`↔`primary-foreground` …… |
| 文字层级 | 5 级（white + 4 级灰） | **2 级**：`foreground`、`muted-foreground` |
| 禁用态 | 用 `grey` 文字色 | 组件整体 `opacity-50`，不设独立颜色 |
| 对比度保证 | 无 | 编辑器内置对比度检查（`utils/contrast-checker.ts`），每一对前景/背景要求 ≥ 4.5:1 |
| 边框 | `line` | `border`、`input`（输入框）、`ring`（焦点环）三者分开 |

**42 套预设的统计结果**（最小 / 下四分位 / 中位 / 上四分位 / 最大）：

| 指标 | 暗色 | 亮色 |
|-----|------|------|
| `foreground` / `background` | 5.61 / 12.14 / **13.40** / 15.20 / 21.00 | 5.65 / 10.26 / **12.01** / 15.48 / 21.00 |
| `muted-foreground` / `background` | 3.69 / 6.17 / **6.93** / 7.89 / 13.08 | 3.05 / 4.51 / **4.84** / 7.00 / 18.51 |
| `muted-foreground` / `card` | 3.03 / 5.00 / **6.00** / 7.36 / 10.18 | 3.19 / 4.83 / **5.06** / 7.00 / 19.34 |
| `border` / `background` | 1.13 / 1.40 / **1.58** / 1.73 / — | 1.12 / 1.22 / **1.34** / 1.52 / — |
| `input` / `background` | 1.06 / 1.40 / **1.61** / 1.79 / — | 1.05 / 1.15 / **1.24** / 1.41 / — |
| `card` / `background` | 1.00 / 1.10 / **1.15** / 1.21 / 1.66 | 1.00 / 1.00 / **1.05** / 1.07 / 1.35 |
| `muted` / `background` | 1.01 / 1.09 / **1.18** / 1.26 / 2.79 | 1.00 / 1.07 / **1.11** / 1.18 / 2.48 |
| 次级文字 ΔL / 正文 ΔL（OKLab 明度） | 中位 0.71 | 中位 0.70 |

> 最大值 21.00 来自 neo-brutalism 等把边框设为纯黑/纯白的风格化预设，不具参考性。暗色预设中 `muted-foreground` 低于 4.5:1 的只有 2 套（graphite、ocean-breeze）；亮色有 10 套，亮色预设整体更放松。

**结论**：

1. **背景层级不需要改。** base46 的 `one_bg` 对 `black`（中位 1.17，OKLab ΔL ≈ 0.06）与 tweakcn 的 `card` 对 `background`（中位 1.15，ΔL ≈ 0.054）几乎一致。
2. **文字差距最大。** tweakcn 暗色次级文字中位 6.93，base46 `light_grey` 中位 2.68，相差约 2.6 倍。
3. **边框偏弱。** tweakcn 暗色 `border` 中位 1.58，base46 `line` 中位 1.30，OKLab ΔL 约 0.14 对 0.08，接近两倍差距。
4. **文字层级可以更少。** tweakcn 只用 2 级文字加 `opacity-50` 的禁用态，层级之间的差距明显。

### 3. Token 定义

UI 语义层新增 4 个中性 token 和 14 个 `on-<accent>` token，全部由主题数据在运行时派生：

| Token | CSS 变量 | Tailwind 类名 | 用途 | 派生规则 |
|-------|---------|--------------|-----|---------|
| `fg` | `--tm-fg` | `tm:text-fg` | 正文、标题、按钮文字、活动图标 | `white`；若其最低对比度 < 7，改取 `base05/06/07` 中对比度最高者 |
| `fg-muted` | `--tm-fg-muted` | `tm:text-fg-muted` | 次级文字、描述、非活动图标、表单标签 | 从 `black` 向 `fg` 做 OKLab 插值，取满足最低对比度 ≥ **6.0** 的最近点 |
| `fg-subtle` | `--tm-fg-subtle` | `tm:text-fg-subtle` | 辅助信息、时间戳、快捷键提示、placeholder、空状态 | 同上，目标 ≥ **4.5**（WCAG AA 下限） |
| `border` | `--tm-border` | `tm:border-border`、`tm:bg-border` | 控件和容器的轮廓：输入框、复选框、outline 按钮、卡片/弹层/对话框外框；以及浮起面（卡片、菜单、弹层）**内部**的分隔线 | 同上，对 `black`、`black2`、`one_bg` 取最低值，目标 ≥ **1.3**（暗色、亮色相同） |
| `divider` | `--tm-divider` | `tm:border-divider`、`tm:bg-divider` | 布局区域之间的分割线：活动栏、侧栏、AI 面板的边线，拖拽分隔条，标题栏/面板标题下沿，对话框内导航与页脚分隔，标签页间隔 | 同上，对 `black`、`black2` 取最低值，目标 ≥ **1.25** |
| `on-<accent>` | `--tm-on-blue` 等 14 个 | `tm:text-on-blue` | 纯色强调背景（`bg-blue`、`bg-red` …）上的文字和图标：角标数字、checkbox 的勾、primary 按钮文字 | 纯白 `#ffffff`；白字对比度 < **2** 时（浅色强调色，如 aquarium）改用主题 `fg` / `black` 中较深的一个 |

**对比度按「前景/背景对」计算，所以每个 token 都要先确定它会落在哪些背景上：**

- **文字放在静止背景上**：`darker_black`、`black`、`black2`、`one_bg`、`statusline_bg`。文字 token 取这 5 个背景中的最低对比度。
- **`one_bg2` / `one_bg3` 是交互瞬态（hover、按下），不参与求解。** 把它们加进来，termlnk-dark 的 `fg-muted` 会被推到 `#eaebec`，与 `fg`（`#ffffff`）几乎相同，三级层级塌成一级。hover 时 `fg-subtle` 对 `one_bg2` 的中位对比度约 3.97，属于短暂状态，可以接受。
- **持久的选中态**（选中的列表项、激活的标签页）如果用 `one_bg2` / `one_bg3` 作背景，把文字提一级（`fg-subtle` → `fg-muted`，`fg-muted` → `fg`），不要沿用未选中时的颜色。
- **边框分隔的是容器**：页面（`black`）、侧栏（`black2`）、卡片（`one_bg`），所以要对这 3 个背景都可见。输入框、复选框的边框也用 `border`，不要用 `one_bg` / `one_bg3` 这类背景色充当边框——它们放在卡片上几乎看不见。
- **分割线只落在基底和侧栏上**，所以单独设 `divider`，只对 `black`、`black2` 求解。若和 `border` 共用一个 token，为了在卡片上达标，它对 `black` 会到 1.54，在 `black2` 等于 `black` 的主题（如 termlnk-light）里，侧栏与主区之间只靠这几条线区分，显得很重。判断方法：线**两侧都是基底或侧栏**用 `divider`；线**在卡片、菜单、弹层、通知面板这类 `one_bg` 浮起面内部**仍用 `border`——`divider` 在 `one_bg` 上几乎看不见（termlnk-light 只有 1.04）。
- **纯色强调背景上的内容**用配对的 `on-<accent>`，不直接写 `#fff` 或 `fg`。设计上强调色底配白字；但 base46 有些主题的强调色非常浅（aquarium 的 `blue` 上白字只有 1.39），这时 token 自动换成深色。写死 `#fff` 就失去了这层保护。这与 shadcn 的 `primary` / `primary-foreground` 配对是同一个模型。

**不设的 token 及原因：**

- **禁用文字色**：与 shadcn 和项目 design 包现有做法一致（已有 16 处 `tm:disabled:opacity-50`），禁用态统一给组件加 `tm:opacity-50`，不再用 `text-grey` 表达。
- **输入框专用强边框**：tweakcn 暗色 `input` 中位 1.61，与 `border`（1.58）几乎相同，没有必要单独设一个 token。焦点态用 `ring`，即 `blue`。
- **新的背景 token**：背景层级与 tweakcn 基准一致，继续直接使用 `black`、`one_bg`、`one_bg2`、`one_bg3`。

**目标值的依据：**

| 目标 | 取值 | 依据 |
|-----|-----|------|
| `fg` ≥ 7 | 只对少数主题生效 | WCAG AAA；tweakcn 正文中位 13.40，最低 5.61 |
| `fg-muted` ≥ 6.0 | 介于 tweakcn 暗色下四分位（6.17）和对卡片的中位（6.00）之间 | 与 `fg-subtle` 拉开一档，又不至于接近正文 |
| `fg-subtle` ≥ 4.5 | WCAG AA 正文下限 | 小字号（11–12px）下仍可读 |
| `border` ≥ 1.3（对 3 个容器取最低） | tweakcn `border` 对 `card` 的中位：暗色 1.30、亮色 1.34 | 放在最亮的容器（卡片）上也能看出分隔；结果对 `black` 的中位为 1.54，接近 tweakcn 对 `background` 的 1.58 |
| `divider` ≥ 1.25（对 `black`、`black2` 取最低） | 设计决定（见决策 8）：约等于 VS Code 浅色主题的面板分割线 | termlnk-light `#e5e6e6`（对白 1.25，`border` 1.54，原 `line` 1.18）。`black2` 与 `black` 不同的主题要对两者都达标，对 `black` 的中位为暗色 1.36、亮色 1.43，仍比 `border` 轻一档，与原 `line`（暗色中位 1.30）接近 |
| `on-<accent>`：白字 ≥ 2 时用白字 | 设计决定（见决策 5）：强调色底配白字；2 是「还能辨认」的下限 | 994 个组合中 699 个为白字（其中 408 个低于 WCAG 的 3:1），295 个底色过浅改用深色（最低 3.91） |

### 4. 派生算法

```typescript
// packages/themes/src/utils/semantic-colors.ts
export const ACCENT_COLOR_KEYS = ['red', 'baby_pink', 'pink', 'green', 'vibrant_green', 'blue', 'nord_blue',
  'yellow', 'sun', 'purple', 'dark_purple', 'teal', 'orange', 'cyan'] as const;

export interface ISemanticColors {
  fg: string;
  fgMuted: string;
  fgSubtle: string;
  border: string;
  on: Record<AccentColorKey, string>;
}

const TEXT_SURFACES = ['darker_black', 'black', 'black2', 'one_bg', 'statusline_bg'];
const BORDER_SURFACES = ['black', 'black2', 'one_bg'];

export const SEMANTIC_CONTRAST_TARGETS = {
  fg: 7,
  fgMuted: 6,
  fgSubtle: 4.5,
  border: 1.3,
  divider: 1.25,
  onWhiteMin: 2,
};

export function deriveSemanticColors(theme: ITheme): ISemanticColors;
```

- `pickForeground`：`white` 对全部文字背景的最低对比度 ≥ 7 时直接使用，否则取 `white`、`base05`、`base06`、`base07` 中对比度最高的。
- `pickOnColor`：白字对该强调色的对比度 ≥ 2 时取纯白；否则取 `fg` 与 `black` 中对比度较高者（即主题里较深的那个）。
- `solveMix`：从 `black` 向 `fg` 做 OKLab 插值，二分 24 次找满足目标的最小步长。每一步先量化成 8 位 hex 再判定，否则四舍五入会让结果略低于目标。`fg` 本身达不到目标时直接返回 `fg`。
- WCAG 相对亮度和 OKLab 换算在文件内自行实现（约 30 行，由单测锁定数值），不引入颜色库：`@termlnk/themes` 无运行时依赖，且被移动端使用；culori 主入口有副作用、无法 tree-shake，`culori/fn` 又只有 ESM。
- 结果按主题对象缓存（`WeakMap`）。主题编辑器每次修改都会生成新对象，所以会自动重算。
- 任一背景色不是 hex（扩展主题 JSON 未做格式校验）时，回退到原始 `white` / `light_grey` / `grey_fg` / `line`，`on-*` 全部取 `white`。
- `ISemanticColors`、`AccentColorKey` 和 `deriveSemanticColors` 从 `@termlnk/themes` 导出，主题编辑器预览（`theme-preview.tsx`）直接调用它来预览非当前主题（含 Primary / Danger 按钮的 `on.blue` / `on.red`）。

- **为什么在 OKLab 中插值**：插值结果保留主题自身的色相倾向，比如 Aquarium 的冷灰，生成的颜色不会发脏；而且按感知亮度均匀变化。
- **注入位置**：`generateCSSVariables()` 在输出 `base_30` 和 `base_16` 之后追加 `--tm-fg`、`--tm-fg-muted`、`--tm-fg-subtle`、`--tm-border` 和 14 个 `--tm-on-<accent>`（下划线转连字符，如 `--tm-on-nord-blue`）。`internal/shared/tailwind/theme.css` 的 `@theme inline` 中注册对应的 `--color-*`。
- **扩展主题**：派生发生在注入阶段，扩展提供的主题自动适用，不需要扩展作者做任何事。
- **透明度模式**：`injectTransparencyToDOM()` 只给背景色加 alpha，派生 token 不受影响。对比度按不透明背景计算；开启透明时，实际背景取决于桌面内容，无法保证达标，这是透明模式的固有限制。
- **性能**：每次切换主题计算一次，每个 token 二分 30 次，耗时可以忽略。

### 5. 计算结果示例

| 主题 | `fg` | `fg-muted`（替代 `light_grey`） | `fg-subtle`（替代 `grey_fg`） | `border`（替代 `line`） | `on-blue`（替代 `#fff`） |
|-----|------|-------------------------------|------------------------------|------------------------|------------------------|
| aquarium | `#ced4df` 9.54 | `#5a5a64` 2.08 → `#a4a9b4` 6.03 | `#4e4e58` 1.73 → `#8d919c` 4.50 | `#2d2d37` 1.04 → `#3b3c47` 1.30 | 1.39 → `#20202a` 11.60 ² |
| termlnk-dark | `#FFFFFF` 11.59 | `#83838f` 3.10 → `#babbbf` 6.04 | `#666771` 2.07 → `#a0a1a8` 4.50 | `#3c3d49` 1.08 → `#484954` 1.30 | `#ffffff` 2.65 |
| one-dark | `#c8ccd4` 8.70 ¹ | `#6f737b` 2.94 → `#a6aab2` 6.01 | `#565c64` 2.07 → `#8e939b` 4.53 | `#31353d` 1.14 → `#393e46` 1.30 | `#ffffff` 2.36 |
| nord | `#ECEFF4` 9.46 ¹ | `#646a76` 2.01 → `#bdc1c8` 6.04 | `#565c68` 1.62 → `#a2a7af` 4.51 | `#414753` 1.17 → `#484e59` 1.30 | `#ffffff` 3.05 |
| termlnk-light | `#24292e` 12.39 | `#a6a8aa` 2.01 → `#54585d` 6.05 | `#bcbec0` 1.57 → `#686b6f` 4.52 | `#eaecee` 1.00 → `#cfd0d2` 1.30 | `#ffffff` 2.65 |

> 文字列的数字是对 5 个文字背景的最低对比度，`border` 列是对 `black`、`black2`、`one_bg` 的最低对比度（对 `black` 单独看，71 款主题中位 1.54，范围 1.41–1.74），`on-blue` 列是白字或替代色对 `blue` 的对比度。
> ¹ `fg` 已从 `white` 升级到 `base07` 或 `base06`：one-dark 的 `white` 为 7.48，nord 为 5.86。
> ² aquarium 的 `blue` 是 `#CDDBF9`，白字低于 2，改用主题的 `black`。

**`fg` 被升级的主题（11 款）**：bearded-arc、chadtain、everforest、nord、one-dark、solarized-dark、solarized-osaka、gruvbox-light、one-light、rose-pine-dawn、blossom-light。

**已知例外**：blossom-light 的 `white` 与 `base05–07` 对 `one_bg` 的对比度都在 4.83 以下，`fg-muted` 会退化成与 `fg` 相同，没有层级。这属于主题数据本身的问题，需要单独修正该主题的前景色，派生算法不做特殊处理。

### 6. 迁移映射

| 旧写法 | 新写法 | 备注 |
|-------|-------|------|
| `tm:text-white` | `tm:text-fg` | 仅限放在中性背景上的文字 |
| 纯色强调背景上的 `tm:text-[#fff]`、`tm:text-white`、`tm:text-fg` | `tm:text-on-<accent>`（默认白字） | 24 处：primary / destructive 按钮、badge、checkbox、通知计数、AI 工具栏角标、选中的切换按钮、主题编辑器、拖放目标等。原来的半透明底（`bg-blue/50`–`/90`）配白字一并改为纯色 `bg-blue`，因为 `on-*` 是按纯色底求解的；hover 换背景色时同时换前景（`tm:hover:bg-nord-blue tm:hover:text-on-nord-blue`）。primary 按钮删除了 `disabled:bg-one-bg3 disabled:opacity-100` 特例，统一走 `opacity-50` |
| 充当边框的 `tm:border-one-bg`、`tm:border-one-bg3` | `tm:border-border` | 21 处：textarea、checkbox、input-group、combobox、outline 按钮、虚线添加按钮、引用块竖线等 |
| `tm:text-light-grey` | `tm:text-fg-muted` | |
| `tm:text-grey-fg2` | `tm:text-fg-muted` | |
| `tm:text-grey-fg` | `tm:text-fg-subtle` | 包括 `tm:placeholder:text-grey-fg` |
| `tm:text-grey` | `tm:text-fg-subtle` | 实际 43 处全是空状态、分隔点、元信息、chevron 图标、cancelled 状态，没有真正的禁用控件 |
| `tm:border-line`、`tm:bg-line`（分隔条） | `tm:border-border`、`tm:bg-border` | `/xx` 透明度变体按原意保留，例如 `tm:border-border/60` |
| `text-white/xx` 透明度写法 | `/90`、`/95` → `fg`；`/70`、`/80` → `fg-muted`；`/50`–`/60` → `fg-subtle` | 透明度文字在不同背景上的对比度不可控 |
| `tm:text-line`（"\|"分隔符） | `tm:text-border` | |
| `tm:ring-light-grey`、`tm:ring-grey`、`tm:border-grey` | `tm:ring-fg-muted`、`tm:ring-fg-subtle`、`tm:border-fg-subtle` | 图标选择器 hover 环、主机链时间轴节点 |
| CSS 中的 `var(--tm-light-grey)` / `var(--tm-grey-fg)` / `var(--tm-line)` | `var(--tm-fg-muted)` / `var(--tm-fg-subtle)` / `var(--tm-border)` | sonner、agent-ui 的 `global.css`（代码块、表格、mermaid）、port-forwarding 节点 |

**保留原始 token 的位置**（装饰图形，不是文字也不是边框）：状态圆点 `bg-grey` / `bg-grey-fg`、输入框拖拽条 `bg-white/35`、AI 加载点阵 `--tm-light-grey`、端口转发连线 `--pf-line`、工作区背景网格 `--tm-line`、滚动条、`base46ToXterm()`。

**开关和滑块的拇指**固定为纯白 `#fff` 加阴影，不随主题和底色变化。拇指是控件的一部分，靠阴影和描边与轨道区分，与 macOS、shadcn 的做法一致。

**文字三级的边界**：用"去掉它还能不能看懂这一项"来判断。

| Token | 放什么 | 例子 |
|-------|-------|------|
| `fg` | 正文、标题、活动项 | 片段名、主机名、设置项名称、选中的菜单项、图表标题、版本号、头像缩写 |
| `fg-muted` | 理解这一项需要的内容 | 描述、命令预览、表单标签、未选中的图标/标签页、代码块正文 |
| `fg-subtle` | 去掉也不影响理解的附加信息 | 时间戳、快捷键提示、计数、placeholder、空状态、分组标题、分隔点 |

**AI 生成组件**：`agent-ui` 的 iframe 外壳（`shell-template.ts`）通过 `generateCSSVariables` 注入，新变量会自动带上；无主题时兜底使用 `termlnkDark`。`agent-core` 的 `widget-guidelines.ts` 已改为要求模型只用 `--tm-fg*`、`--tm-border`，强调色背景上用 `--tm-on-<accent>`；外壳里 `aria-pressed` 按钮的文字也改为 `--tm-on-blue`。历史对话里已经生成的组件仍然引用旧变量，旧变量照常注入，所以照常显示。

建议（待定，见「决策记录」）：用 ESLint 规则禁止在 `text-*`、`placeholder:*`、`border-*`、`divide-*` 上使用 `white`、`grey`、`grey-fg`、`grey-fg2`、`light-grey`、`line`。这些原始 token 只保留给滚动条、xterm 适配器和装饰性图形使用。

### 7. 范围外

- **移动端**（`apps/mobile`，NativeWind）有独立的语义 token 体系，不在本方案内。
- **背景层级**（`one_bg2` 作为 hover 时对 `black` 的中位对比度 1.34，低于 tweakcn `accent` 的 1.91）略弱。但 tweakcn 的 `accent` 常常是彩色，两者不完全可比。等文字和边框迁移完成后，再评估是否需要调整。
- **终端配色**：`base46ToXterm()` 继续使用原始 `grey`、`grey_fg`（`packages/themes/src/adapters/base46-to-xterm.ts`），不受本方案影响。
- **强调色作文字**（`tm:text-red`、`tm:text-blue` 等，约 270 处）：对 `black` 低于 4.5 的主题有 13–26 款（随颜色不同）。需要单独一轮：派生 `--tm-<accent>-text` 之类的文字版强调色，或逐处评估。
- **带透明度的边框**（`tm:border-border/30`–`/80`，22 处）：由原来的 `border-line/xx` 迁移而来，比迁移前更清楚，但透明度会让对比度低于 1.3 的下限。是否保留这种「更弱一档」的分隔需要设计判断。

### 8. 决策记录

1. **文字层级：三级**（2026-12-07）。终端工具信息密度高，同一行常同时有标题、描述、元信息；两级时描述与元信息同亮，主次不分。macOS（label 4 级）和 VS Code（3 级前景）也都多于两级。原有代码本来就分两级灰色，可以一一对应迁移。
2. **ESLint 禁用规则：待定。**
3. **对比度按背景集合求最低值**（2026-12-07）。文字对 5 个静止背景，边框对 3 个容器；`one_bg2` / `one_bg3` 作为交互瞬态不参与求解，否则层级塌缩。边框目标由「暗 1.55 / 亮 1.30，只对 `black`」改为「1.3，对 3 个容器」，依据 tweakcn `border` 对 `card` 的中位。
4. **强调色背景使用配对前景 `on-<accent>`**（2026-12-07）。与 shadcn `*-foreground` 同一模型，组件只写 `text-on-<accent>`，不写死颜色。
5. **强调色底上默认白字**（2026-12-07，替代决策 4 中「取对比度较高的主题色」的规则）。角标、checkbox、按钮等有底色的内容用白字，开关和滑块拇指固定白色。评估过把填充色加深到白字 ≥ 3 或 4.5 的方案，但底色会明显变深，未采用。代价是很多主题的白字低于 WCAG 3:1（例如 termlnk 2.65）；白字低于 2 时（浅色强调色主题）自动换深色，避免完全看不清。
6. **字号五档，正文 13px**（2026-12-07），见「UI 字号层级」。
7. **背景按角色取色**（2026-12-07），见「UI 组件应用指南 · 背景角色」。
8. **分割线与边框拆成两个 token**（2026-12-07）。`border` 统一后布局分割线对白底达到 1.54，是原 `line` 的 3 倍深，浅色主题下显得很重。新增 `divider`（≥ 1.25，只对 `black`、`black2`）用于区域之间的线；`border` 保留给控件轮廓和浮起面内部的线。未采用「整体调浅 `border`」，因为卡片里的输入框、复选框描边会跟着变淡，在 `one_bg` 上接近看不见。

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
| `title` | `tm:text-title` | 15 | 1.0714 | 22px | 600 | 对话框标题、设置页页面标题 |
| `body` | `tm:text-body` | 13 | 0.9286 | 20px | 400；面板标题、卡片标题 600 | 列表项、树节点、设置项、菜单项、输入框、按钮、聊天正文 |
| `small` | `tm:text-small` | 12 | 0.8571 | 18px | 400 | 设置项描述、页面副标题、tooltip、表单说明 |
| `caption` | `tm:text-caption` | 11 | 0.7857 | 16px | 400 | 时间戳、快捷键、计数、行内徽标、IP 等元信息 |
| `badge` | `tm:text-badge` | 8 | 0.5714 | 1 | 400 | **只用于**叠在图标右上角的计数圆点（`h-3` 圆，配 `text-on-<accent>`），不加粗 |

- **11px 是正文下限**。唯一例外是 `badge`：图标角标的圆只有 `h-3`（10.5px），11px 放不下；它不承载需要阅读的正文，只是计数。
- **Tailwind 默认字号已重置**（`--text-*: initial`），`text-xs`、`text-sm`、`text-base`、`text-[13px]` 这类写法不再生成样式。唯一例外是用 `em` 表达的相对字号（如行内代码的 `text-[0.85em]`）和图标、emoji 的尺寸。
- **层级先靠字号和颜色，再靠字重。** 加粗只给标题类（面板标题、卡片标题、页面标题、对话框标题）。导航、列表、菜单的普通项一律 400，选中项最多 500。
- 颜色与字号的常见搭配：`body` + `fg`；`small` + `fg-muted`（描述）；`caption` + `fg-subtle`（元信息）。
- CSS 里用 `var(--text-body)` 等变量（`@theme static` 保证始终输出）。

### 3. 迁移映射

| 旧写法（14px 根字号下的实际大小） | 新写法 |
|---------------------------------|-------|
| `text-sm`（12.25）、`text-[13px]`、`text-[14px]`、`text-[0.86rem]`、`text-[0.92rem]` | `text-body` |
| `text-xs`（10.5）、`text-[12px]` | `text-small` |
| `text-[11px]`、`text-[10px]`、`text-[9px]`、`text-[0.6rem]`–`text-[0.8rem]` | `text-caption` |
| 图标角标上的 `text-[8px]`、`text-[6px]` | `text-badge` |
| `text-base`（14）、`text-lg`、`text-[15px]` | `text-title` |
| `text-2xl`、`text-xl` | `text-heading` |

规则是「整体上调一档」：原来的正文 `text-sm` 变成 13px，原来的 `text-xs` 变成 12px，原来更小的写死 px 统一到 11px。批量迁移后再逐处调整语义：面板标题改为 `body` + 600，设置页描述改为 `small` + `fg-muted`，导航取消加粗，时间戳、快捷键改为 `caption`，图标角标改为 `badge` 并去掉加粗。

---

## UI 组件应用指南

### 1. 背景角色

背景色按「这块区域是什么」取，而不是按「想让它亮一点还是暗一点」取。同一个角色在所有组件里用同一个 token：

| 角色 | Token | 用在哪 |
|-----|-------|-------|
| 应用底 | `black` | 终端区、标题栏、活动栏、对话框面板（Dialog / AlertDialog / Sheet / Drawer） |
| 侧栏 | `black2` | 资源管理器、片段、AI 面板、设置对话框左侧导航、通知面板 |
| 抬起 | `one_bg` | 卡片（Card）、菜单（DropdownMenu / ContextMenu / Menubar）、Select / Combobox / Command 的下拉层、Popover、HoverCard、Tooltip、只读值框 |
| 内凹 | `black` | 输入框、Textarea、Select 触发器、行内重命名、代码块 |
| 悬停 | `one_bg2` | 所有 hover、菜单高亮项 |
| 按下 | `one_bg3` | `:active`、Tabs 的选中项、失焦时保留的列表选中项 |
| 选中 | `blue/15` | 持久选中：当前会话、选中的主机、设置导航当前项、聚焦列表的选中行。文字用 `fg` |
| 遮罩 | `scrim`（固定 `rgb(0 0 0 / 0.45)`） | Dialog、AlertDialog、Sheet、Drawer、自绘弹窗、工作区放大背景 |

- **为什么遮罩不用主题色。** 亮色主题的 `black` / `darker_black` 是白色，用它做半透明遮罩会给页面蒙一层白雾，起不到压暗作用。遮罩用固定的真黑，明暗主题都能把注意力引到弹窗上。
- **不要用 `bg-black/N` 表达「区块」。** `black` 在亮色主题里是白色，`bg-black/10` 叠在 `black` 上看不出来；需要区块时用 `one_bg`（卡片），需要内凹时用 `black`。
- **不要把 hover 色当选中色。** `one_bg2` 是 hover，选中的项用 `one_bg2` 就和鼠标悬停分不出来。
- **菜单高亮统一用 `one_bg2`**，与其他 hover 一致。
- **亮色主题下 `one_bg` 比 `black` 深**，所以卡片是浅灰、输入框是白色，形成「灰底分组 + 白色输入框」，与暗色主题的「浅色卡片 + 深色输入框」是同一层级关系。

```
暗色主题（从深到浅）            亮色主题（从浅到深）
darker_black                  black / black2（白）  应用底、侧栏、输入框
black       应用底、输入框      darker_black
black2      侧栏               one_bg               卡片、菜单
one_bg      卡片、菜单          one_bg2              hover
one_bg2     hover             one_bg3              按下
one_bg3     按下
```

### 2. 组件颜色对照表

| 组件类型 | 背景色 | 文字 | 边框 | hover | 选中 / active |
|---------|-------|-----|-----|-------|--------------|
| **页面 / 对话框** | black | fg（标题 `title`） | 外框 border；内部导航/页脚分隔 divider | - | - |
| **侧栏** | black2 | fg（面板标题 `body` 600） | 与主区之间、标题下沿 divider | one_bg2 | blue/15 |
| **卡片** | one_bg | 标题 `body` 600 fg；描述 `small` fg-muted | border | - | - |
| **菜单 / 下拉层 / Tooltip** | one_bg + 阴影 | `body` fg（快捷键 `caption` fg-subtle） | border | one_bg2 | - |
| **按钮 (primary)** | blue | on-blue（白） | - | nord_blue + on-nord-blue | - |
| **按钮 (destructive)** | red | on-red（白） | - | red/90 | - |
| **按钮 (outline)** | black | fg | border | one_bg | one_bg2 |
| **按钮 (ghost)** | transparent | fg-muted | - | one_bg2 + fg | one_bg3 |
| **输入框 / Select 触发器** | black | fg（placeholder: fg-subtle） | border | - | ring: blue |
| **复选框** | black；选中 blue | 勾：on-blue（白） | border | - | - |
| **开关 / 滑块拇指** | `#fff` + 阴影 | - | - | - | - |
| **Tabs** | 轨道 one_bg | fg-muted | - | - | one_bg3 + fg |
| **分段切换** | 轨道 one_bg | fg-muted | border | one_bg2 | blue + on-blue |
| **角标** | blue / red | on-*（白），`caption` 700 | - | - | - |
| **分隔线** | 区域之间 divider；卡片/菜单/弹层内部 border | - | - | - | - |
| **标签 (tag)** | one_bg2 | fg-muted | - | one_bg3 | - |
| **禁用态** | 保持原样 | 保持原样 | 保持原样 | 组件整体 `opacity-50` | - |

### 3. 语义状态颜色

```typescript
// 状态色彩映射
const stateColors = {
  success: {
    bg: 'green/10',      // 背景
    text: 'green',       // 文字
    border: 'green/30',  // 边框
  },
  error: {
    bg: 'red/10',
    text: 'red',
    border: 'red/30',
  },
  warning: {
    bg: 'yellow/10',
    text: 'yellow',
    border: 'yellow/30',
  },
  info: {
    bg: 'blue/10',
    text: 'blue',
    border: 'blue/30',
  },
};
```

### 4. 与 shadcn / tweakcn token 的对应关系

参考 tweakcn 或 shadcn 的设计稿时，按下表换算：

| shadcn token | Termlnk |
|-------------|---------|
| `background` / `foreground` | `black` / `fg` |
| `card` / `card-foreground` | `one_bg` / `fg` |
| `popover` / `popover-foreground` | `one_bg` / `fg` |
| `muted` / `muted-foreground` | `black2` 或 `one_bg` / `fg-muted` |
| `accent` / `accent-foreground` | `one_bg2` / `fg` |
| `primary` / `primary-foreground` | `blue` / `on-blue` |
| `destructive` / `destructive-foreground` | `red` / `on-red` |
| `border` / `input` | `border` |
| `ring` | `blue` |
| `sidebar` | `black2` |
| `input` 的底色（shadcn 为透明） | `black` |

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
- [tweakcn](https://tweakcn.com/) - shadcn 主题编辑器，带成对前景/背景对比度检查
- [Coolors](https://coolors.co/) - 调色板生成
- [Color Review](https://color.review/) - 对比度检查

---

## 对比度要求

遵循 WCAG 2.x 可访问性标准：

| 等级 | 比率 | 应用场景 |
|-----|------|--------|
| **AA** | ≥ 4.5:1 | 普通文本（必需） |
| **AA Large** | ≥ 3:1 | 大文本（18px+）、图标等非文字 UI 元素 |
| **AAA** | ≥ 7:1 | 增强对比度（推荐） |

**Termlnk 的要求**（由 UI 语义层派生保证）：

| Token | 最低对比度 | 对哪些背景 |
|-------|-----------|-----------|
| `fg` | 7（主题数据允许时） | `darker_black`、`black`、`black2`、`one_bg`、`statusline_bg` |
| `fg-muted` | 6.0 | 同上 |
| `fg-subtle` | 4.5 | 同上 |
| `border` | 1.3 | `black`、`black2`、`one_bg` |
| `divider` | 1.25 | `black`、`black2` |
| `on-<accent>` | 默认白色；白字 < 2 时取主题 fg / black 中更深者（设计决定，见决策 5） | 对应的强调色 |

- 文字只允许使用以上 token 或语义色（`red`/`green`/`yellow`/`blue` 等），不得使用 `grey`、`grey_fg`、`grey_fg2`、`light_grey`。
- 禁用态用 `opacity-50`，WCAG 对禁用控件不作对比度要求。
- 语义色作文字色时（如错误提示 `text-red`），同样需要在所在背景上达到 4.5:1。各主题的语义色未统一校验，新增此类用法时需要人工确认。

---

## Termlnk 项目集成指南

### Tailwind CSS 类名映射

Tailwind v4 使用 `tm:` 前缀（冒号语法），颜色名中的下划线转为连字符。Token 在 `internal/shared/tailwind/theme.css` 的 `@theme inline` 中注册，各 UI 包的 `global.css` 通过 `@import '@termlnk/shared/tailwind/theme.css'` 引入。默认 Tailwind 调色板已被重置（`--color-*: initial`），只能使用主题 token。

```tsx
// 背景色层级
<div className="tm:bg-black">            {/* 页面背景 */}
<div className="tm:bg-one-bg">           {/* 卡片背景 */}
<div className="tm:bg-one-bg2">          {/* hover 背景 */}
<div className="tm:bg-one-bg3">          {/* active 背景 */}

// 字号（五档，随「界面字号」设置缩放）
<h2 className="tm:text-title tm:font-semibold">     {/* 15px 页面标题 */}
<p className="tm:text-body">                        {/* 13px 正文 */}
<p className="tm:text-small tm:text-fg-muted">      {/* 12px 描述 */}
<time className="tm:text-caption tm:text-fg-subtle"> {/* 11px 元信息 */}

// 文字颜色
<span className="tm:text-fg">            {/* 正文 */}
<span className="tm:text-fg-muted">      {/* 次级文字 */}
<span className="tm:text-fg-subtle">     {/* 辅助文字 / placeholder */}

// 边框和分隔
<div className="tm:border tm:border-border">     {/* 控件、卡片、弹层的轮廓 */}
<div className="tm:border-r tm:border-divider"> {/* 侧栏与主区之间等区域分割 */}
<div className="tm:h-px tm:bg-border">          {/* 卡片/菜单内部的分隔 */}

// 语义色
<button className="tm:bg-blue tm:text-on-blue">  {/* Primary：纯色背景配对前景 */}
<span className="tm:text-red">           {/* Error */}
<span className="tm:text-green">         {/* Success */}
<span className="tm:text-yellow">        {/* Warning */}
```

### CSS 变量命名

`ThemeSwitcherService` 调用 `injectThemeToDOM()`，把主题以 `--tm-*` CSS 变量注入 `:root`（`<style id="tm-theme-variables">`）；开启终端透明度时，`injectTransparencyToDOM()` 会额外注入 `<style id="tm-transparency-override">`，只给背景类变量加 alpha。

```css
:root {
  --tm-black: #20202A;
  --tm-one-bg: #2a2a34;
  --tm-blue: #CDDBF9;
  /* UI 语义层（派生） */
  --tm-fg: #ced4df;
  --tm-fg-muted: #a4a9b4;
  --tm-fg-subtle: #8d919c;
  --tm-border: #3e404a;
}
```

### 组件开发最佳实践

```tsx
// ✅ 正确：使用主题 token
<button className="tm:bg-one-bg tm:text-fg tm:hover:bg-one-bg2 tm:active:bg-one-bg3">

// ❌ 错误：用编辑器灰阶当 UI 文字
<span className="tm:text-light-grey">

// ❌ 错误：硬编码颜色值
<button className="bg-gray-800 hover:bg-gray-700 text-white">

// ❌ 错误：使用 dark: 前缀（颜色跟随主题自动切换）
<button className="dark:bg-gray-800 dark:text-white">
```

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
- [tweakcn](https://tweakcn.com/) / [jnsahaj/tweakcn](https://github.com/jnsahaj/tweakcn) - 预设数据（`utils/theme-presets.ts`）、对比度检查（`utils/contrast-checker.ts`、`components/editor/contrast-checker.tsx`）
- [WCAG Contrast Guidelines](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html) - 对比度标准
