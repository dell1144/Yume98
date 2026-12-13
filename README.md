# Yume98

PC-98 16 色图像转换器（全程本地 Canvas 运算）。

本来想找找有没有现成的工具用来转换一下发推的图片的，结果看到 [dragonxash/ascii-image-converter](https://github.com/dragonxash/ascii-image-converter) 这个项目的 README 给我看出了生理性不适…… 于是使用 OpenCode 提供的免费模型简单 vibe coding 了一个。

可以在 [这里](https://yume98.mightnire.workers.dev) 访问部署好的网页版。

## 文件结构

- `index.html`：页面
- `styles.css`：全部样式
- `app.js`：转换流水线、调色板、取景等逻辑

直接用浏览器打开 `index.html` 即可使用。

## 缩放算法

可在 `[02] RESOLUTION & FIT` 的「缩放算法」中选择：

- **平滑插值**：浏览器双线性缩放，通用默认
- **面积平均**：缩小前逐级折半，适合大幅缩小大图，抑制摩尔纹
- **最近邻**：保留硬边像素，适合像素画 / 线稿

## 抖动算法

可在 `[03] OKLAB PALETTE & DITHER` 的「抖动算法」中选择：

- **不抖动**：每个像素直接取 OKLab 最近色，硬切色块
- **有序抖动**：Bayer 2×2 / 4×4 / 8×8 / 16×16，以及聚点半色调（印刷网点）4×4 / 8×8。阈值幅度按当前调色板「相邻两色的平均距离」自动计算，换任何一套 16 色都能自适应
- **误差扩散**：Floyd–Steinberg、Atkinson、Stucki、Burkes、Sierra Lite、Jarvis–Judice–Ninke。使用浮点误差缓冲，误差不会被逐像素截断抹平
- **噪声抖动**：蓝噪声（IGN 公式，无可见网点）、白噪声（确定性整数哈希，同一张图反复渲染不闪烁）

所有模式共用 OKLab 最近色匹配，「抖动强度」滑杆统一缩放阈值或扩散误差。

## 大图取景

上传任意尺寸的图片后，可在 `[02] RESOLUTION & FIT` 中点击「选择取景范围…」：

- 在源图上拖动矩形选区，拖动四角缩放，比例自动锁定为当前输出分辨率
- 「应用取景」后，只有选区会进入转换流水线，大图不会拖慢转换
- 「清除」恢复整图；切换 640×400 / 640×200 时选区比例会自动修正

## 兼容性

- 最低目标：Chrome 49+ / Firefox 52+ / Safari 10.1+
- iOS Safari 不支持数据 URL 下载：导出时优先调用系统分享面板（选「存储图像」），旧版 iOS 会显示长按保存覆盖层
- iOS 会强制给按钮、下拉框、输入框加圆角和原生外观，样式已统一压平为方角控件
- 不支持 Canvas `filter` 的浏览器会使用内置盒式模糊实现“预处理降噪 / 色块平滑”
- 不支持原生 `<input type="color">` 的浏览器会回退到十六进制颜色输入
- 布局不再依赖 CSS Grid、flex `gap`、`aspect-ratio` 或 `inset`
