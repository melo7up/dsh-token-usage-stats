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
		const stylesheet = "._7MCXOW_root{box-sizing:border-box;width:100%;min-width:0;height:36px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border:none;border-radius:8px;align-items:center;gap:8px;margin-bottom:4px;padding:0 8px;text-decoration:none;display:flex}._7MCXOW_root:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}._7MCXOW_root:focus-visible{outline:2px solid var(--dsw-alias-accent,#2563eb);outline-offset:-2px}._7MCXOW_label{white-space:nowrap;text-overflow:ellipsis;min-width:0;overflow:hidden}._7MCXOW_railOnly{border-radius:50%;justify-content:center;width:36px;height:36px;margin-bottom:0;padding:0}._7MCXOW_dialog[role=dialog]{width:min(1080px,100%)}._7MCXOW_dialogBody{overflow:hidden}._7MCXOW_frame{box-sizing:border-box;background:var(--dsw-alias-bg-layer-2,#fff);border:0;width:100%;height:min(70vh,640px);min-height:360px;display:block}._7MCXOW_updateButton{border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md,8px);min-height:36px;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;background:0 0;padding:0 14px}._7MCXOW_updateButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}._7MCXOW_updateButton:disabled{opacity:.5;cursor:not-allowed}._7MCXOW_updatePrimary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}._7MCXOW_updatePrimary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}._7MCXOW_updateDialog{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md,8px);background:var(--dsw-alias-bg-layer-2);width:min(420px,100% - 32px);color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;padding:20px}._7MCXOW_updateDialog::backdrop{backdrop-filter:blur(3px)}._7MCXOW_updateDialog h3{margin:0}._7MCXOW_updateActions{flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:20px;display:flex}._7MCXOW_updateReceipt{color:var(--dsw-alias-label-secondary);margin-inline-start:8px;font-size:13px}";
		var TokenUsageStatsAction_module_css_default = {
			"dialog": "_7MCXOW_dialog",
			"dialogBody": "_7MCXOW_dialogBody",
			"frame": "_7MCXOW_frame",
			"label": "_7MCXOW_label",
			"railOnly": "_7MCXOW_railOnly",
			"root": "_7MCXOW_root",
			"updateActions": "_7MCXOW_updateActions",
			"updateButton": "_7MCXOW_updateButton",
			"updateDialog": "_7MCXOW_updateDialog",
			"updatePrimary": "_7MCXOW_updatePrimary",
			"updateReceipt": "_7MCXOW_updateReceipt"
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
		//#region lib/types/update-channel.js
		const PACKAGE_NAME = "dsh-token-usage-stats";
		const GITHUB_REPOSITORY = "melo7up/dsh-token-usage-stats";
		const UPDATE_CHECK_PATH = "/api/token-usage-stats/github-update";
		function githubInstallSpec(commit) {
			if (!/^[0-9a-f]{40}$/i.test(commit)) throw new Error("Invalid Git commit");
			return `github:${GITHUB_REPOSITORY}#${commit}`;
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
			dialogTitle: "Token 用量统计",
			checkGitHub: "检查 GitHub 更新",
			checking: "正在检查 GitHub 标签…",
			checkFailed: "没能完成 GitHub 检查。",
			retryUpdateCheck: "重试",
			current: "GitHub 没有更新的稳定版。",
			available: "发现 v{version}。",
			incompatible: "v{version} 要求 DSH {range}，当前 DSH 无法安装。",
			updateUnsupported: "当前 DSH 不支持在这里安装 Git 更新。",
			notAllowed: "当前连接没有插件更新权限。",
			pinRequired: "更新前需要从 melo7up 仓库的完整提交安装，不能使用本地包、分支或标签作为安装来源。",
			confirmNotice: "更新会短暂停用插件；安装失败时，DSH 会尝试恢复旧版。",
			confirmUpdate: "确认更新",
			applying: "正在更新到 v{version}…",
			updated: "已更新到 v{version}。",
			restart: "已安装 v{version}，重启 DSH 后生效。",
			restored: "未能更新到 v{version}，DSH 已恢复旧版。",
			restoreRestart: "未能更新到 v{version}，已重新安装旧版，重启 DSH 后生效。",
			failed: "未能更新到 v{version}，请查看插件状态。",
			restoreFailed: "未能更新到 v{version}，DSH 未能恢复旧版。",
			sourceChanged: "当前版本或来源已改变，未执行更新。请重新检查。",
			unknown: "未收到 v{version} 的更新结果，请查看插件状态。"
		};
		/** English dictionary, key-identical to the Chinese source of truth. */
		const en = {
			label: "Usage",
			open: "Open token usage dashboard",
			close: "Close",
			dialogTitle: "Token usage",
			checkGitHub: "Check GitHub updates",
			checking: "Checking GitHub tags…",
			checkFailed: "Could not check GitHub.",
			retryUpdateCheck: "Retry",
			current: "There is no newer stable version on GitHub.",
			available: "v{version} is available.",
			incompatible: "v{version} requires DSH {range} and cannot install on this DSH version.",
			updateUnsupported: "This DSH version does not support installing Git updates here.",
			notAllowed: "This connection does not have permission to update plugins.",
			pinRequired: "Install from a full commit of the melo7up repository, not from a local package, branch, or tag, to enable updates.",
			confirmNotice: "The plugin will briefly stop. DSH will try to restore the previous version if installation fails.",
			confirmUpdate: "Confirm update",
			applying: "Updating to v{version}…",
			updated: "Updated to v{version}.",
			restart: "Installed v{version}. Restart DSH to apply it.",
			restored: "Could not update to v{version}. DSH restored the previous version.",
			restoreRestart: "Could not update to v{version}. DSH reinstalled the previous version; restart to apply it.",
			failed: "Could not update to v{version}. Check the plugin status.",
			restoreFailed: "Could not update to v{version}. DSH could not restore the previous version.",
			sourceChanged: "The installed version or source changed. Nothing was updated. Check again.",
			unknown: "The result of updating to v{version} is unknown. Check the plugin status."
		};
		//#endregion
		//#region lib/types/client/update-operation.js
		async function pinnedSource(manager, version) {
			const answer = await manager.listBundles({ names: [PACKAGE_NAME] });
			if (!answer.ok) throw new Error("Cannot read plugin source");
			const bundle = answer.value.find((item) => item.name === PACKAGE_NAME);
			const source = bundle?.source;
			if (!bundle?.installed || bundle.version !== version || bundle.update !== "git" || !source) return;
			return /^(?:github:|(?:git\+)?https:\/\/github\.com\/|(?:git\+)?ssh:\/\/git@github\.com\/|git@github\.com:)melo7up\/dsh-token-usage-stats(?:\.git)?#[a-f0-9]{40}$/i.test(source) ? source : void 0;
		}
		/** Called only by the confirmation button; recheck the source before asking DSH to mutate anything. */
		async function applyUpdate(manager, offer) {
			const { installed, source, version, commit } = offer;
			try {
				if (await pinnedSource(manager, installed) !== source) return {
					status: "sourceChanged",
					version
				};
				const reply = await manager.updateBundle(PACKAGE_NAME, version, { spec: githubInstallSpec(commit) });
				if (!reply.ok) return {
					status: reply.error?.code === "remote-access/denied" ? "notAllowed" : reply.error?.code === "gateway/service-unavailable" ? "updateUnsupported" : "unknown",
					version
				};
				const { step, result, restore } = reply.value;
				if (step === "install" && result.application === "applied") return {
					status: "updated",
					version
				};
				if (step === "install" && result.application === "restart-required") return {
					status: "restart",
					version
				};
				const code = result.error?.code;
				return {
					status: !restore ? "failed" : restore.application === "applied" ? "restored" : restore.application === "restart-required" ? "restoreRestart" : "restoreFailed",
					version,
					...code ? { code } : {}
				};
			} catch {
				return {
					status: "unknown",
					version
				};
			}
		}
		function createReceiptStore() {
			let receipt = null;
			const listeners = /* @__PURE__ */ new Set();
			return {
				read: () => receipt,
				write(next) {
					receipt = next;
					for (const listener of listeners) listener();
				},
				subscribe(listener) {
					listeners.add(listener);
					return () => {
						listeners.delete(listener);
					};
				}
			};
		}
		const key = Symbol.for("melo7up.dsh-token-usage-stats.update-receipt");
		/** The window retains the receipt while DSH unloads and reloads the package, not across page reloads. */
		function receiptStore() {
			const browser = window;
			return browser[key] ??= createReceiptStore();
		}
		//#endregion
		//#region lib/types/client/GitHubUpdateAction.js
		function registerGitHubUpdateAction(ctx) {
			const slots = ctx.slots;
			slots.inject("plugins.detail.actions", () => slots.register({
				name: "plugins.detail.actions",
				id: "token-usage-stats/github-update",
				locale: NS
			}, (props) => {
				const { subject } = props;
				if (subject.kind !== "bundle" || subject.pkg.name !== "dsh-token-usage-stats" || !subject.pkg.installed || !subject.pkg.version) return null;
				const manager = ctx.get("remote:pluginManager");
				const navigation = ctx.get("pluginNavigation");
				return (0, react_jsx_runtime.jsx)(GitHubUpdateAction, {
					installed: subject.pkg.version,
					manager,
					navigation,
					...props
				}, subject.pkg.version);
			}));
		}
		function GitHubUpdateAction({ installed, manager, navigation, useRemoteAccess = () => false, t }) {
			const mayRead = useRemoteAccess("pluginManager/listBundles");
			const mayUpdate = useRemoteAccess("pluginManager/updateBundle");
			const supported = typeof manager?.listBundles === "function" && typeof manager?.updateBundle === "function";
			const store = receiptStore();
			const receipt = (0, react.useSyncExternalStore)(store.subscribe, store.read);
			const applying = receipt?.status === "applying";
			const [check, setCheck] = (0, react.useState)({ status: "checking" });
			const request = (0, react.useRef)(void 0);
			const dialog = (0, react.useRef)(null);
			const title = (0, react.useId)();
			(0, react.useEffect)(() => () => {
				request.current?.abort();
			}, []);
			function startCheck() {
				if (store.read()?.status === "applying") return;
				store.write(null);
				request.current?.abort();
				const controller = new AbortController();
				request.current = controller;
				setCheck({ status: "checking" });
				if (!dialog.current?.open) dialog.current?.showModal();
				(async () => {
					try {
						const url = `${UPDATE_CHECK_PATH}?${new URLSearchParams({ installed })}`;
						const answer = await fetch(url, {
							signal: controller.signal,
							cache: "no-store"
						});
						if (!answer.ok) throw new Error("GitHub update check failed");
						const report = await answer.json();
						const source = report.status === "available" && mayRead && mayUpdate && supported ? await pinnedSource(manager, installed) : void 0;
						if (!controller.signal.aborted) setCheck(source ? {
							...report,
							source
						} : report);
					} catch {
						if (!controller.signal.aborted) setCheck({ status: "checkFailed" });
					}
				})();
			}
			function confirm() {
				if (store.read()?.status === "applying" || !mayRead || !mayUpdate || !supported || check.status !== "available" || !check.source) return;
				const { version, commit, source } = check;
				store.write({
					status: "applying",
					version
				});
				applyUpdate(manager, {
					installed,
					source,
					version,
					commit
				}).then((result) => {
					store.write(result);
					if (result.status === "updated" || result.status === "restored" || result.status === "restart" || result.status === "restoreRestart") navigation?.openBundle(PACKAGE_NAME);
				});
			}
			const updateMessage = receipt ? t(receipt.status, { version: receipt.version }) : void 0;
			const canConfirm = receipt === null && check.status === "available" && check.source && mayRead && mayUpdate && supported;
			return (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				(0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: TokenUsageStatsAction_module_css_default.updateButton,
					"aria-haspopup": "dialog",
					onClick: startCheck,
					disabled: applying,
					children: applying ? t("applying", { version: receipt.version }) : t("checkGitHub")
				}),
				receipt && !applying && (0, react_jsx_runtime.jsx)("span", {
					className: TokenUsageStatsAction_module_css_default.updateReceipt,
					role: "status",
					children: updateMessage
				}),
				(0, react_jsx_runtime.jsxs)("dialog", {
					ref: dialog,
					className: TokenUsageStatsAction_module_css_default.updateDialog,
					"aria-labelledby": title,
					onClose: () => request.current?.abort(),
					children: [
						(0, react_jsx_runtime.jsx)("h3", {
							id: title,
							children: t("checkGitHub")
						}),
						(0, react_jsx_runtime.jsxs)("p", { children: [
							GITHUB_REPOSITORY,
							" · v",
							installed
						] }),
						(0, react_jsx_runtime.jsx)("div", {
							role: "status",
							children: receipt ? (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [updateMessage, receipt.code ? (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								" (",
								receipt.code,
								")"
							] }) : null] }) : check.status === "incompatible" ? t("incompatible", {
								version: check.version,
								range: check.range
							}) : check.status === "available" ? (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
								(0, react_jsx_runtime.jsx)("p", { children: t("available", { version: check.version }) }),
								(0, react_jsx_runtime.jsx)("p", { children: (0, react_jsx_runtime.jsx)("code", { children: check.commit }) }),
								(0, react_jsx_runtime.jsx)("p", { children: t(!supported ? "updateUnsupported" : !mayRead || !mayUpdate ? "notAllowed" : check.source ? "confirmNotice" : "pinRequired") })
							] }) : t(check.status)
						}),
						(0, react_jsx_runtime.jsxs)("div", {
							className: TokenUsageStatsAction_module_css_default.updateActions,
							children: [
								(0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: TokenUsageStatsAction_module_css_default.updateButton,
									onClick: () => dialog.current?.close(),
									autoFocus: true,
									children: t("close")
								}),
								receipt === null && check.status === "checkFailed" && (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: TokenUsageStatsAction_module_css_default.updateButton,
									onClick: startCheck,
									children: t("retryUpdateCheck")
								}),
								canConfirm && (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: `${TokenUsageStatsAction_module_css_default.updateButton} ${TokenUsageStatsAction_module_css_default.updatePrimary}`,
									onClick: confirm,
									children: t("confirmUpdate")
								})
							]
						})
					]
				})
			] });
		}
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
			registerGitHubUpdateAction(ctx);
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