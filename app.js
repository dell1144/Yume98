// ==========================================
// 1. PC-98 4096色步进与 OKLab 感知色彩空间
// ==========================================
function quantizeToPC98Channel(v) {
  const step4Bit = Math.round((Math.max(0, Math.min(255, v)) / 255) * 15);
  return Math.round((step4Bit / 15) * 255);
}

function quantizeRGBTo4096([r, g, b]) {
  return [
    quantizeToPC98Channel(r),
    quantizeToPC98Channel(g),
    quantizeToPC98Channel(b)
  ];
}

function hexToRgbQuantized(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return quantizeRGBTo4096([(num >> 16) & 255, (num >> 8) & 255, num & 255]);
}

function rgbToHex(rgb) {
  const r = rgb[0], g = rgb[1], b = rgb[2];
  return ('#' + toHexByte(r) + toHexByte(g) + toHexByte(b)).toUpperCase();
}

function toHexByte(value) {
  let hex = Math.max(0, Math.min(255, Math.round(value))).toString(16);
  return hex.length === 1 ? '0' + hex : hex;
}

function normalizeHex(value) {
  let v = String(value == null ? '' : value).trim();
  if (v.charAt(0) === '#') v = v.substr(1);
  if (/^[0-9a-fA-F]{3}$/.test(v)) {
    v = v.charAt(0) + v.charAt(0) + v.charAt(1) + v.charAt(1) + v.charAt(2) + v.charAt(2);
  }
  if (!/^[0-9a-fA-F]{6}$/.test(v)) return null;
  return '#' + v;
}

function srgbChannelToLinear(c8) {
  const c = Math.max(0, Math.min(255, c8)) / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function rgbToOklab(r, g, b) {
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  };
}

function buildOklabPalette(rgbPalette) {
  return rgbPalette.map(rgb => ({
    rgb,
    lab: rgbToOklab(rgb[0], rgb[1], rgb[2])
  }));
}

function findNearestColorOklab(r, g, b, labPalette) {
  const target = rgbToOklab(r, g, b);
  let bestDistSq = Infinity;
  let bestRgb = labPalette[0].rgb;

  for (let i = 0; i < labPalette.length; i++) {
    const pLab = labPalette[i].lab;
    const dL = target.L - pLab.L;
    const da = target.a - pLab.a;
    const db = target.b - pLab.b;
    const distSq = dL * dL + da * da + db * db;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestRgb = labPalette[i].rgb;
    }
  }
  return bestRgb;
}

// 旧浏览器没有 Canvas filter，用可分离盒式模糊模拟预处理柔化
function boxBlurImageData(imgData, radius) {
  if (radius <= 0) return;

  const w = imgData.width;
  const h = imgData.height;
  const src = imgData.data;
  const tmp = new Uint8ClampedArray(src.length);
  const win = radius * 2 + 1;
  let x, y, i;

  // 横向
  for (y = 0; y < h; y++) {
    const row = y * w * 4;
    let r = 0, g = 0, b = 0, a = 0;
    for (i = -radius; i <= radius; i++) {
      const xx = i < 0 ? 0 : (i >= w ? w - 1 : i);
      const p = row + xx * 4;
      r += src[p]; g += src[p + 1]; b += src[p + 2]; a += src[p + 3];
    }
    for (x = 0; x < w; x++) {
      const o = row + x * 4;
      tmp[o] = r / win;
      tmp[o + 1] = g / win;
      tmp[o + 2] = b / win;
      tmp[o + 3] = a / win;

      const outX = x - radius < 0 ? 0 : x - radius;
      const inX = x + radius + 1 >= w ? w - 1 : x + radius + 1;
      const po = row + outX * 4;
      const pi = row + inX * 4;
      r += src[pi] - src[po];
      g += src[pi + 1] - src[po + 1];
      b += src[pi + 2] - src[po + 2];
      a += src[pi + 3] - src[po + 3];
    }
  }

  // 纵向
  for (x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (i = -radius; i <= radius; i++) {
      const yy = i < 0 ? 0 : (i >= h ? h - 1 : i);
      const p = (yy * w + x) * 4;
      r += tmp[p]; g += tmp[p + 1]; b += tmp[p + 2]; a += tmp[p + 3];
    }
    for (y = 0; y < h; y++) {
      const o = (y * w + x) * 4;
      src[o] = r / win;
      src[o + 1] = g / win;
      src[o + 2] = b / win;
      src[o + 3] = a / win;

      const outY = y - radius < 0 ? 0 : y - radius;
      const inY = y + radius + 1 >= h ? h - 1 : y + radius + 1;
      const po = (outY * w + x) * 4;
      const pi = (inY * w + x) * 4;
      r += tmp[pi] - tmp[po];
      g += tmp[pi + 1] - tmp[po + 1];
      b += tmp[pi + 2] - tmp[po + 2];
      a += tmp[pi + 3] - tmp[po + 3];
    }
  }
}

// ==========================================
// 2. 预设 16 色调色板与 Median-Cut 提取
// ==========================================
const PRESET_PALETTES = {
  adv_warm: [
    '#110011', '#221122', '#442233', '#663344',
    '#885555', '#BB7766', '#DDAA88', '#FFDDAA',
    '#FFEECC', '#223344', '#446677', '#6699AA',
    '#99CCCC', '#554433', '#887755', '#CCBB88'
  ].map(hexToRgbQuantized),

  cyber_night: [
    '#000011', '#110022', '#221144', '#332266',
    '#553388', '#8844AA', '#CC66CC', '#FF99DD',
    '#113344', '#225566', '#338899', '#55CCDD',
    '#99FFEE', '#773344', '#CC6666', '#FFCC99'
  ].map(hexToRgbQuantized),

  pc98_default: [
    '#000000', '#000077', '#770000', '#770077',
    '#007700', '#007777', '#777700', '#AAAAAA',
    '#555555', '#0000FF', '#FF0000', '#FF00FF',
    '#00FF00', '#00FFFF', '#FFFF00', '#FFFFFF'
  ].map(hexToRgbQuantized),

  grayscale: Array.from({ length: 16 }, (_, i) => {
    const v = Math.round((i / 15) * 255);
    return quantizeRGBTo4096([v, v, v]);
  })
};

