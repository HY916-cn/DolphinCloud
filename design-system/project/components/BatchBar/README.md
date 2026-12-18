# BatchBar

批量管理：列表进入“选择”后，每行前出现复选框，底部的操作条对选中的行一起操作。

- 每行 `<div class="dc-batch-row">`：`<label class="dc-check dc-batch-pick">`（名称写在 `dc-sr-only` 里）加原来的 `dc-list-link`。
- 操作条 `<div class="dc-batch-bar" role="toolbar" aria-label="批量操作">`：左边 `dc-check` 全选和“已选 3 个”，右边 `dc-batch-actions` 放 `dc-btn-secondary dc-btn-sm`。
- 操作条 sticky 贴底，手机上在 `TabBar` 上方。手机上按钮排成等宽的网格（每格至少 96px，一行两到三个），全部看得见，不横向滑动。
- 进入“选择”后，页面的 `ActionBar` 隐藏，由操作条占它的位置；退出“选择”后再出现。
- 选择只针对列表里看得到的行：搜索词或筛选变化时清空选择，加载更多时保留。
- 会影响多人的操作先经 `Sheet` 确认，用 `dc-sheet-list` 列出全部对象；结果说清多少个办成、哪些没办成以及原因。

使用者提供：已选数量、总数、全选回调、操作按钮。

动效：无。
