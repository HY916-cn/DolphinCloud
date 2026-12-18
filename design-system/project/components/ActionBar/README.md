# ActionBar

页面操作栏：放一页最后的一到两个动作，保证手机上的主按钮整行、贴底、拇指够得到。

- 结构：`<div class="dc-actions">`，内放次按钮在前、主按钮在后：`<button class="dc-btn dc-btn-secondary">上一步</button><button class="dc-btn dc-btn-primary">确认存款</button>`。
- 手机：贴在屏幕底部，有 `TabBar` 时停在它上方（白底、上方圆角、`shadow-float`），按钮整行、上下堆叠，主按钮在上；内容短时也停在屏幕底部。
- 平板：跟在内容后面，按钮一行等分整行，主按钮在右。
- 电脑：按钮靠右，每个最小 160px，主按钮在最右。跟在居中内容后面时（如 `Result`）按钮整组居中。
- 合计：在主按钮后面放 `<div class="dc-actions-total"><span>合计存入<small>存入后余额 43 HTB</small></span><b>15<small>HTB</small></b></div>`，只在手机上显示在按钮上方，让金额和确认按钮始终在一起。
- 手机上标题行已有返回按钮时，次按钮加 `dc-hide-phone`，操作栏只留主按钮。
- 放在 `dc-content` 的最后（可在 `dc-form` 里），不要放进卡片；卡片和弹层里的按钮用 `Sheet` 或 `dc-btn-sm`。

- 两个按钮会占去太多屏幕时（后台页面），加 `is-row` 让它们在手机上并排等分，主按钮在右。
- 后台页面同样使用：手机上“发放工资”“新增商品”这类页面主操作放进操作栏，不留在标题行或筛选行里。
- 平板和电脑上主操作留在筛选行、只有手机移进操作栏时（如学生页的“导入名册”），操作栏加 `dc-only-phone`，筛选行里的同一个按钮加 `dc-hide-phone`。

使用者提供：一到两个按钮。只有一个动作时只放主按钮；不放三个及以上按钮，其余动作改为页面里的链接或 `dc-btn-ghost`。

动效：跟随页面出现，不单独移动；`dc-actions-total` 里的金额变化时加 `dc-bump`。