function extractAdaptivePalette16(imageData) {
  const data = imageData.data;
  const pixels = [];
  for (let i = 0; i < data.length; i += 8) {
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (pixels.length === 0) return PRESET_PALETTES.adv_warm.map(c => [...c]);

  let buckets = [pixels];
  while (buckets.length < 16) {
    let maxRange = -1;
    let targetIdx = 0;
    let splitChannel = 0;

    buckets.forEach((bucket, idx) => {
      if (bucket.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        let min = 255, max = 0;
        for (let p of bucket) {
          if (p[ch] < min) min = p[ch];
          if (p[ch] > max) max = p[ch];
        }
        if (max - min > maxRange) {
          maxRange = max - min;
          targetIdx = idx;
          splitChannel = ch;
        }
      }
    });

    if (maxRange <= 0) break;
    const target = buckets[targetIdx];
    target.sort((a, b) => a[splitChannel] - b[splitChannel]);
    const mid = Math.floor(target.length / 2);
    buckets.splice(targetIdx, 1, target.slice(0, mid), target.slice(mid));
  }

  const palette = buckets.map(bucket => {
    let r = 0, g = 0, b = 0;
    for (let p of bucket) {
      r += p[0]; g += p[1]; b += p[2];
    }
    const n = bucket.length || 1;
    return quantizeRGBTo4096([r / n, g / n, b / n]);
  });

  while (palette.length < 16) palette.push([0, 0, 0]);
  palette.sort((a, b) => rgbToOklab(a[0], a[1], a[2]).L - rgbToOklab(b[0], b[1], b[2]).L);
  return palette;
}

// ==========================================
// 3. 抖动矩阵与状态管理
// ==========================================

// Bayer 矩阵递归生成：B(2n) = [[4B, 4B+2], [4B+3, 4B+1]]
function buildBayerRaw(size) {
  if (size === 1) return [[0]];
  const half = buildBayerRaw(size / 2);
  const out = [];
  for (let y = 0; y < size; y++) out.push(new Array(size));
  for (let y = 0; y < size / 2; y++) {
    for (let x = 0; x < size / 2; x++) {
      const v = half[y][x] * 4;
      out[y][x] = v;
      out[y][x + size / 2] = v + 2;
      out[y + size / 2][x] = v + 3;
      out[y + size / 2][x + size / 2] = v + 1;
    }
  }
  return out;
}

function makeBayerMatrix(size) {
  const raw = buildBayerRaw(size);
  const total = size * size;
  return raw.map(row => row.map(v => v / total - 0.5));
}

// 聚点（clustered-dot）矩阵：按到中心点的环形距离排序，模拟印刷网点
function makeClusteredDotMatrix(size) {
  const center = (size - 1) / 2;
  const cells = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.min(Math.abs(x - center), size - Math.abs(x - center));
      const dy = Math.min(Math.abs(y - center), size - Math.abs(y - center));
      cells.push({
        x: x,
        y: y,
        d: Math.max(dx, dy),
        a: Math.atan2(y - center, x - center)
      });
    }
  }
  cells.sort((p, q) => (p.d - q.d) || (p.a - q.a));
  const total = size * size;
  const out = [];
  for (let y = 0; y < size; y++) out.push(new Array(size));
  cells.forEach((cell, i) => { out[cell.y][cell.x] = i / total - 0.5; });
  return out;
}

const ORDERED_MATRICES = {
  bayer2: makeBayerMatrix(2),
  bayer4: makeBayerMatrix(4),
  bayer8: makeBayerMatrix(8),
  bayer16: makeBayerMatrix(16),
  halftone4: makeClusteredDotMatrix(4),
  halftone8: makeClusteredDotMatrix(8)
};

// 误差扩散核：[dx, dy, weight]
const ERROR_DIFFUSION_KERNELS = {
  floyd: [
    [1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]
  ],
  atkinson: [
    [1, 0, 1 / 8], [2, 0, 1 / 8],
    [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8],
    [0, 2, 1 / 8]
  ],
  stucki: [
    [1, 0, 8 / 42], [2, 0, 4 / 42],
    [-2, 1, 2 / 42], [-1, 1, 4 / 42], [0, 1, 8 / 42], [1, 1, 4 / 42], [2, 1, 2 / 42],
    [-2, 2, 1 / 42], [-1, 2, 2 / 42], [0, 2, 4 / 42], [1, 2, 2 / 42], [2, 2, 1 / 42]
  ],
  burkes: [
    [1, 0, 8 / 32], [2, 0, 4 / 32],
    [-2, 1, 2 / 32], [-1, 1, 4 / 32], [0, 1, 8 / 32], [1, 1, 4 / 32], [2, 1, 2 / 32]
  ],
  sierralite: [
    [1, 0, 2 / 4], [-1, 1, 1 / 4], [0, 1, 1 / 4]
  ],
  jjn: [
    [1, 0, 7 / 48], [2, 0, 5 / 48],
    [-2, 1, 3 / 48], [-1, 1, 5 / 48], [0, 1, 7 / 48], [1, 1, 5 / 48], [2, 1, 3 / 48],
    [-2, 2, 1 / 48], [-1, 2, 3 / 48], [0, 2, 5 / 48], [1, 2, 3 / 48], [2, 2, 1 / 48]
  ]
};

function fract(v) {
  return v - Math.floor(v);
}

// Interleaved Gradient Noise：无需纹理的蓝噪声近似，无可见网点
function blueNoiseThreshold(x, y) {
  const g = fract(0.06711056 * x + 0.00583715 * y);
  return fract(52.9829189 * g) - 0.5;
}

// 确定性整数哈希白噪声：同一坐标每帧结果相同，渲染不闪烁
function whiteNoiseThreshold(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296 - 0.5;
}

// 调色板内相邻两色的平均距离（加权 3R²+6G²+B²），
// 作为有序/噪声抖动的阈值幅度，换任何 16 色都能自适应，无需魔数
function computeDitherSpread(rgbPalette) {
  if (!rgbPalette || rgbPalette.length < 2) return 64;
  let total = 0;
  for (let i = 0; i < rgbPalette.length; i++) {
    const a = rgbPalette[i];
    let best = Infinity;
    for (let j = 0; j < rgbPalette.length; j++) {
      if (i === j) continue;
      const b = rgbPalette[j];
      const dr = a[0] - b[0];
      const dg = a[1] - b[1];
      const db = a[2] - b[2];
      const d = (3 * dr * dr + 6 * dg * dg + db * db) / 10;
      if (d < best) best = d;
    }
    total += Math.sqrt(best);
  }
  return total / rgbPalette.length;
}

function applyOrderedDither(data, w, h, labPalette, mode, spread, strength) {
  const scale = spread * strength;
  const matrix = ORDERED_MATRICES[mode];
  const n = matrix ? matrix.length : 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let threshold = 0;
      if (mode === 'bluenoise') {
        threshold = blueNoiseThreshold(x, y) * scale;
      } else if (mode === 'whitenoise') {
        threshold = whiteNoiseThreshold(x, y) * scale;
      } else if (matrix) {
        threshold = matrix[y % n][x % n] * scale;
      }

      const rgb = findNearestColorOklab(
        data[i] + threshold,
        data[i + 1] + threshold,
        data[i + 2] + threshold,
        labPalette
      );
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
}

