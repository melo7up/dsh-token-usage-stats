window.__ModuleLoader__.load({
	id: "dsh-token-usage-stats",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react_jsx_runtime = require("react/jsx-runtime");
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		//#region \0dsh-css:/Users/taojian/code/dsh-token-usage-stats/src/client/TokenUsageStatsAction.module.css.mjs
		const stylesheet = "._7MCXOW_root{box-sizing:border-box;width:100%;min-width:0;height:36px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border:none;border-radius:8px;align-items:center;gap:8px;margin-bottom:4px;padding:0 8px;text-decoration:none;display:flex}._7MCXOW_root:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}._7MCXOW_root:focus-visible{outline:2px solid var(--dsw-alias-accent,#2563eb);outline-offset:-2px}._7MCXOW_label{white-space:nowrap;text-overflow:ellipsis;min-width:0;overflow:hidden}._7MCXOW_railOnly{border-radius:50%;justify-content:center;width:36px;height:36px;margin-bottom:0;padding:0}._7MCXOW_dialog[role=dialog]{width:min(1080px,100%)}._7MCXOW_dialogBody{overflow:hidden}._7MCXOW_frame{box-sizing:border-box;background:var(--dsw-alias-bg-layer-2,#fff);border:0;width:100%;height:min(70vh,640px);min-height:360px;display:block}";
		var TokenUsageStatsAction_module_css_default = {
			"dialog": "_7MCXOW_dialog",
			"dialogBody": "_7MCXOW_dialogBody",
			"frame": "_7MCXOW_frame",
			"label": "_7MCXOW_label",
			"railOnly": "_7MCXOW_railOnly",
			"root": "_7MCXOW_root"
		};
		//#endregion
		//#region lib/types/client/TokenUsageStatsAction.js
		/** Minimal bar-chart glyph used on the collapsed sidebar rail. */
		function ChartGlyph({ size }) {
			return (0, react_jsx_runtime.jsxs)("svg", {
				width: size,
				height: size,
				viewBox: "0 0 16 16",
				fill: "none",
				"aria-hidden": true,
				children: [
					(0, react_jsx_runtime.jsx)("path", {
						d: "M2.5 13.5V9.5H4V13.5H2.5Z",
						fill: "currentColor"
					}),
					(0, react_jsx_runtime.jsx)("path", {
						d: "M6 13.5V5.5H7.5V13.5H6Z",
						fill: "currentColor"
					}),
					(0, react_jsx_runtime.jsx)("path", {
						d: "M9.5 13.5V7.5H11V13.5H9.5Z",
						fill: "currentColor"
					}),
					(0, react_jsx_runtime.jsx)("path", {
						d: "M13 13.5V3H14.5V13.5H13Z",
						fill: "currentColor"
					}),
					(0, react_jsx_runtime.jsx)("path", {
						d: "M1.5 14.5H15V16H1.5V14.5Z",
						fill: "currentColor"
					})
				]
			});
		}
		/**
		* Sidebar footer trigger for the token usage dashboard. Clicking opens an
		* in-page modal that embeds the host-served dashboard page, so desktop users
		* stay in the same application window.
		* @param props - footer slot share (wide/rail state) plus the namespace translator.
		* @returns the trigger button and the controlled modal.
		*/
		function TokenUsageStatsAction({ wide, t }) {
			const [open, setOpen] = (0, react.useState)(false);
			const label = t("label");
			return (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: wide ? TokenUsageStatsAction_module_css_default.root : `${TokenUsageStatsAction_module_css_default.root} ${TokenUsageStatsAction_module_css_default.railOnly}`,
				"aria-label": t("open"),
				title: t("open"),
				onClick: () => {
					setOpen(true);
				},
				children: [(0, react_jsx_runtime.jsx)(ChartGlyph, { size: wide ? 14 : 18 }), wide ? (0, react_jsx_runtime.jsx)("span", {
					className: TokenUsageStatsAction_module_css_default.label,
					children: label
				}) : null]
			}), (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.Modal, {
				open,
				onClose: () => {
					setOpen(false);
				},
				title: t("dialogTitle"),
				closeLabel: t("close"),
				className: TokenUsageStatsAction_module_css_default.dialog ?? "",
				contentClassName: TokenUsageStatsAction_module_css_default.dialogBody ?? "",
				children: (0, react_jsx_runtime.jsx)("iframe", {
					src: "/token-usage-stats",
					title: t("dialogTitle"),
					className: TokenUsageStatsAction_module_css_default.frame
				})
			})] });
		}
		//#endregion
		//#region lib/types/client/locales.js
		/** `usageStats` namespace dictionaries. */
		/** Dictionary namespace owned by this plugin. */
		const NS = "usageStats";
		/** Simplified Chinese dictionary (the key-set source of truth). */
		const zh = {
			label: "用量统计",
			open: "打开 Token 用量统计面板",
			close: "关闭",
			dialogTitle: "Token 用量统计"
		};
		/** English dictionary, key-identical to the Chinese source of truth. */
		const en = {
			label: "Usage",
			open: "Open token usage dashboard",
			close: "Close",
			dialogTitle: "Token usage"
		};
		//#endregion
		//#region lib/types/client/index.js
		/** Required services for locale registration and the sidebar footer slot. */
		const inject = ["slots", "locale"];
		/**
		* Client plugin body: register the dictionaries and the footer action.
		* @param ctx - client root context.
		*/
		function apply(ctx) {
			ctx.effect(() => {
				const style = document.createElement("style");
				style.dataset.pluginCss = "dsh-token-usage-stats/client.js";
				style.textContent = stylesheet;
				const previous = document.querySelector("style[data-plugin-css=\"dsh-token-usage-stats/client.js\"]");
				if (previous) previous.replaceWith(style);
				else document.head.appendChild(style);
				return () => style.remove();
			}, "ui-token-usage-stats: stylesheet");
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "ui-token-usage-stats: dictionaries");
			ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
				name: "sidebar.footer.action",
				id: "token-usage-stats",
				order: 10,
				locale: NS
			}, TokenUsageStatsAction));
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map