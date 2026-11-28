# QtyStepper

面额张数录入：每种面额一张卡片，柜员点加减或直接输入张数，系统算出小计，不用心算。

- 外层 `dc-denoms`（2 列网格），每种面额一张 `dc-qty` 卡片：上方 `dc-qty-head`（面额 `dc-qty-face`“10 元”、小计 `dc-qty-sum`），下方一条步进控件 `dc-qty-ctrl`：白底圆角大框里放三样：左边减按钮、中间张数输入 `dc-qty-input`、右边加按钮。两个按钮是框内独立的 40px 圆角方块，和输入区之间留 4px 空隙；点击区扩到 44px。
- 面额卡的颜色跟着业务走：在 `dc-denoms` 上加 `dc-kind-save`（存款）或 `dc-kind-withdraw`（取款），张数为 0 的卡片保持中性（白底、海豚蓝按钮）；张数大于 0 的卡片加 `is-filled`，整张换成业务色：浅底、面额数字、小计、描边和加减按钮都用对应色系，一眼看出收了哪些面额。张数为 0 时减按钮禁用。
- 张数输入用 `inputmode="numeric"`、`autocomplete="off"`（见 `Field`），数字 22px 加粗、等宽；整条控件 56px 高，按钮看起来 40×40px、圆角 `radius-sm`，与外框圆角同心；`::after` 把点击区扩到 44×44px。
- 面额顺序固定为 1、2、5、10 元，与柜台现金盒一致；所有屏幕都是 2 列。
- `dc-denoms` 不到 340px 宽时（放在 `dc-card` 里的备用金、点钞在手机上），还是同一条“减 · 张数 · 加”控件，只是收紧：卡片内边距变小，控件 48px 高，按钮看起来 36×36px，`::after` 仍把点击区扩到 44px，两位数的张数完整显示。头部放不下时小计（“应有少 2 张”）换到面额下面一行，面额和小计各自不折行。

- 商品变体 `dc-qty is-product`：录入商品件数（出入库、兑换已选商品、参数）时用。名称放 `dc-qty-name`（18px，可以是链接），独占一行并可折行；库存或小计 `dc-qty-sum` 排在下一行，靠左。短面额才用 `dc-qty-face`。

- 只读（配钞方案，见 `CounterServicePage` 的「配钞」）：卡片结构不变，`dc-qty-ctrl` 加 `is-readonly`，里面没有加减按钮和输入框，只放 `output.dc-qty-value`：张数居中（22px 加粗、等宽）加 `small`“张”，`aria-label`“10 元 2 张”。头部 `dc-qty-sum` 写储蓄盒现有张数“盒里<b>12</b>”。外层 `dc-denoms` 加 `role="group"`、`aria-label`“配钞”。张数变化时 `dc-qty-value` 加 `dc-bump`。

- 张数可能上千或为负（货币登记，每项 −100000～100000）时，`dc-denoms` 加 `is-large`：手机上每行一张面额卡，输入框放得下“−100000”。
- 有范围的数值（参数）：输入框清空或超出范围时，`dc-qty-ctrl` 和外层 `Field` 都加 `is-error`，提示改为允许的范围（“请输入 1 到 10000”），页面的保存按钮禁用。

使用者提供：面额列表、张数、小计计算和 `is-filled` 切换，以及每个按钮的 `aria-label`（“增加一张 10 元”）。合计放在 `SummaryList` 里；手机上放进 `ActionBar` 的 `dc-actions-total`。

动效：加减按钮按下变深；卡片有张数后描边变色（160ms）；小计数字变化时加 `dc-bump`；`is-error` 时控件左右轻摆一次。