function applyErrorDiffusion(data, w, h, labPalette, kernel, strength) {
  // 浮点误差缓冲：保留小数，避免反复截断把误差抹平
  const work = new Float32Array(w * h * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    work[j] = data[i];
    work[j + 1] = data[i + 1];
    work[j + 2] = data[i + 2];
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 3;
      const oldR = work[idx];
      const oldG = work[idx + 1];
      const oldB = work[idx + 2];

      const rgb = findNearestColorOklab(oldR, oldG, oldB, labPalette);

      const outIdx = (y * w + x) * 4;
      data[outIdx] = rgb[0];
      data[outIdx + 1] = rgb[1];
      data[outIdx + 2] = rgb[2];
      data[outIdx + 3] = 255;

      const er = (oldR - rgb[0]) * strength;
      const eg = (oldG - rgb[1]) * strength;
      const eb = (oldB - rgb[2]) * strength;

      for (let k = 0; k < kernel.length; k++) {
        const nx = x + kernel[k][0];
        const ny = y + kernel[k][1];
        if (nx < 0 || nx >= w || ny >= h) continue;
        const nIdx = (ny * w + nx) * 3;
        const weight = kernel[k][2];
        work[nIdx] += er * weight;
        work[nIdx + 1] += eg * weight;
        work[nIdx + 2] += eb * weight;
      }
    }
  }
}

const outputCanvas = document.getElementById('outputCanvas');
const ctx = outputCanvas.getContext('2d', { willReadFrequently: true });
const bufferCanvas = document.createElement('canvas');
const bufferCtx = bufferCanvas.getContext('2d', { willReadFrequently: true });
const areaCanvasA = document.createElement('canvas');
const areaCanvasB = document.createElement('canvas');

const supportsCanvasFilter = (function () {
  try {
    if (!('filter' in bufferCtx)) return false;
    bufferCtx.filter = 'blur(1px)';
    const supported = bufferCtx.filter !== 'none';
    bufferCtx.filter = 'none';
    return supported;
  } catch (err) {
    return false;
  }
})();

const supportsColorInput = (function () {
  const probe = document.createElement('input');
  probe.type = 'color';
  return probe.type === 'color';
})();

const isIOS = (function () {
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ 桌面版 UA
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
})();

let sourceImage = null;
let activePalette = PRESET_PALETTES.adv_warm.map(c => [...c]);
let editingSwatchIndex = null;
let lastNonCustomMode = 'adaptive';
let cropRegion = null;
let cropDraft = null;
let cropDrag = null;
let previousBodyOverflow = '';
let savePreviousBodyOverflow = '';
let saveOpenBlobUrl = null;

const els = {
  uploadZone: document.getElementById('uploadZone'),
  fileInput: document.getElementById('fileInput'),
  resolutionSelect: document.getElementById('resolutionSelect'),
  fitModeSelect: document.getElementById('fitModeSelect'),
  scaleModeSelect: document.getElementById('scaleModeSelect'),
  crtAspectToggle: document.getElementById('crtAspectToggle'),
  scanlineToggle: document.getElementById('scanlineToggle'),
  paletteSelect: document.getElementById('paletteSelect'),
  ditherSelect: document.getElementById('ditherSelect'),
  ditherStrength: document.getElementById('ditherStrength'),
  ditherStrengthVal: document.getElementById('ditherStrengthVal'),
  preBlur: document.getElementById('preBlur'),
  preBlurVal: document.getElementById('preBlurVal'),
  paletteGrid: document.getElementById('paletteGrid'),
  editingSwatchInfo: document.getElementById('editingSwatchInfo'),
  paletteStatusHint: document.getElementById('paletteStatusHint'),
  resetPaletteBtn: document.getElementById('resetPaletteBtn'),
  colorPickerInput: document.getElementById('colorPickerInput'),
  advBoxToggle: document.getElementById('advBoxToggle'),
  advFields: document.getElementById('advFields'),
  advThemeSelect: document.getElementById('advThemeSelect'),
  advSpeakerInput: document.getElementById('advSpeakerInput'),
  advTextInput: document.getElementById('advTextInput'),
  exportBtn: document.getElementById('exportBtn'),
  exportScaleSelect: document.getElementById('exportScaleSelect'),
  exportFormatSelect: document.getElementById('exportFormatSelect'),
  jpgQualityRow: document.getElementById('jpgQualityRow'),
  jpgQuality: document.getElementById('jpgQuality'),
  jpgQualityVal: document.getElementById('jpgQualityVal'),
  exportHint: document.getElementById('exportHint'),
  compareOriginalToggle: document.getElementById('compareOriginalToggle'),
  scanlineOverlay: document.getElementById('scanlineOverlay'),
  statusBadge: document.getElementById('statusBadge'),
  imageInfoText: document.getElementById('imageInfoText'),
  cropInfo: document.getElementById('cropInfo'),
  openCropBtn: document.getElementById('openCropBtn'),
  clearCropBtn: document.getElementById('clearCropBtn'),
  cropModal: document.getElementById('cropModal'),
  cropSourceImg: document.getElementById('cropSourceImg'),
  cropImageWrap: document.getElementById('cropImageWrap'),
  cropSelection: document.getElementById('cropSelection'),
  cropSizeLabel: document.getElementById('cropSizeLabel'),
  cropShadeTop: document.getElementById('cropShadeTop'),
  cropShadeRight: document.getElementById('cropShadeRight'),
  cropShadeBottom: document.getElementById('cropShadeBottom'),
  cropShadeLeft: document.getElementById('cropShadeLeft'),
  cropResetBtn: document.getElementById('cropResetBtn'),
  cropCancelBtn: document.getElementById('cropCancelBtn'),
  cropApplyBtn: document.getElementById('cropApplyBtn'),
  saveModal: document.getElementById('saveModal'),
  savePreviewImg: document.getElementById('savePreviewImg'),
  saveFileName: document.getElementById('saveFileName'),
  saveOpenLink: document.getElementById('saveOpenLink'),
  saveCloseBtn: document.getElementById('saveCloseBtn')
};

function setClass(el, name, on) {
  if (on) {
    el.classList.add(name);
  } else {
    el.classList.remove(name);
  }
}

// 连续拖动时限制重绘频率：首次立即渲染，结束后补一次最终状态
function createThrottledRender(wait) {
  let timer = null;
  let pending = false;

  function invoke() {
    render();
    timer = window.setTimeout(function () {
      timer = null;
      if (pending) {
        pending = false;
        invoke();
      }
    }, wait);
  }

  return function () {
    if (timer !== null) {
      pending = true;
      return;
    }
    invoke();
  };
}

const renderPaletteThrottled = createThrottledRender(100);
const renderDitherThrottled = createThrottledRender(100);

// ==========================================
// 3.5 大图取景范围（Crop region）
// ==========================================
function getTargetRatio() {
  const size = els.resolutionSelect.value.split('x');
  const w = Number(size[0]);
  const h = Number(size[1]);
  return h > 0 ? w / h : 1.6;
}

function getImageSize() {
  if (!sourceImage) return { w: 0, h: 0 };
  return {
    w: sourceImage.naturalWidth || sourceImage.width,
    h: sourceImage.naturalHeight || sourceImage.height
  };
}

