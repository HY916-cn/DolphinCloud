# Slider

滑块：在一段连续的整数里拖动选一个数，如买理财时选 1～10 倍杠杆。数字少（2～4 个）用 `Segmented` 或 `ChoiceCard`，要精确输入的金额用 `Field`。

结构：

```html
<div class="dc-field dc-slider">
  <div class="dc-slider-head">
    <label class="dc-field-label" for="lev">倍数</label>
    <output class="dc-slider-value" for="lev">10 倍</output>
  </div>
  <input class="dc-slider-input" id="lev" type="range" min="1" max="10" step="1" value="10" aria-valuetext="10 倍" style="--fill:100%">
  <div class="dc-slider-scale" aria-hidden="true"><span>1</span>…<span>10</span></div>
  <span class="dc-field-hint">…</span>
</div>
```

- 用原生 `input type="range"`：拖动、点轨道、键盘（方向键一格，Home、End 到两头）都由浏览器负责，读屏读 `aria-valuetext`。
- 轨道 12px 胶囊，`cloud-200` 底，已选的一段 `dolphin`；滑块 32px 白色圆点，`dolphin` 描边，加 `shadow-card`。整个控件高 44px，点击区够大。已选的一段由使用者写 `--fill`：(值 − 最小) ÷ (最大 − 最小) × 100%。
- 名称右边 `dc-slider-value` 写当前值，大字 `dolphin-deep`，带单位，如“10 倍”；需要时可以带一句话，如“1 倍 · 不借钱”。拖动时随之变化。
- 轨道下面 `dc-slider-scale` 写刻度，每一格一个数字，和滑块的位置对齐；当前一格加 `is-current`（`ink` 加粗），其余 `ink-muted`。格数超过 12 时只写两头和中间。
- 聚焦时滑块外出现 `focus-ring`。
- 禁用时（`disabled`）轨道和滑块变 `cloud-200`，停在使用者给的值，下面的 `dc-field-hint` 写原因。

使用者提供：名称、最小值、最大值、步长、当前值、单位，以及值变化后要更新的说明（有时）。

动效：拖动时跟手，不加过渡；读屏和键盘操作同样直接到位。
