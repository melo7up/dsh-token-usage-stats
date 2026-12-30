/**
 * Static dashboard page for token-usage-stats. The page is deliberately
 * dependency-free: one HTML document fetches the sibling JSON endpoint and
 * renders cards, a series chart, a bucket breakdown, and a per-model table.
 *
 * @module @deepseek-ai/dsh-token-usage-stats-web/dashboard
 */

/**
 * HTML document rendered at `/token-usage-stats`.
 * @returns the complete self-contained dashboard document.
 */
export function renderUsageDashboard(): string {
  // Both tables share column widths; the model or conversation column takes the remaining space.
  const usageColumns = `<colgroup>
          <col>
          <col style="width:94px">
          <col style="width:52px">
          <col style="width:94px">
          <col style="width:106px">
          <col style="width:82px">
          <col style="width:70px">
          <col style="width:94px">
          <col style="width:80px">
        </colgroup>`
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Token 用量统计</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: #f6f7f9;
    --panel: #ffffff;
    --text: #1c2333;
    --muted: #6b7280;
    --line: #e5e7eb;
    --accent: #2563eb;
    --green: #16a34a;
    --amber: #d97706;
    --purple: #7c3aed;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #111827;
      --panel: #1f2937;
      --text: #f9fafb;
      --muted: #9ca3af;
      --line: #374151;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      overflow-x: hidden;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 18px;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
    box-sizing: border-box;
    flex-wrap: nowrap;
  }
  header h1 {
    font-size: 15px;
    font-weight: 600;
    margin: 0;
    white-space: nowrap;
    flex-shrink: 0;
    line-height: 30px;
  }
  .controls {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-left: auto;
    flex-wrap: nowrap;
    flex-shrink: 1;
  }
  .controls label {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    line-height: 30px;
  }
  select {
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--text);
    border-radius: 6px;
    height: 30px;
    padding: 0 6px;
    font: inherit;
    font-size: 12px;
    outline: none;
    box-sizing: border-box;
    cursor: pointer;
  }
  select:focus {
    border-color: var(--accent);
  }
  #model {
    max-width: 120px;
    text-overflow: ellipsis;
  }
  button {
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--text);
    border-radius: 6px;
    font: inherit;
    cursor: pointer;
  }
  @media (max-width: 680px) {
    header {
      flex-wrap: wrap;
      padding: 10px 14px;
    }
    .controls {
      flex-wrap: wrap;
      gap: 6px;
    }
    #model {
      max-width: 110px;
    }
  }
  main { padding: 20px 24px 32px; display: grid; gap: 16px; max-width: 1200px; margin: 0 auto; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 16px; }
  .card h2 { margin: 0 0 12px; font-size: 15px; }
  .metric .label { color: var(--muted); font-size: 12px; }
  .metric .value { font-size: 26px; font-weight: 600; margin-top: 6px; }
  .metric .unit { color: var(--muted); font-size: 12px; margin-top: 2px; }
  .cost-line { display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 8px; }
  .cost-line .value { font-size: 20px; overflow-wrap: anywhere; min-width: 0; }
  .chart { min-height: 0; }
  .chart-head, .table-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; }
  .table-head h2 { margin: 0; }
  @media (max-width: 420px) {
    .table-head { flex-direction: column; align-items: flex-start; }
  }
  .chart-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    border-bottom: 1px solid var(--line);
  }
  .currency-control { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--muted); }
  .currency-control select:focus-visible { outline: 2px solid var(--text); outline-offset: 2px; }
  .chart-tab {
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--muted);
    padding: 6px 10px;
    margin-bottom: -1px;
    border-radius: 0;
    font: inherit;
    white-space: nowrap;
    cursor: pointer;
  }
  .chart-tab:focus-visible { outline: 2px solid var(--text); outline-offset: -2px; }
  .chart-tab.active {
    color: var(--text);
    border-bottom-color: var(--accent);
    font-weight: 600;
  }
  .chart-panel[hidden] { display: none; }
  .chart svg { width: 100%; height: 230px; display: block; }
  .axis { stroke: var(--line); }
  .axis text { fill: var(--muted); font-size: 10px; }
  .bar { fill: var(--accent); }
  .bar:hover { opacity: 0.85; }
  .chart-wrap { position: relative; }
  .chart-tip {
    position: absolute;
    pointer-events: none;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 12px;
    box-shadow: 0 6px 18px rgba(0,0,0,0.14);
    opacity: 0;
    transition: opacity 0.1s;
    z-index: 5;
    white-space: nowrap;
  }
  .chart-tip .tip-head { font-weight: 600; margin-bottom: 6px; display: flex; gap: 16px; justify-content: space-between; }
  .chart-tip .tip-row { display: flex; align-items: center; gap: 6px; margin-top: 3px; }
  .chart-tip .dot { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
  .chart-tip .tip-val { margin-left: auto; padding-left: 16px; font-variant-numeric: tabular-nums; }

  .empty { color: var(--muted); padding: 40px 0; text-align: center; }
  .bars { display: grid; gap: 10px; }
  .bar-row { display: grid; grid-template-columns: 130px 1fr 175px; gap: 10px; align-items: center; font-size: 12px; }
  .bar-row .name { color: var(--muted); }
  .bar-track { height: 14px; background: var(--line); border-radius: 7px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 7px; }
  .bar-row .value { text-align: right; font-variant-numeric: tabular-nums; }
  .bar-row .pct { color: var(--muted); font-size: 11px; margin-left: 10px; white-space: nowrap; }
  .table-card { min-width: 0; }
  .tableWrap { width: 100%; overflow-x: auto; }
  .tableWrap table { width: 100%; min-width: 800px; border-collapse: collapse; font-size: 12px; table-layout: fixed; }
  .tableWrap :is(th, td) { text-align: right; padding: 6px 5px; border-bottom: 1px solid var(--line); }
  .tableWrap :is(th, td):nth-child(-n+2) { text-align: left; }
  .tableWrap th { color: var(--muted); font-weight: 500; white-space: nowrap; }
  .tableWrap td { font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .tableWrap td:nth-child(2) { white-space: nowrap; }
  .tableWrap td[title] { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tableWrap td.empty { text-align: center; }
  .tableWrap tbody tr:hover { background: color-mix(in srgb, var(--accent) 6%, transparent); }
  .foot { color: var(--muted); font-size: 12px; }

  /* 统一 Header 与操作按钮 */
  .ui-icon {
    width: 14px !important;
    height: 14px !important;
    min-width: 14px;
    min-height: 14px;
    max-width: 14px;
    max-height: 14px;
    display: inline-block !important;
    vertical-align: middle;
    flex-shrink: 0;
  }
  .modal-title-row .ui-icon {
    width: 18px !important;
    height: 18px !important;
    min-width: 18px;
    min-height: 18px;
    max-width: 18px;
    max-height: 18px;
  }
  .btn-text .ui-icon, .btn-icon-danger .ui-icon, .tier-badge .ui-icon {
    width: 12px !important;
    height: 12px !important;
    min-width: 12px;
    min-height: 12px;
    max-width: 12px;
    max-height: 12px;
  }

  .btn-header {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 30px;
    padding: 0 9px;
    font-size: 12px;
    font-weight: 500;
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--text);
    border-radius: 6px;
    cursor: pointer;
    white-space: nowrap;
    transition: all 0.15s ease;
  }
  .btn-header:hover {
    border-color: var(--accent);
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 6%, var(--panel));
  }
  .btn-header .ui-icon {
    transition: transform 0.25s ease;
  }
  #refresh:hover .ui-icon {
    transform: rotate(180deg);
  }

  .btn-secondary {
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 6px 14px;
    font-size: 13px;
    cursor: pointer;
    white-space: nowrap;
    transition: all 0.15s ease;
  }
  .btn-secondary:hover {
    background: color-mix(in srgb, var(--line) 30%, transparent);
  }

  .btn-text {
    background: none;
    border: none;
    color: var(--accent);
    padding: 4px 8px;
    font-size: 12px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    font-weight: 500;
    border-radius: 4px;
    transition: background 0.15s;
  }
  .btn-text:hover {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }

  .btn-icon-danger {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: none;
    border: 1px solid transparent;
    color: var(--muted);
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 12px;
    cursor: pointer;
    transition: all 0.15s;
  }
  .btn-icon-danger:hover {
    color: #ef4444;
    border-color: rgba(239, 68, 68, 0.25);
    background: rgba(239, 68, 68, 0.08);
  }

  .btn-save {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--accent);
    color: #ffffff;
    border: 1px solid transparent;
    padding: 7px 18px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    box-shadow: 0 2px 6px rgba(37, 99, 235, 0.3);
    transition: all 0.15s ease;
  }
  .btn-save:hover {
    filter: brightness(1.1);
    box-shadow: 0 4px 12px rgba(37, 99, 235, 0.4);
  }

  /* 模态框 Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 999;
    background: rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }
  .modal-backdrop[hidden] { display: none !important; }
  .modal-dialog {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
    width: 100%;
    max-width: 780px;
    max-height: 88vh;
    display: flex;
    flex-direction: column;
    box-shadow: 0 20px 48px rgba(0, 0, 0, 0.4);
    animation: modalIn 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  }
  @keyframes modalIn {
    from { opacity: 0; transform: scale(0.96) translateY(8px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
  .modal-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 16px 22px;
    border-bottom: 1px solid var(--line);
  }
  .modal-title-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .modal-title-row h2 { margin: 0; font-size: 16px; font-weight: 600; }
  .modal-subtitle {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--muted);
  }
  .modal-close {
    background: none;
    border: none;
    font-size: 20px;
    line-height: 1;
    color: var(--muted);
    padding: 4px;
    border-radius: 4px;
    cursor: pointer;
    transition: all 0.15s;
  }
  .modal-close:hover { color: var(--text); background: var(--line); }
  .modal-body {
    padding: 20px 22px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .modal-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 22px;
    border-top: 1px solid var(--line);
    background: color-mix(in srgb, var(--panel) 92%, var(--bg));
    border-bottom-left-radius: 12px;
    border-bottom-right-radius: 12px;
  }

  /* 时段与模型配置内部组件 */
  .schedule-box {
    background: color-mix(in srgb, var(--bg) 60%, transparent);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 14px 16px;
  }
  .schedule-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
    font-size: 13px;
    font-weight: 500;
  }
  .schedule-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .interval-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    font-size: 13px;
  }
  .time-input {
    width: 76px;
    text-align: center;
    padding: 4px 6px;
    font-variant-numeric: tabular-nums;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--panel);
    color: var(--text);
    transition: border-color 0.2s, box-shadow 0.2s;
  }
  .time-input.input-invalid,
  .model-name-input.input-invalid {
    border-color: #ef4444 !important;
    box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.25) !important;
    background-color: rgba(239, 68, 68, 0.05) !important;
  }

  .model-card {
    background: color-mix(in srgb, var(--bg) 50%, transparent);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 14px 16px;
    margin-bottom: 12px;
  }
  .model-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
    gap: 12px;
    flex-wrap: wrap;
  }
  .model-name-input {
    font-weight: 600;
    font-size: 13px;
    width: 220px;
    max-width: 100%;
    padding: 5px 10px;
    border: 1px solid var(--line);
    border-radius: 5px;
    background: var(--panel);
    color: var(--text);
  }
  
  /* 精致分段胶囊控制 Segmented Control */
  .segmented-control {
    display: inline-flex;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 2px;
    gap: 2px;
  }
  .segmented-control label {
    display: inline-flex;
    align-items: center;
    cursor: pointer;
    margin: 0;
  }
  .segmented-control input[type="radio"] {
    display: none;
  }
  .segmented-control .seg-btn {
    padding: 3px 10px;
    font-size: 12px;
    color: var(--muted);
    border-radius: 4px;
    transition: all 0.15s;
    user-select: none;
  }
  .segmented-control input[type="radio"]:checked + .seg-btn {
    background: var(--accent);
    color: #ffffff;
    font-weight: 500;
  }

  .pricing-grids-container {
    display: grid;
    gap: 12px;
  }
  .pricing-grids-container.is-split {
    grid-template-columns: 1fr 1fr;
  }
  @media (max-width: 640px) {
    .pricing-grids-container.is-split { grid-template-columns: 1fr; }
  }
  .tier-block {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 12px 14px;
  }
  .tier-block-title {
    font-size: 12px;
    font-weight: 600;
    margin-bottom: 10px;
    display: flex;
    align-items: center;
  }

  /* 标签徽标 */
  .tier-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 500;
  }
  .tier-badge-peak {
    background: rgba(245, 158, 11, 0.12);
    color: #f59e0b;
    border: 1px solid rgba(245, 158, 11, 0.25);
  }
  .tier-badge-offpeak {
    background: rgba(139, 92, 246, 0.12);
    color: #8b5cf6;
    border: 1px solid rgba(139, 92, 246, 0.25);
  }
  .tier-badge-flat {
    background: rgba(59, 130, 246, 0.12);
    color: #3b82f6;
    border: 1px solid rgba(59, 130, 246, 0.25);
  }

  .field-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }
  .price-field {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .price-field label {
    font-size: 11px;
    color: var(--muted);
  }
  .price-field input {
    width: 100%;
    padding: 5px 8px;
    font-variant-numeric: tabular-nums;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--bg);
    color: var(--text);
  }

  /* Toast 提示 */
  .toast {
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    background: #10b981;
    color: #ffffff;
    padding: 8px 18px;
    border-radius: 20px;
    font-size: 13px;
    font-weight: 500;
    box-shadow: 0 4px 14px rgba(0,0,0,0.25);
    z-index: 1000;
    animation: toastFade 0.2s ease-out;
  }
  .toast.error { background: #ef4444; }
  .toast[hidden] { display: none !important; }
</style>
</head>
<body>
<header>
  <h1>Token 用量统计</h1>
  <div class="controls">
    <label>范围
      <select id="range">
        <option value="today">今天</option>
        <option value="3d">近 3 天</option>
        <option value="7d">近 7 天</option>
        <option value="30d">近 30 天</option>
        <option value="all">全部</option>
      </select>
    </label>
    <label>粒度
      <select id="granularity">
        <option value="hour">按小时</option>
        <option value="day">按天</option>
      </select>
    </label>
    <label>模型
      <select id="model"><option value="">全部</option></select>
    </label>
    <button id="refresh" class="btn-header" type="button" title="刷新数据">
      <svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
        <path d="M3 3v5h5"/>
        <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
        <path d="M16 21h5v-5"/>
      </svg>
      <span>刷新</span>
    </button>
    <button id="openPricingModal" class="btn-header" type="button" title="配置模型价格与峰谷时段">
      <svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
        <circle cx="12" cy="12" r="3"/>
      </svg>
      <span>价格配置</span>
    </button>
  </div>
</header>
<main>
  <section class="cards">
    <article class="card metric">
      <div class="label">已计价金额</div>
      <div class="cost-line"><span class="unit">CNY</span><span class="value" id="costCNY">—</span></div>
      <div class="cost-line"><span class="unit">USD</span><span class="value" id="costUSD">—</span></div>
      <div class="unit" id="unpricedUsage" hidden></div>
    </article>
    <article class="card metric">
      <div class="label">本地 API 请求次数</div>
      <div class="value" id="requests">--</div>
      <div class="unit">次</div>
      <div class="unit" id="missingTimelineUsage" hidden></div>
    </article>
    <article class="card metric">
      <div class="label">Tokens</div>
      <div class="value" id="totalTokens">--</div>
      <div class="unit">输入 + 输出 + 缓存</div>
    </article>
    <article class="card metric">
      <div class="label">输出 Tokens</div>
      <div class="value" id="outputTokens">--</div>
      <div class="unit">输出</div>
    </article>
  </section>

  <section class="card chart">
    <div class="chart-head">
      <div class="chart-tabs" role="tablist" aria-label="趋势图">
        <button id="tabTokens" class="chart-tab active" type="button" role="tab" aria-selected="true" aria-controls="series">Tokens 趋势</button>
        <button id="tabCostCNY" class="chart-tab" type="button" role="tab" aria-selected="false" aria-controls="costChartCNY" tabindex="-1">本地消费金额（CNY）</button>
        <button id="tabCostUSD" class="chart-tab" type="button" role="tab" aria-selected="false" aria-controls="costChartUSD" tabindex="-1">消费金额（USD）</button>
      </div>
    </div>
    <p class="foot" id="incompleteTrend" hidden>趋势仅展示已记录的用量；缺少用量的时段不按零绘制。</p>
    <div id="series" class="chart-panel" role="tabpanel" aria-labelledby="tabTokens" tabindex="0"></div>
    <div id="costChartCNY" class="chart-panel" role="tabpanel" aria-labelledby="tabCostCNY" tabindex="0" hidden></div>
    <div id="costChartUSD" class="chart-panel" role="tabpanel" aria-labelledby="tabCostUSD" tabindex="0" hidden></div>
  </section>

  <section class="card">
    <h2>Token 构成</h2>
    <div class="bars" id="breakdown"></div>
  </section>

  <section class="card table-card">
    <h2 id="modelTableHeading">按模型统计</h2>
    <div class="tableWrap" role="region" aria-labelledby="modelTableHeading" tabindex="0">
      <table>
        ${usageColumns}
        <thead>
          <tr>
            <th scope="col">模型</th>
            <th scope="col">Provider</th>
            <th scope="col">请求数</th>
            <th scope="col">输入（未命中）</th>
            <th scope="col">输入（命中缓存）</th>
            <th scope="col">缓存写入</th>
            <th scope="col">输出</th>
            <th scope="col">Tokens</th>
            <th scope="col">已计价金额</th>
          </tr>
        </thead>
        <tbody id="modelRows"></tbody>
      </table>
    </div>
  </section>

  <section class="card table-card">
    <div class="table-head">
      <h2 id="sessionTableHeading">本地消耗 TOP 5 对话</h2>
      <label class="currency-control" for="rankingCurrency">按费用排名 · 币种
        <select id="rankingCurrency">
          <option value="CNY">CNY</option>
          <option value="USD">USD</option>
        </select>
      </label>
    </div>
    <div class="tableWrap" role="region" aria-labelledby="sessionTableHeading" tabindex="0">
      <table>
        ${usageColumns}
        <thead>
          <tr>
            <th scope="col">会话</th>
            <th scope="col">最后请求</th>
            <th scope="col">请求数</th>
            <th scope="col">输入（未命中）</th>
            <th scope="col">输入（命中缓存）</th>
            <th scope="col">缓存写入</th>
            <th scope="col">输出</th>
            <th scope="col">Tokens</th>
            <th scope="col">已计价金额</th>
          </tr>
        </thead>
        <tbody id="topSessions"></tbody>
      </table>
    </div>
  </section>

  <p class="foot">本地统计每 10 秒刷新。官方日账单不分摊到对话或小时。用量缺失的报告不计入本地 Token 或费用。不同币种不换算、不相加；未配置币种或单价的用量不计入金额。同一费率档内，留空的 Token 单价按 0 计算。「—」不等于 0。</p>
</main>

<div id="pricingModal" class="modal-backdrop" hidden>
  <div class="modal-dialog">
    <div class="modal-header">
      <div class="modal-title-group">
        <div class="modal-title-row">
          <svg class="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
            <circle cx="12" cy="12" r="3"/>
          </svg>
          <h2>模型价格策略配置</h2>
        </div>
        <p class="modal-subtitle">自定义各模型的 Token 计费单价及高峰/闲时分时规则</p>
      </div>
      <button type="button" class="modal-close" id="closePricingModal" aria-label="关闭">&times;</button>
    </div>
    <div class="modal-body">
      <p class="modal-subtitle">请按各模型的实际账单选择币种，旧的全局币种不会沿用。选择不会换算或改写单价；保存后按新配置重算费用。「待确认」的用量暂不计价。同一费率档内，留空的 Token 单价按 0 计算。</p>

      <div class="schedule-box">
        <div class="schedule-head">
          <div class="schedule-title">
            <svg class="ui-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>
            </svg>
            <span>峰谷分时时段规则（仅对开启分时计价的模型生效）</span>
          </div>
          <label style="cursor:pointer;font-weight:normal;display:inline-flex;align-items:center;gap:4px;font-size:12px;">
            <input type="checkbox" id="weekendOffpeak" checked> 周末全天视为闲时
          </label>
        </div>
        <div id="intervalsList"></div>
        <button type="button" class="btn-text" id="addIntervalBtn" style="margin-top:6px;">
          <svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          <span>添加高峰时段</span>
        </button>
      </div>

      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="margin:0;font-size:13px;font-weight:600;">模型计费配置（每 1,000,000 Tokens）</h3>
          <button type="button" class="btn-text" id="addModelBtn">
            <svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            <span>添加模型</span>
          </button>
        </div>
        <div id="modelList"></div>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" id="resetDefaultBtn" class="btn-secondary">恢复官方默认</button>
      <div style="display:flex;gap:8px;">
        <button type="button" id="cancelPricingBtn" class="btn-secondary">取消</button>
        <button type="button" id="savePricingBtn" class="btn-save">
          <svg class="ui-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>保存并立即生效</span>
        </button>
      </div>
    </div>
  </div>
</div>
<div id="toast" class="toast" role="status" hidden></div>

<script>
(function () {
  'use strict'
  try {
    if (window.self !== window.top) {
      document.body.classList.add('is-embedded')
    }
  } catch (_) {
    document.body.classList.add('is-embedded')
  }
  function $(id) { return document.getElementById(id) }
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    })
  }
  function number(value) { return Number(value || 0).toLocaleString('en-US') }
  var currencies = ['CNY', 'USD']
  function amountText(value, digits) {
    if (value === undefined) return '—'
    var formatted = value.toFixed(digits)
    return value > 0 && Number(formatted) === 0 ? '<' + Math.pow(10, -digits).toFixed(digits) : formatted
  }
  function unpricedText(count) {
    return '未计价：' + number(count) + ' 条用量样本'
  }
  function costCell(totals, officialCny) {
    var costs = totals ? totals.costByCurrency : {}
    var values = currencies.filter(function (currency) {
      return (currency === 'CNY' && officialCny !== undefined) || costs[currency] !== undefined
    }).map(function (currency) {
      var official = currency === 'CNY' && officialCny !== undefined
      return '<div>' + currency + ' ' + esc(amountText(official ? officialCny : costs[currency], 2)) + '</div>'
    }).join('')
    return '<td>' + (values || '—') + (totals && totals.unpricedUsageCount > 0
      ? '<div class="foot">未计价 ' + number(totals.unpricedUsageCount) + ' 条</div>' : '') + '</td>'
  }
  function bucketLabel(startTime, granularity) {
    var d = new Date(startTime)
    if (granularity === 'month') {
      return (d.getMonth() + 1) + '月'
    }
    if (granularity === 'week') {
      return (d.getMonth() + 1) + '/' + d.getDate()
    }
    if (granularity === 'day') {
      return (d.getMonth() + 1) + '/' + d.getDate()
    }
    return String(d.getHours()).padStart(2, '0') + ':00'
  }
  function tooltipHead(p, granularity) {
    var d = new Date(p.startTime)
    if (granularity === 'month') {
      return d.getFullYear() + '年' + (d.getMonth() + 1) + '月'
    }
    if (granularity === 'week') {
      var endD = new Date(p.endTime - 1)
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ~ ' + (endD.getMonth() + 1) + '/' + endD.getDate() + ' (周)'
    }
    var start = bucketLabel(p.startTime, granularity)
    if (granularity === 'day') return start
    return start + ' ~ ' + bucketLabel(p.endTime, granularity)
  }
  function renderBreakdown(totals) {
    var rows = [
      ['输入（命中缓存）', totals.cacheReadTokens],
      ['输入（缓存写入）', totals.cacheWriteTokens],
      ['输入（未命中缓存）', totals.uncachedInputTokens],
      ['输出', totals.outputTokens],
    ]
    var total = rows.reduce(function (sum, row) { return sum + row[1] }, 0)
    if (total === 0 && totals.missingTimelineUsageCount > 0) {
      $('breakdown').innerHTML = '<div class="empty">当前范围有报告请求，但没有可展示的 Token 明细。</div>'
      return
    }
    var max = Math.max(1, total)
    $('breakdown').innerHTML = rows.map(function (row) {
      var label = row[0]
      var value = row[1]
      var pct = total > 0 ? value / max * 100 : 0
      var width = value > 0 ? Math.max(0.8, pct) : 0
      return '<div class="bar-row">'
        + '<div class="name">' + esc(label) + '</div>'
        + '<div class="bar-track"><div class="bar-fill" style="width:' + width + '%;background:' + tokenColor(label) + '"></div></div>'
        + '<div class="value">' + number(value) + '<span class="pct">' + pct.toFixed(1) + '%</span></div>'
        + '</div>'
    }).join('')
  }
  function tokenColor(label) {
    var palette = {
      '输入（命中缓存）': '#7cb8e8',
      '输入（缓存写入）': '#8b5cf6',
      '输入（未命中缓存）': '#3b82f6',
      '输出': '#1d4ed8',
    }
    return palette[label] || '#3b82f6'
  }
  function renderSeries(series, granularity) {
    var host = $('series')
    if (!series || series.length === 0) {
      host.innerHTML = '<div class="empty">当前范围暂无数据</div>'
      return
    }
    var width = 900
    var height = 220
    var padX = 44
    var padY = 22
    var max = Math.max.apply(null, series.map(function (point) { return point.totals.totalTokens }))
    if (max <= 0) max = 1
    var step = (width - padX * 2) / Math.max(1, series.length - 1)
    var points = series.map(function (point, index) {
      var x = padX + step * index
      var y = height - padY - point.totals.totalTokens / max * (height - padY * 2)
      return { x: x, y: y, point: point }
    })
    var barWidth = Math.min(step * 0.72, 48)
    var bars = points.map(function (entry, index) {
      var totals = entry.point.totals
      if (totals.totalTokens === 0 && totals.missingTimelineUsageCount > 0) return ''
      var barHeight = height - padY - entry.y
      var x = entry.x - barWidth / 2
      return '<rect class="bar" data-index="' + index + '" x="' + x.toFixed(1) + '" y="' + entry.y.toFixed(1) + '" width="' + barWidth.toFixed(1) + '" height="' + Math.max(0.5, barHeight).toFixed(1) + '" rx="2"></rect>'
    }).join('')
    var labelEvery = Math.max(1, Math.ceil(points.length / 12))
    var labels = points.filter(function (_, index) { return index % labelEvery === 0 }).map(function (entry) {
      return '<text x="' + entry.x.toFixed(1) + '" y="' + (height - 5) + '" text-anchor="middle" fill="var(--muted)" font-size="10">'
        + esc(bucketLabel(entry.point.startTime, granularity)) + '</text>'
    }).join('')
    host.innerHTML = '<div class="chart-wrap">'
      + '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Tokens 趋势">'
      + '<line class="axis" x1="' + padX + '" y1="' + (height - padY) + '" x2="' + (width - padX) + '" y2="' + (height - padY) + '"></line>'
      + bars + labels + '</svg>'
      + '<div class="chart-tip" id="seriesTip"></div></div>'
    var wrap = host.querySelector('.chart-wrap')
    var tip = $('seriesTip')
    function showTip(index) {
      var p = series[index]
      var t = p.totals
      var head = tooltipHead(p, granularity)
      var rows = [
        ['输入（命中缓存）', t.cacheReadTokens],
        ['输入（缓存写入）', t.cacheWriteTokens],
        ['输入（未命中缓存）', t.uncachedInputTokens],
        ['输出', t.outputTokens],
      ].filter(function (row) { return row[1] > 0 }).map(function (row) {
        return '<div class="tip-row"><span class="dot" style="background:' + tokenColor(row[0]) + '"></span>'
          + esc(row[0]) + '<span class="tip-val">' + number(row[1]) + '</span></div>'
      }).join('')
      tip.innerHTML = '<div class="tip-head"><span>' + esc(head) + '</span><span>' + number(t.totalTokens) + '</span></div>'
        + rows + (t.missingTimelineUsageCount > 0 ? '<div class="tip-row">另有 ' + number(t.missingTimelineUsageCount) + ' 次报告用量缺失</div>' : '')
      tip.style.opacity = '1'
    }
    Array.prototype.forEach.call(host.querySelectorAll('rect.bar'), function (rect) {
      rect.addEventListener('mouseover', function () { showTip(Number(rect.getAttribute('data-index'))) })
      rect.addEventListener('mouseout', function () { tip.style.opacity = '0' })
      rect.addEventListener('mousemove', function (e) {
        var r = wrap.getBoundingClientRect()
        tip.style.left = (Math.min(e.clientX - r.left + 12, r.width - tip.offsetWidth - 8)) + 'px'
        tip.style.top = (e.clientY - r.top - tip.offsetHeight - 10) + 'px'
      })
    })
  }
  function localTokenText(value, totals) {
    return totals.missingTimelineUsageCount > 0 && value === 0 ? '—' : number(value)
  }
  function renderModels(snapshot, officialDay) {
    var select = $('model')
    var current = select.value
    var options = '<option value="">全部</option>'
    snapshot.models.forEach(function (entry) {
      var sel = entry.model === current ? ' selected' : ''
      options += '<option value="' + esc(entry.model) + '"' + sel + '>' + esc(entry.model) + '</option>'
    })
    select.innerHTML = options

    // The import is scoped to the Harness account, not the separate DeepSeek API route.
    var officialCosts = new Map()
    var entries = snapshot.models.slice()
    if (officialDay) {
      // Include search in the sole billed model row without allocating it across models.
      var searchCost = officialDay.models.length === 1 ? officialDay.search.costCny : 0
      officialDay.models.forEach(function (entry) {
        officialCosts.set(entry.model, entry.costCny + searchCost)
        if (!entries.some(function (row) { return row.provider === 'deepseek-account' && row.model === entry.model })) {
          entries.push({provider: 'deepseek-account', model: entry.model})
        }
      })
    }
    var host = $('modelRows')
    if (entries.length === 0) {
      host.innerHTML = '<tr><td colspan="9" class="empty">暂无数据</td></tr>'
      return
    }
    host.innerHTML = entries.map(function (entry) {
      var t = entry.totals
      var officialCny = entry.provider === 'deepseek-account' ? officialCosts.get(entry.model) : undefined
      return '<tr>'
        + '<td title="' + esc(entry.model) + '">' + esc(entry.model) + '</td>'
        + '<td title="' + esc(entry.provider) + '">' + esc(entry.provider) + '</td>'
        + (t ? '<td>' + number(t.requestCount) + '</td>'
        + '<td>' + localTokenText(t.uncachedInputTokens, t) + '</td>'
        + '<td>' + localTokenText(t.cacheReadTokens, t) + '</td>'
        + '<td>' + localTokenText(t.cacheWriteTokens, t) + '</td>'
        + '<td>' + localTokenText(t.outputTokens, t) + '</td>'
        + '<td>' + localTokenText(t.totalTokens, t) + '</td>' : '<td>—</td>'.repeat(6))
        + costCell(t, officialCny)
        + '</tr>'
    }).join('')
  }
  function modelColor(index) {
    var palette = [
      '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6',
      '#06b6d4', '#84cc16', '#f97316', '#a855f7', '#14b8a6',
    ]
    return palette[index % palette.length]
  }
  function renderCostChart(series, granularity, currency) {
    var host = $('costChart' + currency)
    if (!series || series.length === 0) {
      host.innerHTML = '<div class="empty">当前范围暂无数据</div>'
      return
    }
    var amounts = series.map(function (p) { return p.totals.costByCurrency[currency] })
    var unpriced = series.reduce(function (sum, p) { return sum + p.totals.unpricedUsageCount }, 0)
    var note = unpriced > 0 ? '<p class="foot">' + unpricedText(unpriced) + '，未计入图表</p>' : ''
    var max = Math.max.apply(null, amounts.map(function (amount) { return amount ?? 0 }))
    if (max <= 0) {
      var message = amounts.some(function (amount) { return amount !== undefined })
        ? '当前范围的 ' + currency + ' 已计价金额为 0.00'
        : '当前范围暂无 ' + currency + ' 已计价金额'
      host.innerHTML = note + '<div class="empty">' + message + '</div>'
      return
    }
    var models = series.map(function (point) {
      return (point.models || []).filter(function (m) { return m.currency === currency && m.cost > 0 })
    })
    var width = 900
    var height = 220
    var padX = 44
    var padY = 22
    var modelColorMap = Object.create(null)
    var colorIndex = 0
    models.forEach(function (entries) {
      entries.forEach(function (m) {
        if (modelColorMap[m.model] === undefined) {
          modelColorMap[m.model] = modelColor(colorIndex++)
        }
      })
    })
    var step = (width - padX * 2) / Math.max(1, series.length - 1)
    var barWidth = Math.min(step * 0.72, 48)
    var bars = models.map(function (entries, index) {
      var x = padX + step * index - barWidth / 2
      var stackY = height - padY
      return entries.map(function (m) {
        var segHeight = (m.cost / max) * (height - padY * 2)
        stackY -= segHeight
        return '<rect class="bar" data-index="' + index + '" x="' + x.toFixed(1) + '" y="' + stackY.toFixed(1) + '" width="' + barWidth.toFixed(1) + '" height="' + Math.max(0.5, segHeight).toFixed(1) + '" style="fill:' + modelColorMap[m.model] + '" rx="1"></rect>'
      }).join('')
    }).join('')
    var labelEvery = Math.max(1, Math.ceil(series.length / 12))
    var labels = series.filter(function (_, index) { return index % labelEvery === 0 }).map(function (p, index) {
      var origIndex = index * labelEvery
      var x = padX + step * origIndex
      return '<text x="' + x.toFixed(1) + '" y="' + (height - 5) + '" text-anchor="middle" fill="var(--muted)" font-size="10">'
        + esc(bucketLabel(p.startTime, granularity)) + '</text>'
    }).join('')
    host.innerHTML = note + '<div class="chart-wrap">'
      + '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="消费金额趋势（' + currency + '）">'
      + '<line class="axis" x1="' + padX + '" y1="' + (height - padY) + '" x2="' + (width - padX) + '" y2="' + (height - padY) + '"></line>'
      + bars + labels + '</svg>'
      + '<div class="chart-tip"></div></div>'
    var wrap = host.querySelector('.chart-wrap')
    var tip = wrap.querySelector('.chart-tip')
    function showTip(index) {
      var p = series[index]
      var head = tooltipHead(p, granularity)
      var rows = models[index].map(function (m) {
        return '<div class="tip-row"><span class="dot" style="background:' + modelColorMap[m.model] + '"></span>'
          + esc(m.model) + '<span class="tip-val">' + currency + ' ' + esc(amountText(m.cost, 4)) + '</span></div>'
      }).join('')
      tip.innerHTML = '<div class="tip-head"><span>' + esc(head) + '</span><span>' + currency + ' ' + esc(amountText(amounts[index], 4)) + '</span></div>' + rows
        + (p.totals.unpricedUsageCount > 0 ? '<div class="foot">' + unpricedText(p.totals.unpricedUsageCount) + '</div>' : '')
      tip.style.opacity = '1'
    }
    Array.prototype.forEach.call(host.querySelectorAll('rect.bar'), function (rect) {
      rect.addEventListener('mouseover', function () { showTip(Number(rect.getAttribute('data-index'))) })
      rect.addEventListener('mouseout', function () { tip.style.opacity = '0' })
      rect.addEventListener('mousemove', function (e) {
        var r = wrap.getBoundingClientRect()
        tip.style.left = (Math.min(e.clientX - r.left + 12, r.width - tip.offsetWidth - 8)) + 'px'
        tip.style.top = (e.clientY - r.top - tip.offsetHeight - 10) + 'px'
      })
    })
  }
  function adaptSeriesForDisplay(rawSeries, currentGranularity, range) {
    if (!rawSeries || rawSeries.length <= 30 || range !== 'all' || currentGranularity !== 'day') {
      return { series: rawSeries || [], granularity: currentGranularity }
    }
    if (rawSeries.length <= 180) {
      return { series: aggregateSeriesByWeek(rawSeries), granularity: 'week' }
    }
    return { series: aggregateSeriesByMonth(rawSeries), granularity: 'month' }
  }

  function aggregateSeriesByWeek(series) {
    return aggregateSeries(series, function (d) {
      d.setHours(0, 0, 0, 0)
      var day = d.getDay()
      var diff = (day === 0 ? -6 : 1) - day
      d.setDate(d.getDate() + diff)
      var weekStart = d.getTime()
      return [weekStart, weekStart + 7 * 86400000]
    })
  }

  function aggregateSeriesByMonth(series) {
    return aggregateSeries(series, function (d) {
      return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()]
    })
  }

  function aggregateSeries(series, bounds) {
    var groups = new Map()
    series.forEach(function (p) {
      var times = bounds(new Date(p.startTime))
      var group = groups.get(times[0])
      if (!group) {
        group = {
          startTime: times[0],
          endTime: times[1],
          totals: {
            requestCount: 0,
            missingTimelineUsageCount: 0,
            uncachedInputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            costByCurrency: {},
            unpricedUsageCount: 0,
          },
          modelsMap: { CNY: new Map(), USD: new Map() },
        }
        groups.set(times[0], group)
      }
      var gt = group.totals
      var pt = p.totals
      gt.requestCount += pt.requestCount || 0
      gt.missingTimelineUsageCount += pt.missingTimelineUsageCount || 0
      gt.uncachedInputTokens += pt.uncachedInputTokens || 0
      gt.cacheReadTokens += pt.cacheReadTokens || 0
      gt.cacheWriteTokens += pt.cacheWriteTokens || 0
      gt.outputTokens += pt.outputTokens || 0
      gt.totalTokens += pt.totalTokens || 0
      gt.unpricedUsageCount += pt.unpricedUsageCount
      currencies.forEach(function (currency) {
        var cost = pt.costByCurrency[currency]
        if (cost !== undefined) {
          gt.costByCurrency[currency] = (gt.costByCurrency[currency] ?? 0) + cost
        }
      })
      for (var m of p.models || []) {
        var models = group.modelsMap[m.currency]
        models.set(m.model, (models.get(m.model) ?? 0) + m.cost)
      }
    })
    var result = []
    groups.forEach(function (group) {
      var models = []
      currencies.forEach(function (currency) {
        group.modelsMap[currency].forEach(function (cost, model) {
          models.push({ model: model, currency: currency, cost: cost })
        })
      })
      result.push({
        startTime: group.startTime,
        endTime: group.endTime,
        totals: group.totals,
        models: models,
      })
    })
    result.sort(function (a, b) { return a.startTime - b.startTime })
    return result
  }

  var sessionRankings
  function render(snapshot, range, granularity, model) {
    var day = snapshot.officialUsage
    var beijingDate = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
    var official = day && day.date === beijingDate && range === 'today' && !model
    currencies.forEach(function (currency) {
      var amount = $('cost' + currency)
      if (currency === 'CNY' && official) {
        var total = day.models.reduce(function (sum, entry) { return sum + entry.costCny }, day.search.costCny)
        amount.textContent = amountText(total, 2)
        amount.title = day.date + ' DeepSeek 官方账单（北京时间，截至导出）'
      } else {
        amount.textContent = amountText(snapshot.totals.costByCurrency[currency], 2)
        amount.title = ''
      }
    })
    var unpriced = snapshot.totals.unpricedUsageCount
    $('unpricedUsage').textContent = unpricedText(unpriced)
    $('unpricedUsage').hidden = unpriced === 0
    $('requests').textContent = number(snapshot.totals.requestCount)
    var missing = snapshot.totals.missingTimelineUsageCount || 0
    $('missingTimelineUsage').textContent = '其中 ' + number(missing) + ' 次报告用量缺失'
    $('missingTimelineUsage').hidden = missing === 0
    $('incompleteTrend').hidden = missing === 0
    $('totalTokens').textContent = localTokenText(snapshot.totals.totalTokens, snapshot.totals)
    $('outputTokens').textContent = localTokenText(snapshot.totals.outputTokens, snapshot.totals)
    renderBreakdown(snapshot.totals)
    var adapted = adaptSeriesForDisplay(snapshot.series, granularity, range)
    renderSeries(adapted.series, adapted.granularity)
    currencies.forEach(function (currency) {
      renderCostChart(adapted.series, adapted.granularity, currency)
    })
    renderModels(snapshot, official ? day : undefined)
    sessionRankings = snapshot.topSessionsByCurrency
    renderSelectedRanking()
  }
  function renderSelectedRanking() {
    if (!sessionRankings) return
    var currency = $('rankingCurrency').value
    renderTopSessions(sessionRankings[currency], currency)
  }
  function renderTopSessions(rows, currency) {
    var host = $('topSessions')
    if (rows.length === 0) {
      host.innerHTML = '<tr><td colspan="9" class="empty">当前范围暂无按 ' + currency + ' 计价的本地对话</td></tr>'
      return
    }
    host.innerHTML = rows.map(function (entry) {
      var t = entry.totals
      var label = entry.title ? entry.title : ('会话 ' + String(entry.id).replace(/^session-/, '').slice(0, 8))
      var when = entry.lastTime
        ? new Date(entry.lastTime).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : ''
      return '<tr>'
        + '<td title="' + esc(label) + '">' + esc(label) + '</td>'
        + '<td>' + esc(when) + '</td>'
        + '<td>' + number(t.requestCount) + '</td>'
        + '<td>' + localTokenText(t.uncachedInputTokens, t) + '</td>'
        + '<td>' + localTokenText(t.cacheReadTokens, t) + '</td>'
        + '<td>' + localTokenText(t.cacheWriteTokens, t) + '</td>'
        + '<td>' + localTokenText(t.outputTokens, t) + '</td>'
        + '<td>' + localTokenText(t.totalTokens, t) + '</td>'
        + costCell(t)
        + '</tr>'
    }).join('')
  }
  function initChartTabs() {
    var tabs = Array.from(document.querySelectorAll('.chart-tabs [role="tab"]'))
    function select(selected) {
      tabs.forEach(function (tab) {
        var active = tab === selected
        tab.classList.toggle('active', active)
        tab.setAttribute('aria-selected', String(active))
        tab.tabIndex = active ? 0 : -1
        $(tab.getAttribute('aria-controls')).hidden = !active
      })
    }
    tabs.forEach(function (tab, index) {
      tab.addEventListener('click', function () { select(tab) })
      tab.addEventListener('keydown', function (event) {
        var next
        if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length
        else if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
        else if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = tabs.length - 1
        else return
        event.preventDefault()
        select(tabs[next])
        tabs[next].focus()
      })
    })
    select(tabs[0])
  }
  function rangeParams(range) {
    if (range === 'all') return new URLSearchParams()
    var from = new Date()
    from.setHours(0, 0, 0, 0)
    if (range === '3d') from.setDate(from.getDate() - 2)
    if (range === '7d') from.setDate(from.getDate() - 6)
    if (range === '30d') from.setDate(from.getDate() - 29)
    return new URLSearchParams({ from: String(from.getTime()) })
  }
  var rangeForcedDay = false
  function syncGranularity() {
    var g = $('granularity')
    var range = $('range').value
    var hourOpt = g.querySelector('option[value="hour"]')
    if (range === 'all' || range === '7d' || range === '30d') {
      rangeForcedDay = true
      if (hourOpt) hourOpt.disabled = true
      g.value = 'day'
      g.disabled = true
    } else {
      if (hourOpt) hourOpt.disabled = false
      g.disabled = false
      if (rangeForcedDay) {
        g.value = 'hour'
        rangeForcedDay = false
      }
    }
  }
  var loadId = 0
  async function load() {
    var id = ++loadId
    try {
      syncGranularity()
      var range = $('range').value
      var granularity = $('granularity').value
      var model = $('model').value
      var params = rangeParams(range)
      params.set('granularity', granularity)
      if (model) params.set('model', model)
      var response = await fetch('/api/token-usage-stats?' + params.toString(), { cache: 'no-store' })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      var snapshot = await response.json()
      if (id === loadId) render(snapshot, range, granularity, model)
    } catch (error) {
      if (id === loadId) console.error(error)
    }
  }

  // --- 价格配置 Modal 控制逻辑 ---
  var defaultPricingConfig = {
    peakSchedule: {
      weekendOffpeak: true,
      intervals: [
        { start: '09:00', end: '12:00' },
        { start: '14:00', end: '18:00' }
      ]
    },
    pricing: {
      'deepseek-flash': {
        currency: 'CNY',
        peak: {
          uncachedInputPerMillion: 2.0,
          cacheReadPerMillion: 0.04,
          cacheWritePerMillion: 0,
          outputPerMillion: 8.0
        },
        offpeak: {
          uncachedInputPerMillion: 1.0,
          cacheReadPerMillion: 0.02,
          cacheWritePerMillion: 0,
          outputPerMillion: 4.0
        }
      },
      'deepseek-v4-pro': {
        currency: 'CNY',
        peak: {
          uncachedInputPerMillion: 9.0,
          cacheReadPerMillion: 0.3,
          cacheWritePerMillion: 0,
          outputPerMillion: 27.0
        },
        offpeak: {
          uncachedInputPerMillion: 4.5,
          cacheReadPerMillion: 0.15,
          cacheWritePerMillion: 0,
          outputPerMillion: 13.5
        }
      }
    }
  }

  function showToast(msg, isError) {
    var t = $('toast')
    t.textContent = msg
    t.className = isError ? 'toast error' : 'toast'
    t.hidden = false
    clearTimeout(t._timer)
    t._timer = setTimeout(function () { t.hidden = true }, 2800)
  }

  function normalizeTime(str) {
    if (!str) return null
    var s = String(str).replace(/：/g, ':').trim().replace(/\s+/g, '')
    if (!s) return null
    var parts = s.split(':')
    if (parts.length === 1) {
      var h = parseInt(parts[0], 10)
      if (!isNaN(h) && h >= 0 && h <= 23) {
        return String(h).padStart(2, '0') + ':00'
      }
    } else if (parts.length === 2) {
      var h = parseInt(parts[0], 10)
      var m = parseInt(parts[1], 10)
      if (!isNaN(h) && h >= 0 && h <= 23 && !isNaN(m) && m >= 0 && m <= 59) {
        return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
      }
    }
    return null
  }

  function renderIntervals(intervals) {
    var container = $('intervalsList')
    if (!intervals || intervals.length === 0) {
      container.innerHTML = '<div style="color:var(--muted);font-size:12px;padding:6px 0;">当前未设置高峰时段（全天按闲时计费）</div>'
      return
    }
    container.innerHTML = intervals.map(function (it, idx) {
      return '<div class="interval-row" data-idx="' + idx + '">'
        + '<span style="font-size:12px;color:var(--muted);">时段 ' + (idx + 1) + '：</span>'
        + '<input type="text" class="time-input start-time" value="' + esc(it.start) + '" placeholder="09:00" maxlength="5">'
        + '<span style="color:var(--muted);font-size:12px;">至</span>'
        + '<input type="text" class="time-input end-time" value="' + esc(it.end) + '" placeholder="12:00" maxlength="5">'
        + '<button type="button" class="btn-icon-danger del-interval-btn" data-idx="' + idx + '" title="删除此时段">'
        + '  <svg class="ui-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
        + '    <polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>'
        + '  </svg>'
        + '  <span>删除</span>'
        + '</button>'
        + '</div>'
    }).join('')

    // 绑定删除按钮
    container.querySelectorAll('.del-interval-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-idx'), 10)
        var res = collectIntervals()
        res.intervals.splice(idx, 1)
        renderIntervals(res.intervals)
      })
    })

    // 绑定时段输入框失焦自动规范化
    container.querySelectorAll('.time-input').forEach(function (inp) {
      inp.addEventListener('blur', function () {
        var val = inp.value.trim()
        if (!val) {
          inp.classList.remove('input-invalid')
          return
        }
        var norm = normalizeTime(val)
        if (norm) {
          inp.value = norm
          inp.classList.remove('input-invalid')
        }
      })
      inp.addEventListener('input', function () {
        inp.classList.remove('input-invalid')
      })
    })
  }

  function collectIntervals() {
    var rows = document.querySelectorAll('#intervalsList .interval-row')
    var result = []
    var hasInvalid = false
    rows.forEach(function (row) {
      var startInput = row.querySelector('.start-time')
      var endInput = row.querySelector('.end-time')
      startInput.classList.remove('input-invalid')
      endInput.classList.remove('input-invalid')

      var rawStart = startInput.value.trim()
      var rawEnd = endInput.value.trim()

      // 若整行均留空，视作用户已清空该时段，平滑忽略不报错
      if (!rawStart && !rawEnd) return

      var normStart = normalizeTime(rawStart)
      var normEnd = normalizeTime(rawEnd)

      if (!normStart) {
        startInput.classList.add('input-invalid')
        hasInvalid = true
      } else {
        startInput.value = normStart
      }

      if (!normEnd) {
        endInput.classList.add('input-invalid')
        hasInvalid = true
      } else {
        endInput.value = normEnd
      }

      if (normStart && normEnd) {
        result.push({ start: normStart, end: normEnd })
      }
    })
    return { intervals: result, hasInvalid: hasInvalid }
  }

  function renderPriceFields(prefix, tier) {
    var t = tier || {}
    return '<div class="field-grid"' + (tier ? ' data-existing-tier="' + prefix + '"' : '') + '>'
      + '<div class="price-field"><label>未缓存输入</label><input type="number" step="any" min="0" class="inp-' + prefix + '-uncached" value="' + (t.uncachedInputPerMillion != null ? t.uncachedInputPerMillion : '') + '"></div>'
      + '<div class="price-field"><label>缓存命中读取</label><input type="number" step="any" min="0" class="inp-' + prefix + '-cache-read" value="' + (t.cacheReadPerMillion != null ? t.cacheReadPerMillion : '') + '"></div>'
      + '<div class="price-field"><label>缓存写入</label><input type="number" step="any" min="0" class="inp-' + prefix + '-cache-write" value="' + (t.cacheWritePerMillion != null ? t.cacheWritePerMillion : '') + '"></div>'
      + '<div class="price-field"><label>思考 / 输出</label><input type="number" step="any" min="0" class="inp-' + prefix + '-output" value="' + (t.outputPerMillion != null ? t.outputPerMillion : '') + '"></div>'
      + '</div>'
  }

  function renderModelCards(pricing) {
    var container = $('modelList')
    var entries = Object.entries(pricing)
    if (entries.length === 0) {
      container.innerHTML = '<div style="color:var(--muted);font-size:12px;padding:12px 0;">暂无模型配置，点击上方「添加模型」添加</div>'
      return
    }

    container.innerHTML = entries.map(function (item, idx) {
      var model = item[0]
      var val = item[1] || {}
      var isTiered = !!(val.peak || val.offpeak)
      var flat = !isTiered ? val : (val.peak || {})
      var currencyOptions = '<option value="">待确认</option>' + currencies.map(function (currency) {
        return '<option value="' + currency + '"' + (val.currency === currency ? ' selected' : '') + '>' + currency + '</option>'
      }).join('')

      return '<div class="model-card" data-model-idx="' + idx + '">'
        + '<div class="model-card-head">'
        + '  <input type="text" class="model-name-input" value="' + esc(model) + '" placeholder="模型名称 (如 deepseek-chat)">'
        + '  <label class="currency-control" for="modelCurrency' + idx + '">计费币种'
        + '    <select class="model-currency" id="modelCurrency' + idx + '">' + currencyOptions + '</select>'
        + '  </label>'
        + '  <div class="segmented-control">'
        + '    <label><input type="radio" name="mode_' + idx + '" value="flat" ' + (!isTiered ? 'checked' : '') + '><span class="seg-btn">统一固定价格</span></label>'
        + '    <label><input type="radio" name="mode_' + idx + '" value="tiered" ' + (isTiered ? 'checked' : '') + '><span class="seg-btn">分时峰谷计价</span></label>'
        + '  </div>'
        + '  <button type="button" class="btn-icon-danger del-model-btn" data-idx="' + idx + '" title="删除模型配置">'
        + '    <svg class="ui-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
        + '      <polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>'
        + '    </svg>'
        + '    <span>删除</span>'
        + '  </button>'
        + '</div>'
        + '<div class="pricing-grids-container ' + (isTiered ? 'is-split' : '') + '">'
        + (isTiered
          ? ('<div class="tier-block">'
            + '<div class="tier-block-title">'
            + '  <span class="tier-badge tier-badge-peak">'
            + '    <svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            + '      <circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>'
            + '    </svg>'
            + '    高峰时段单价'
            + '  </span>'
            + '</div>'
            + renderPriceFields('peak', val.peak)
            + '</div>'
            + '<div class="tier-block">'
            + '<div class="tier-block-title">'
            + '  <span class="tier-badge tier-badge-offpeak">'
            + '    <svg class="ui-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            + '      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>'
            + '    </svg>'
            + '    闲时 / 周末单价'
            + '  </span>'
            + '</div>'
            + renderPriceFields('offpeak', val.offpeak)
            + '</div>')
          : ('<div class="tier-block">'
            + '<div class="tier-block-title">'
            + '  <span class="tier-badge tier-badge-flat">全天统一单价</span>'
            + '</div>'
            + renderPriceFields('flat', flat)
            + '</div>')
        )
        + '</div>'
        + '</div>'
    }).join('')

    container.querySelectorAll('.del-model-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-idx'), 10)
        var list = collectPricing()
        delete list[Object.keys(list)[idx]]
        renderModelCards(list)
      })
    })

    container.querySelectorAll('.model-card').forEach(function (card) {
      var radios = card.querySelectorAll('.segmented-control input[type="radio"], .tier-mode-toggle input[type="radio"]')
      radios.forEach(function (r) {
        r.addEventListener('change', function () {
          var p = collectPricing()
          renderModelCards(p)
        })
      })
    })
  }

  function collectTierFromFields(card, prefix) {
    var uncached = parseFloat(card.querySelector('.inp-' + prefix + '-uncached') ? card.querySelector('.inp-' + prefix + '-uncached').value : NaN)
    var cacheRead = parseFloat(card.querySelector('.inp-' + prefix + '-cache-read') ? card.querySelector('.inp-' + prefix + '-cache-read').value : NaN)
    var cacheWrite = parseFloat(card.querySelector('.inp-' + prefix + '-cache-write') ? card.querySelector('.inp-' + prefix + '-cache-write').value : NaN)
    var output = parseFloat(card.querySelector('.inp-' + prefix + '-output') ? card.querySelector('.inp-' + prefix + '-output').value : NaN)
    var res = {}
    if (!isNaN(uncached)) res.uncachedInputPerMillion = uncached
    if (!isNaN(cacheRead)) res.cacheReadPerMillion = cacheRead
    if (!isNaN(cacheWrite)) res.cacheWritePerMillion = cacheWrite
    if (!isNaN(output)) res.outputPerMillion = output
    return res
  }

  function collectPricing() {
    var cards = document.querySelectorAll('#modelList .model-card')
    var result = Object.create(null)
    cards.forEach(function (card) {
      var name = card.querySelector('.model-name-input').value.trim()
      if (!name) return
      var modeRadio = card.querySelector('.segmented-control input:checked, .tier-mode-toggle input:checked')
      var mode = modeRadio ? modeRadio.value : 'flat'
      var rule
      if (mode === 'tiered') {
        rule = {}
        var wasTiered = card.querySelector('.pricing-grids-container.is-split')
        for (var tier of ['peak', 'offpeak']) {
          var fields = collectTierFromFields(card, tier)
          if (!wasTiered || Object.keys(fields).length || card.querySelector('[data-existing-tier="' + tier + '"]')) {
            rule[tier] = fields
          }
        }
      } else {
        rule = collectTierFromFields(card, 'flat')
      }
      var currency = card.querySelector('.model-currency').value
      if (currencies.includes(currency)) rule.currency = currency
      result[name] = rule
    })
    return result
  }

  async function openPricingModal() {
    try {
      var resp = await fetch('/api/token-usage-stats/pricing', { cache: 'no-store' })
      if (!resp.ok) throw new Error('HTTP ' + resp.status)
      populateModalForm(await resp.json())
      $('pricingModal').hidden = false
      $('closePricingModal').focus()
    } catch (e) {
      showToast('读取价格配置失败，请重试：' + String(e), true)
    }
  }

  function closePricingModal() {
    $('pricingModal').hidden = true
    $('openPricingModal').focus()
  }

  function populateModalForm(data) {
    var ps = data && data.peakSchedule
    var pricing = data && data.pricing
    if (!ps || typeof ps.weekendOffpeak !== 'boolean' || !Array.isArray(ps.intervals) || !pricing || typeof pricing !== 'object' || Array.isArray(pricing)) {
      throw new Error('价格配置响应格式不正确')
    }
    $('weekendOffpeak').checked = ps.weekendOffpeak
    renderIntervals(ps.intervals)
    renderModelCards(pricing)
  }

  $('addIntervalBtn').addEventListener('click', function () {
    var res = collectIntervals()
    res.intervals.push({ start: '09:00', end: '12:00' })
    renderIntervals(res.intervals)
  })

  $('addModelBtn').addEventListener('click', function () {
    var list = collectPricing()
    var newKey = 'custom-model-' + (Object.keys(list).length + 1)
    var newEntry = {
      uncachedInputPerMillion: 2.0,
      cacheReadPerMillion: 0.5,
      cacheWritePerMillion: 0,
      outputPerMillion: 8.0,
    }
    // 将新添加的模型排在最前面
    var updated = Object.create(null)
    updated[newKey] = newEntry
    for (var k in list) {
      if (Object.prototype.hasOwnProperty.call(list, k)) {
        updated[k] = list[k]
      }
    }
    renderModelCards(updated)

    // 自动聚焦新模型卡片的输入框并全选名称，提升输入体验
    setTimeout(function () {
      var firstInput = document.querySelector('#modelList .model-card:first-child .model-name-input')
      if (firstInput) {
        firstInput.focus()
        firstInput.select()
        firstInput.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 40)
  })

  $('resetDefaultBtn').addEventListener('click', function () {
    if (confirm('确认恢复官方默认价格与时段配置吗？')) {
      populateModalForm(defaultPricingConfig)
    }
  })

  $('savePricingBtn').addEventListener('click', async function () {
    var saveButton = $('savePricingBtn')
    if (saveButton.disabled) return
    var weekendOffpeak = $('weekendOffpeak').checked
    var intervalResult = collectIntervals()

    // 检查是否有任何模型处于分时峰谷计价模式
    var hasTieredModel = false
    var cards = document.querySelectorAll('#modelList .model-card')
    cards.forEach(function (card) {
      var modeRadio = card.querySelector('.segmented-control input:checked, .tier-mode-toggle input:checked')
      if (modeRadio && modeRadio.value === 'tiered') hasTieredModel = true
    })

    // 如果有时段输入不合法：高亮标红并平滑滚动到出错位置
    if (intervalResult.hasInvalid) {
      var firstInvalid = document.querySelector('#intervalsList .input-invalid')
      if (firstInvalid) {
        firstInvalid.focus()
        firstInvalid.select()
        firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      showToast('高峰时段格式错误，已自动定位标红输入框，请输入正确时间（如 09:00）', true)
      return
    }

    // 校验模型名称是否填入
    var nameInputs = document.querySelectorAll('#modelList .model-name-input')
    for (var i = 0; i < nameInputs.length; i++) {
      var inp = nameInputs[i]
      inp.classList.remove('input-invalid')
      if (!inp.value.trim()) {
        inp.classList.add('input-invalid')
        inp.focus()
        inp.scrollIntoView({ behavior: 'smooth', block: 'center' })
        showToast('模型名称不能为空，请填写标红的模型名称', true)
        return
      }
    }

    var pricing = collectPricing()
    var payload = {
      peakSchedule: {
        weekendOffpeak: weekendOffpeak,
        intervals: intervalResult.intervals
      },
      pricing: pricing
    }

    saveButton.disabled = true
    try {
      var resp = await fetch('/api/token-usage-stats/pricing', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
      })
      var res = await resp.json()
      if (resp.ok && res.ok) {
        showToast('✅ 价格策略已保存并立即生效！', false)
        closePricingModal()
        load()
      } else {
        showToast('保存失败：' + (res.error || '未知错误'), true)
      }
    } catch (err) {
      showToast('网络保存失败：' + String(err), true)
    } finally {
      saveButton.disabled = false
    }
  })

  $('openPricingModal').addEventListener('click', openPricingModal)
  $('closePricingModal').addEventListener('click', closePricingModal)
  $('cancelPricingBtn').addEventListener('click', closePricingModal)
  $('pricingModal').addEventListener('click', function (e) {
    if (e.target === $('pricingModal')) closePricingModal()
  })

  initChartTabs()
  $('refresh').addEventListener('click', load)
  $('range').addEventListener('change', load)
  $('granularity').addEventListener('change', load)
  $('model').addEventListener('change', load)
  $('rankingCurrency').addEventListener('change', renderSelectedRanking)
  load()
  setInterval(load, 10000)
})()
</script>
</body>
</html>
`
}