function fitRegionToAspect(region, ratio, imgW, imgH) {
  let w = Math.max(1, region.w);
  let h = Math.max(1, region.h);

  if (w / h < ratio) {
    h = w / ratio;
  } else {
    w = h * ratio;
  }

  if (w > imgW) {
    w = imgW;
    h = w / ratio;
  }
  if (h > imgH) {
    h = imgH;
    w = h * ratio;
  }

  w = Math.max(1, w);
  h = Math.max(1, h);

  const cx = region.x + region.w / 2;
  const cy = region.y + region.h / 2;
  let x = cx - w / 2;
  let y = cy - h / 2;
  x = Math.max(0, Math.min(imgW - w, x));
  y = Math.max(0, Math.min(imgH - h, y));

  return { x: x, y: y, w: w, h: h };
}

function defaultCropRegion(ratio, imgW, imgH) {
  let w = imgW;
  let h = w / ratio;
  if (h > imgH) {
    h = imgH;
    w = h * ratio;
  }
  return {
    x: (imgW - w) / 2,
    y: (imgH - h) / 2,
    w: w,
    h: h
  };
}

function getSourceRect() {
  const size = getImageSize();
  if (!size.w || !size.h) return { x: 0, y: 0, w: 0, h: 0 };
  if (!cropRegion) return { x: 0, y: 0, w: size.w, h: size.h };

  const x = Math.max(0, Math.min(size.w - 1, cropRegion.x));
  const y = Math.max(0, Math.min(size.h - 1, cropRegion.y));
  const w = Math.max(1, Math.min(size.w - x, cropRegion.w));
  const h = Math.max(1, Math.min(size.h - y, cropRegion.h));
  return { x: x, y: y, w: w, h: h };
}

function updateCropUI() {
  const hasSource = !!sourceImage;
  els.openCropBtn.disabled = !hasSource;
  els.clearCropBtn.disabled = !(hasSource && cropRegion);

  if (hasSource && cropRegion) {
    els.cropInfo.textContent =
      Math.round(cropRegion.w) + '×' + Math.round(cropRegion.h) +
      ' @ ' + Math.round(cropRegion.x) + ',' + Math.round(cropRegion.y);
  } else {
    els.cropInfo.textContent = '整图';
  }
}

function setShadeRect(el, x, y, w, h) {
  const style = el.style;
  style.left = x + 'px';
  style.top = y + 'px';
  style.width = Math.max(0, w) + 'px';
  style.height = Math.max(0, h) + 'px';
}

function updateCropOverlay() {
  if (!cropDraft || !els.cropSourceImg.naturalWidth) return;

  const img = els.cropSourceImg;
  const rect = img.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const scaleX = rect.width / img.naturalWidth;
  const scaleY = rect.height / img.naturalHeight;
  const left = cropDraft.x * scaleX;
  const top = cropDraft.y * scaleY;
  const width = cropDraft.w * scaleX;
  const height = cropDraft.h * scaleY;

  const selStyle = els.cropSelection.style;
  selStyle.left = left + 'px';
  selStyle.top = top + 'px';
  selStyle.width = width + 'px';
  selStyle.height = height + 'px';

  const wrapRect = els.cropImageWrap.getBoundingClientRect();
  setShadeRect(els.cropShadeTop, 0, 0, wrapRect.width, top);
  setShadeRect(els.cropShadeBottom, 0, top + height, wrapRect.width, wrapRect.height - top - height);
  setShadeRect(els.cropShadeLeft, 0, top, left, height);
  setShadeRect(els.cropShadeRight, left + width, top, wrapRect.width - left - width, height);

  els.cropSizeLabel.textContent =
    Math.round(cropDraft.w) + '×' + Math.round(cropDraft.h) +
    ' @ ' + Math.round(cropDraft.x) + ',' + Math.round(cropDraft.y);
}

function openCropDialog() {
  if (!sourceImage) return;

  const size = getImageSize();
  const ratio = getTargetRatio();
  cropDraft = cropRegion
    ? fitRegionToAspect(cropRegion, ratio, size.w, size.h)
    : defaultCropRegion(ratio, size.w, size.h);
  cropDrag = null;

  const modalImg = els.cropSourceImg;
  modalImg.onload = function () {
    updateCropOverlay();
  };
  modalImg.src = sourceImage.src;

  setClass(els.cropModal, 'open', true);
  previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(updateCropOverlay);

  // 缓存命中时 onload 可能不再触发，直接刷新一次
  if (modalImg.complete && modalImg.naturalWidth) {
    updateCropOverlay();
  }
}

function closeCropDialog(apply) {
  if (apply && cropDraft) {
    const imgSize = getImageSize();
    let x = Math.round(cropDraft.x);
    let y = Math.round(cropDraft.y);
    let w = Math.round(cropDraft.w);
    let h = Math.round(cropDraft.h);

    x = Math.max(0, Math.min(imgSize.w - 1, x));
    y = Math.max(0, Math.min(imgSize.h - 1, y));
    w = Math.max(1, Math.min(imgSize.w - x, w));
    h = Math.max(1, Math.min(imgSize.h - y, h));

    cropRegion = { x: x, y: y, w: w, h: h };
  }

  cropDrag = null;
  cropDraft = null;
  setClass(els.cropModal, 'open', false);
  document.body.style.overflow = previousBodyOverflow;
  updateCropUI();

  if (apply) render();
}

function resetCropDraft() {
  const size = getImageSize();
  if (!size.w || !size.h) return;
  cropDraft = defaultCropRegion(getTargetRatio(), size.w, size.h);
  updateCropOverlay();
}

function getEventPoint(e) {
  if (e.touches && e.touches.length) {
    return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  if (e.changedTouches && e.changedTouches.length) {
    return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  }
  if (typeof e.clientX === 'number') {
    return { x: e.clientX, y: e.clientY };
  }
  return null;
}

function beginCropDrag(clientX, clientY, handle) {
  if (!cropDraft) return;

  const size = getImageSize();
  const ratio = getTargetRatio();
  const start = {
    x: cropDraft.x,
    y: cropDraft.y,
    w: cropDraft.w,
    h: cropDraft.h
  };

  if (!handle) {
    cropDrag = {
      mode: 'move',
      startX: clientX,
      startY: clientY,
      startRect: start,
      size: size
    };
    return;
  }

  let anchorX, anchorY, maxW;
  if (handle === 'se') {
    anchorX = start.x;
    anchorY = start.y;
    maxW = Math.min(size.w - anchorX, (size.h - anchorY) * ratio);
  } else if (handle === 'nw') {
    anchorX = start.x + start.w;
    anchorY = start.y + start.h;
    maxW = Math.min(anchorX, anchorY * ratio);
  } else if (handle === 'ne') {
    anchorX = start.x;
    anchorY = start.y + start.h;
    maxW = Math.min(size.w - anchorX, anchorY * ratio);
  } else {
    anchorX = start.x + start.w;
    anchorY = start.y;
    maxW = Math.min(anchorX, (size.h - anchorY) * ratio);
  }

  const imgRect = els.cropSourceImg.getBoundingClientRect();
  const scaleX = imgRect.width / (els.cropSourceImg.naturalWidth || 1);
  const scaleY = imgRect.height / (els.cropSourceImg.naturalHeight || 1);

  cropDrag = {
    mode: 'resize',
    handle: handle,
    startX: clientX,
    startY: clientY,
    startRect: start,
    anchorX: anchorX,
    anchorY: anchorY,
    anchorClientX: imgRect.left + anchorX * scaleX,
    anchorClientY: imgRect.top + anchorY * scaleY,
    maxW: Math.max(1, maxW),
    ratio: ratio,
    scaleX: scaleX || 1,
    scaleY: scaleY || 1
  };
}

function moveCropDrag(clientX, clientY) {
  if (!cropDrag || !cropDraft) return;

  if (cropDrag.mode === 'move') {
    const start = cropDrag.startRect;
    const imgRect = els.cropSourceImg.getBoundingClientRect();
    const scaleX = imgRect.width / (els.cropSourceImg.naturalWidth || 1);
    const scaleY = imgRect.height / (els.cropSourceImg.naturalHeight || 1);
    const dx = (clientX - cropDrag.startX) / (scaleX || 1);
    const dy = (clientY - cropDrag.startY) / (scaleY || 1);
    const maxX = Math.max(0, cropDrag.size.w - start.w);
    const maxY = Math.max(0, cropDrag.size.h - start.h);
    cropDraft = {
      x: Math.max(0, Math.min(maxX, start.x + dx)),
      y: Math.max(0, Math.min(maxY, start.y + dy)),
      w: start.w,
      h: start.h
    };
  } else {
    const wFromX = Math.abs(clientX - cropDrag.anchorClientX) / (cropDrag.scaleX || 1);
    const wFromY = Math.abs(clientY - cropDrag.anchorClientY) / (cropDrag.scaleY || 1) * cropDrag.ratio;
    const maxW = cropDrag.maxW;
    const minW = Math.min(32, maxW);
    const w = Math.max(minW, Math.min(maxW, Math.max(wFromX, wFromY)));
    const h = w / cropDrag.ratio;

    let x = cropDrag.anchorX;
    let y = cropDrag.anchorY;
    if (cropDrag.handle === 'nw') {
      x = cropDrag.anchorX - w;
      y = cropDrag.anchorY - h;
    } else if (cropDrag.handle === 'ne') {
      y = cropDrag.anchorY - h;
    } else if (cropDrag.handle === 'sw') {
      x = cropDrag.anchorX - w;
    }

    cropDraft = { x: x, y: y, w: w, h: h };
  }

  updateCropOverlay();
}

function endCropDrag() {
  cropDrag = null;
}

// ==========================================
// 4. 复古 ADV 半透明网点对话框绘制（画入像素画布）
// ==========================================
function drawRetroAdvDialogueBox(targetCtx, w, h, theme, speaker, text) {
  const boxMarginX = Math.max(12, Math.round(w * 0.04));
  const boxHeight = Math.max(68, Math.round(h * 0.23));
  const boxY = h - boxHeight - Math.max(10, Math.round(h * 0.03));
  const boxW = w - boxMarginX * 2;

  const isPlum = theme === 'plum';
  const fillBase = isPlum ? [36, 14, 54] : [10, 22, 58];
  const borderOuter = isPlum ? '#E0A8FF' : '#9ED8FF';
  const borderInner = isPlum ? '#7A42A8' : '#3B6CB8';
  const speakerBg = isPlum ? '#240B38' : '#081438';
  const speakerColor = '#FFE28A';
  const textColor = '#F4F8FF';

  // 1. 棋盘格网点模拟老式 ADV 半透明底色
  for (let py = boxY; py < boxY + boxHeight; py++) {
    for (let px = boxMarginX; px < boxMarginX + boxW; px++) {
      if (((px + py) & 1) === 0) {
        targetCtx.fillStyle = `rgb(${fillBase[0]}, ${fillBase[1]}, ${fillBase[2]})`;
        targetCtx.fillRect(px, py, 1, 1);
      }
    }
  }

  // 2. 双线像素边框
  targetCtx.strokeStyle = borderOuter;
  targetCtx.lineWidth = 2;
  targetCtx.strokeRect(boxMarginX + 1, boxY + 1, boxW - 2, boxHeight - 2);

  targetCtx.strokeStyle = borderInner;
  targetCtx.lineWidth = 1;
  targetCtx.strokeRect(boxMarginX + 4, boxY + 4, boxW - 8, boxHeight - 8);

  // 3. 角色名牌框
  const cleanSpeaker = (speaker || '').trim();
  let textStartY = boxY + 24;
  if (cleanSpeaker) {
    const tagW = Math.min(boxW - 24, Math.max(92, cleanSpeaker.length * 10 + 20));
    const tagH = 20;
    const tagX = boxMarginX + 12;
    const tagY = boxY - 9;

    targetCtx.fillStyle = speakerBg;
    targetCtx.fillRect(tagX, tagY, tagW, tagH);
    targetCtx.strokeStyle = borderOuter;
    targetCtx.lineWidth = 1;
    targetCtx.strokeRect(tagX, tagY, tagW, tagH);

    targetCtx.fillStyle = speakerColor;
    targetCtx.font = 'bold 12px "MS Gothic", "Consolas", monospace';
    targetCtx.textBaseline = 'middle';
    targetCtx.fillText(cleanSpeaker, tagX + 8, tagY + tagH / 2 + 1);
    textStartY = boxY + 28;
  }

  // 4. 台词文本与闪烁提示三角
  const cleanText = (text || '').trim();
  if (cleanText) {
    targetCtx.fillStyle = '#050711';
    targetCtx.font = '13px "MS Gothic", "Consolas", monospace';
    targetCtx.textBaseline = 'top';
    const maxTextW = boxW - 32;
    const tx = boxMarginX + 16;

    // 简单换行支持
    let line = '';
    let ly = textStartY;
    for (const ch of cleanText) {
      const testLine = line + ch;
      if (targetCtx.measureText(testLine).width > maxTextW && line.length > 0) {
        targetCtx.fillStyle = '#050711';
        targetCtx.fillText(line, tx + 1, ly + 1);
        targetCtx.fillStyle = textColor;
        targetCtx.fillText(line, tx, ly);
        line = ch;
        ly += 18;
        if (ly > boxY + boxHeight - 22) break;
      } else {
        line = testLine;
      }
    }
    if (line && ly <= boxY + boxHeight - 22) {
      targetCtx.fillStyle = '#050711';
      targetCtx.fillText(line, tx + 1, ly + 1);
      targetCtx.fillStyle = textColor;
      targetCtx.fillText(line, tx, ly);
    }
  }

  // 右下角等待翻页小三角
  const triX = boxMarginX + boxW - 18;
  const triY = boxY + boxHeight - 14;
  targetCtx.fillStyle = speakerColor;
  targetCtx.beginPath();
  targetCtx.moveTo(triX, triY);
  targetCtx.lineTo(triX + 8, triY);
  targetCtx.lineTo(triX + 4, triY + 6);
  targetCtx.closePath();
  targetCtx.fill();
}

// ==========================================
// 5. 调色板 UI 与点击手动改色
// ==========================================
function updatePaletteUI(palette) {
  els.paletteGrid.innerHTML = '';
  palette.forEach((rgb, idx) => {
    const hex = rgbToHex(rgb);
    const div = document.createElement('div');
    div.className = 'swatch';
    div.style.backgroundColor = hex;
    div.title = `#${idx + 1} ${hex} (点击修改并对齐 4096 色)`;
    div.addEventListener('click', function () {
      editingSwatchIndex = idx;
      els.editingSwatchInfo.textContent = `SLOT #${idx + 1} ${hex}`;
      if (supportsColorInput) {
        els.colorPickerInput.value = hex;
        els.colorPickerInput.click();
      } else {
        const picked = window.prompt('输入十六进制颜色 (#RRGGBB 或 #RGB)', hex);
        if (picked !== null) applySwatchColor(picked);
      }
    });
    els.paletteGrid.appendChild(div);
  });
}

function applySwatchColor(value) {
  if (editingSwatchIndex === null) return;
  const hex = normalizeHex(value);
  if (!hex) return;

  const quantized = hexToRgbQuantized(hex);
  activePalette[editingSwatchIndex] = quantized;

  // 切换到自定义色板模式
  const customOpt = els.paletteSelect.querySelector('option[value="custom"]');
  customOpt.disabled = false;
  els.paletteSelect.value = 'custom';
  els.editingSwatchInfo.textContent = `SLOT #${editingSwatchIndex + 1} ${rgbToHex(quantized)}`;
  els.paletteStatusHint.textContent = `已修改 #${editingSwatchIndex + 1} → ${rgbToHex(quantized)} (4096色对齐)`;
  renderPaletteThrottled();
}

els.colorPickerInput.addEventListener('input', function (e) {
  applySwatchColor(e.target.value);
});

els.resetPaletteBtn.addEventListener('click', () => {
  const targetMode = els.paletteSelect.value === 'custom' ? lastNonCustomMode : els.paletteSelect.value;
  els.paletteSelect.value = targetMode;
  els.paletteStatusHint.textContent = '已重置调色板';
  render();
});

// ==========================================
// 6. 主渲染流水线
// ==========================================
function createDemoImage() {
  const demo = document.createElement('canvas');
  demo.width = 640;
  demo.height = 400;
  const dctx = demo.getContext('2d');

  const sky = dctx.createLinearGradient(0, 0, 0, 270);
  sky.addColorStop(0, '#161b3a');
  sky.addColorStop(0.45, '#593366');
  sky.addColorStop(0.8, '#cc6b66');
  sky.addColorStop(1, '#ffcf87');
  dctx.fillStyle = sky;
  dctx.fillRect(0, 0, 640, 270);

  const sun = dctx.createRadialGradient(320, 215, 10, 320, 215, 85);
  sun.addColorStop(0, '#fff7d6');
  sun.addColorStop(0.6, '#ffbe6b');
  sun.addColorStop(1, 'rgba(255, 140, 90, 0)');
  dctx.fillStyle = sun;
  dctx.beginPath();
  dctx.arc(320, 215, 85, 0, Math.PI * 2);
  dctx.fill();

  const sea = dctx.createLinearGradient(0, 270, 0, 400);
  sea.addColorStop(0, '#3a2d5c');
  sea.addColorStop(1, '#0e1326');
  dctx.fillStyle = sea;
  dctx.fillRect(0, 270, 640, 130);

  dctx.fillStyle = '#18142b';
  dctx.beginPath();
  dctx.moveTo(0, 270);
  dctx.lineTo(0, 225);
  dctx.lineTo(130, 250);
  dctx.lineTo(240, 210);
  dctx.lineTo(390, 255);
  dctx.lineTo(520, 200);
  dctx.lineTo(640, 235);
  dctx.lineTo(640, 270);
  dctx.closePath();
  dctx.fill();

  const img = new Image();
  img.onload = () => {
    sourceImage = img;
    cropRegion = null;
    updateCropUI();
    render();
  };
  img.src = demo.toDataURL();
}

// ------------------------------------------
// 缩放算法（Smooth / Area / Nearest）
// ------------------------------------------
function drawAreaScaled(targetCtx, img, sx, sy, sw, sh, dx, dy, dw, dh) {
  let curW = Math.max(1, Math.round(sw));
  let curH = Math.max(1, Math.round(sh));
  let source = img;
  let sourceX = sx;
  let sourceY = sy;
  let sourceW = sw;
  let sourceH = sh;
  let toA = true;
  let steps = 0;

  // 逐级折半缩小，逼近面积平均，避免一次性大幅缩小产生摩尔纹
  while ((curW > dw * 2 || curH > dh * 2) && steps < 8) {
    const nextW = Math.max(Math.min(curW, dw), Math.round(curW / 2));
    const nextH = Math.max(Math.min(curH, dh), Math.round(curH / 2));
    const target = toA ? areaCanvasA : areaCanvasB;

    target.width = nextW;
    target.height = nextH;
    const tctx = target.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.mozImageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in tctx) tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(source, sourceX, sourceY, sourceW, sourceH, 0, 0, nextW, nextH);

    source = target;
    sourceX = 0;
    sourceY = 0;
    sourceW = nextW;
    sourceH = nextH;
    curW = nextW;
    curH = nextH;
    toA = !toA;
    steps++;
  }

  targetCtx.drawImage(source, sourceX, sourceY, sourceW, sourceH, dx, dy, dw, dh);
}

function drawScaledImage(targetCtx, img, sx, sy, sw, sh, dx, dy, dw, dh) {
  const mode = els.scaleModeSelect.value;
  const smooth = mode !== 'nearest';

  targetCtx.imageSmoothingEnabled = smooth;
  targetCtx.mozImageSmoothingEnabled = smooth;
  if ('imageSmoothingQuality' in targetCtx) {
    targetCtx.imageSmoothingQuality = mode === 'area' ? 'high' : 'low';
  }

  if (mode === 'area' && (sw > dw * 1.5 || sh > dh * 1.5)) {
    drawAreaScaled(targetCtx, img, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }

  targetCtx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function render() {
  if (!sourceImage) return;

  const [targetW, targetH] = els.resolutionSelect.value.split('x').map(Number);
  outputCanvas.width = targetW;
  outputCanvas.height = targetH;
  bufferCanvas.width = targetW;
  bufferCanvas.height = targetH;

  els.statusBadge.textContent = `GDC ${targetW}×${targetH} // OKLAB 16-COLOR`;

  // 1. 缩放与裁切
  bufferCtx.fillStyle = '#000000';
  bufferCtx.fillRect(0, 0, targetW, targetH);

  const blurPx = Number(els.preBlur.value);
  if (supportsCanvasFilter) {
    bufferCtx.filter = blurPx > 0 ? `blur(${blurPx * 0.6}px)` : 'none';
  }

  const srcRect = getSourceRect();
  const sw = srcRect.w;
  const sh = srcRect.h;
  const fit = els.fitModeSelect.value;

  if (fit === 'stretch') {
    drawScaledImage(bufferCtx, sourceImage, srcRect.x, srcRect.y, srcRect.w, srcRect.h, 0, 0, targetW, targetH);
  } else if (fit === 'contain') {
    const scale = Math.min(targetW / sw, targetH / sh);
    const dw = Math.round(sw * scale);
    const dh = Math.round(sh * scale);
    const dx = Math.floor((targetW - dw) / 2);
    const dy = Math.floor((targetH - dh) / 2);
    drawScaledImage(bufferCtx, sourceImage, srcRect.x, srcRect.y, srcRect.w, srcRect.h, dx, dy, dw, dh);
  } else {
    const scale = Math.max(targetW / sw, targetH / sh);
    const dw = Math.round(sw * scale);
    const dh = Math.round(sh * scale);
    const dx = Math.floor((targetW - dw) / 2);
    const dy = Math.floor((targetH - dh) / 2);
    drawScaledImage(bufferCtx, sourceImage, srcRect.x, srcRect.y, srcRect.w, srcRect.h, dx, dy, dw, dh);
  }
  if (supportsCanvasFilter) bufferCtx.filter = 'none';

  const imgData = bufferCtx.getImageData(0, 0, targetW, targetH);
  if (blurPx > 0 && !supportsCanvasFilter) {
    boxBlurImageData(imgData, Math.max(1, Math.round(blurPx * 0.7)));
  }

  if (els.compareOriginalToggle.checked) {
    ctx.putImageData(imgData, 0, 0);
    if (els.advBoxToggle.checked) {
      drawRetroAdvDialogueBox(
        ctx, targetW, targetH,
        els.advThemeSelect.value,
        els.advSpeakerInput.value,
        els.advTextInput.value
      );
    }
    return;
  }

  // 2. 调色板选择
  const palMode = els.paletteSelect.value;
  if (palMode !== 'custom') {
    lastNonCustomMode = palMode;
    if (palMode === 'adaptive') {
      activePalette = extractAdaptivePalette16(imgData);
    } else {
      activePalette = PRESET_PALETTES[palMode].map(c => [...c]);
    }
  }
  updatePaletteUI(activePalette);

  const labPalette = buildOklabPalette(activePalette);

  // 3. OKLab 色彩匹配 + 抖动
  const ditherMode = els.ditherSelect.value;
  const strength = Number(els.ditherStrength.value) / 100;
  const data = imgData.data;

  const kernel = ERROR_DIFFUSION_KERNELS[ditherMode];
  if (kernel) {
    applyErrorDiffusion(data, targetW, targetH, labPalette, kernel, strength);
  } else {
    const spread = computeDitherSpread(activePalette);
    applyOrderedDither(data, targetW, targetH, labPalette, ditherMode, spread, strength);
  }

  ctx.putImageData(imgData, 0, 0);

  // 4. 可选 ADV 对话框叠加
  if (els.advBoxToggle.checked) {
    drawRetroAdvDialogueBox(
      ctx, targetW, targetH,
      els.advThemeSelect.value,
      els.advSpeakerInput.value,
      els.advTextInput.value
    );
  }
}

// ==========================================
// 7. 事件监听与导出
// ==========================================
function handleFile(file) {
  if (!file || file.type.indexOf('image/') !== 0) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      sourceImage = img;
      cropRegion = null;
      els.imageInfoText.textContent = `已加载: ${file.name} (${img.width}×${img.height})`;
      updateCropUI();
      render();
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

els.uploadZone.addEventListener('click', () => els.fileInput.click());
els.fileInput.addEventListener('change', (e) => handleFile(e.target.files[0]));

els.uploadZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  els.uploadZone.classList.add('dragover');
});
els.uploadZone.addEventListener('dragleave', () => {
  els.uploadZone.classList.remove('dragover');
});
els.uploadZone.addEventListener('drop', (e) => {
  e.preventDefault();
  els.uploadZone.classList.remove('dragover');
  handleFile(e.dataTransfer.files[0]);
});

[
  els.fitModeSelect,
  els.scaleModeSelect,
  els.paletteSelect,
  els.ditherSelect,
  els.compareOriginalToggle,
  els.advThemeSelect
].forEach(el => el.addEventListener('change', render));

els.resolutionSelect.addEventListener('change', () => {
  if (cropRegion) {
    const size = getImageSize();
    if (size.w && size.h) {
      cropRegion = fitRegionToAspect(cropRegion, getTargetRatio(), size.w, size.h);
    }
  }
  updateCropUI();
  updateExportUI();
  render();
});

[els.advSpeakerInput, els.advTextInput].forEach(el => {
  el.addEventListener('input', render);
});

els.advBoxToggle.addEventListener('change', () => {
  setClass(els.advFields, 'visible', els.advBoxToggle.checked);
  render();
});

els.ditherStrength.addEventListener('input', () => {
  els.ditherStrengthVal.textContent = `${els.ditherStrength.value}%`;
  renderDitherThrottled();
});

els.preBlur.addEventListener('input', () => {
  els.preBlurVal.textContent = els.preBlur.value;
  render();
});

els.crtAspectToggle.addEventListener('change', () => {
  setClass(outputCanvas, 'crt-aspect', els.crtAspectToggle.checked);
});

els.scanlineToggle.addEventListener('change', () => {
  setClass(els.scanlineOverlay, 'active', els.scanlineToggle.checked);
});

function onCropSelectStart(e) {
  if (!cropDraft) return;
  const handle = e.target && e.target.getAttribute
    ? e.target.getAttribute('data-handle')
    : null;
  const point = getEventPoint(e);
  if (!point) return;
  e.preventDefault();
  beginCropDrag(point.x, point.y, handle);
}

els.openCropBtn.addEventListener('click', openCropDialog);
els.clearCropBtn.addEventListener('click', () => {
  cropRegion = null;
  updateCropUI();
  render();
});
els.cropResetBtn.addEventListener('click', resetCropDraft);
els.cropCancelBtn.addEventListener('click', () => closeCropDialog(false));
els.cropApplyBtn.addEventListener('click', () => closeCropDialog(true));

els.cropSelection.addEventListener('mousedown', onCropSelectStart);
els.cropSelection.addEventListener('touchstart', onCropSelectStart, false);

document.addEventListener('mousemove', (e) => {
  if (!cropDrag) return;
  const point = getEventPoint(e);
  if (point) {
    moveCropDrag(point.x, point.y);
    e.preventDefault();
  }
});
document.addEventListener('mouseup', endCropDrag);

els.cropSelection.addEventListener('touchmove', (e) => {
  if (!cropDrag) return;
  const point = getEventPoint(e);
  if (point) {
    moveCropDrag(point.x, point.y);
    e.preventDefault();
  }
}, false);
document.addEventListener('touchend', endCropDrag, false);
document.addEventListener('touchcancel', endCropDrag, false);

window.addEventListener('resize', () => {
  if (els.cropModal.classList.contains('open')) {
    requestAnimationFrame(updateCropOverlay);
  }
});

document.addEventListener('keydown', (e) => {
  if (!(e.key === 'Escape' || e.keyCode === 27)) return;
  if (els.saveModal.classList.contains('open')) {
    closeSaveOverlay();
    return;
  }
  if (els.cropModal.classList.contains('open')) {
    closeCropDialog(false);
  }
});

function dataUrlToBlob(dataUrl) {
  const commaIndex = dataUrl.indexOf(',');
  const meta = dataUrl.substring(0, commaIndex);
  const base64 = dataUrl.substring(commaIndex + 1);
  const mimeMatch = /data:([^;]+)/.exec(meta);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function showSaveOverlay(dataUrl, fileName) {
  if (saveOpenBlobUrl) {
    URL.revokeObjectURL(saveOpenBlobUrl);
    saveOpenBlobUrl = null;
  }

  // iOS 会阻止 data: URL 的新标签页导航，改用 blob: URL
  try {
    saveOpenBlobUrl = URL.createObjectURL(dataUrlToBlob(dataUrl));
  } catch (err) {
    saveOpenBlobUrl = null;
  }

  els.savePreviewImg.src = dataUrl;
  els.saveFileName.textContent = fileName;
  els.saveOpenLink.href = saveOpenBlobUrl || dataUrl;
  setClass(els.saveModal, 'open', true);
  savePreviousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
}

function closeSaveOverlay() {
  setClass(els.saveModal, 'open', false);
  els.savePreviewImg.removeAttribute('src');
  els.saveOpenLink.href = '#';

  if (saveOpenBlobUrl) {
    const blobUrl = saveOpenBlobUrl;
    saveOpenBlobUrl = null;
    // 延迟释放，避免新标签页尚未加载完成
    window.setTimeout(function () {
      URL.revokeObjectURL(blobUrl);
    }, 10000);
  }

  document.body.style.overflow = savePreviousBodyOverflow;
}

function shareImageOnIOS(dataUrl, fileName) {
  if (!navigator.share || !navigator.canShare || typeof File !== 'function') {
    return false;
  }

  let file;
  try {
    const blob = dataUrlToBlob(dataUrl);
    file = new File([blob], fileName, { type: blob.type || 'image/png' });
  } catch (err) {
    return false;
  }

  try {
    if (!navigator.canShare({ files: [file] })) return false;
  } catch (err) {
    return false;
  }

  try {
    navigator.share({ files: [file], title: 'YUME98' }).catch(function (err) {
      if (err && err.name === 'AbortError') return;
      showSaveOverlay(dataUrl, fileName);
    });
  } catch (err) {
    return false;
  }

  return true;
}

function downloadImage(dataUrl, fileName) {
  let downloadUrl = dataUrl;
  let blobUrl = null;

  try {
    if (typeof URL !== 'undefined' && URL.createObjectURL) {
      blobUrl = URL.createObjectURL(dataUrlToBlob(dataUrl));
      downloadUrl = blobUrl;
    }
  } catch (err) {
    blobUrl = null;
    downloadUrl = dataUrl;
  }

  const link = document.createElement('a');
  link.download = fileName;
  link.href = downloadUrl;
  link.style.display = 'none';
  document.body.appendChild(link);
  if (typeof link.download !== 'undefined') {
    link.click();
  } else {
    window.open(downloadUrl);
  }
  document.body.removeChild(link);

  if (blobUrl) {
    window.setTimeout(function () {
      URL.revokeObjectURL(blobUrl);
    }, 10000);
  }
}

function updateExportUI() {
  const size = els.resolutionSelect.value.split('x');
  const baseW = Number(size[0]);
  const baseH = Number(size[1]);
  const options = els.exportScaleSelect.options;

  for (let i = 0; i < options.length; i++) {
    const s = Number(options[i].value);
    options[i].textContent = s + '× (' + (baseW * s) + ' × ' + (baseH * s) + ')';
  }

  const scale = Number(els.exportScaleSelect.value);
  const isJpg = els.exportFormatSelect.value === 'jpg';
  els.jpgQualityRow.hidden = !isJpg;
  els.exportBtn.textContent = '导出 ' + scale + '× ' + (isJpg ? 'JPG' : 'PNG');
  els.exportHint.textContent =
    '输出尺寸 ' + (baseW * scale) + ' × ' + (baseH * scale) + ' · 最近邻放大';
}

function exportImage(scale, format, quality) {
  const w = outputCanvas.width * scale;
  const h = outputCanvas.height * scale;
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = w;
  exportCanvas.height = h;
  const ectx = exportCanvas.getContext('2d');
  ectx.imageSmoothingEnabled = false;
  if ('webkitImageSmoothingEnabled' in ectx) {
    ectx.webkitImageSmoothingEnabled = false;
  }

  const isJpg = format === 'jpg';
  if (isJpg) {
    // JPEG 不支持透明，先铺黑底
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, w, h);
  }
  ectx.drawImage(outputCanvas, 0, 0, w, h);

  const mime = isJpg ? 'image/jpeg' : 'image/png';
  const ext = isJpg ? 'jpg' : 'png';
  const dataUrl = exportCanvas.toDataURL(mime, isJpg ? quality : undefined);
  const fileName = `yume98_${w}x${h}_oklab16.${ext}`;

  if (isIOS) {
    // iOS Safari 不支持数据 URL 下载；优先调用分享面板“存储图像”
    if (!shareImageOnIOS(dataUrl, fileName)) {
      showSaveOverlay(dataUrl, fileName);
    }
    return;
  }

  downloadImage(dataUrl, fileName);
}

els.saveCloseBtn.addEventListener('click', closeSaveOverlay);
els.saveModal.addEventListener('click', function (e) {
  if (e.target === els.saveModal) closeSaveOverlay();
});

els.exportBtn.addEventListener('click', function () {
  const scale = Number(els.exportScaleSelect.value);
  const format = els.exportFormatSelect.value;
  const quality = Number(els.jpgQuality.value) / 100;
  exportImage(scale, format, quality);
});

els.exportScaleSelect.addEventListener('change', updateExportUI);
els.exportFormatSelect.addEventListener('change', updateExportUI);
els.jpgQuality.addEventListener('input', function () {
  els.jpgQualityVal.textContent = els.jpgQuality.value + '%';
});

updateCropUI();
updateExportUI();
createDemoImage();