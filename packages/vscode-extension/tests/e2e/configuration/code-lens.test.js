const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually } = require("../utils/helpers")

describe("configuration/code-lens", function () {
    it("provides slot lens by default, gone after additionalCodeLens removal", async function () {
        const doc = await openFixture("code-lens", "slot.qk")
        const config = vscode.workspace.getConfiguration("qingkuai")
        const lensCount = async () =>
            (
                (await vscode.commands.executeCommand(
                    "vscode.executeCodeLensProvider",
                    doc.uri,
                    100
                )) || []
            ).length

        const beforeCount = await lensCount()
        nodeAssert.ok(
            beforeCount > 0,
            `expected lenses under default config (slot included), got ${beforeCount}`
        )

        // 配置写工作区级（临时 workspace 内，随运行销毁）：调试流的测试窗口住在
        // 主 VSCode 实例里，Global 级会写进本机真实 settings.json
        try {
            await config.update("additionalCodeLens", [], vscode.ConfigurationTarget.Workspace)

            await eventually(async () => {
                const afterCount = await lensCount()
                nodeAssert.ok(
                    afterCount < beforeCount,
                    `lens count should decrease after removing additionalCodeLens (${beforeCount} -> ${afterCount})`
                )
                return true
            })
        } finally {
            // undefined 即移除工作区覆盖；调试收尾期此调用可能被取消，吞掉
            // 避免已结束的用例再抛（done() multiple times）
            await config
                .update("additionalCodeLens", undefined, vscode.ConfigurationTarget.Workspace)
                .catch(() => {})
        }
    })

    it("skips lenses on the Meta contract but keeps them on Props members", async function () {
        const doc = await openFixture("code-lens", "meta.qk")
        // 新版本 VSCode 的代码镜头开关在 js/ts 命名空间下，旧键同时写一份兜底
        const config = vscode.workspace.getConfiguration()

        try {
            await config.update(
                "js/ts.referencesCodeLens.enabled",
                true,
                vscode.ConfigurationTarget.Workspace
            )
            await config.update(
                "typescript.referencesCodeLens.enabled",
                true,
                vscode.ConfigurationTarget.Workspace
            )

            const lenses = await eventually(
                async () => {
                    const list =
                        (await vscode.commands.executeCommand(
                            "vscode.executeCodeLensProvider",
                            doc.uri,
                            100
                        )) || []
                    nodeAssert.ok(list.length > 0, `expected code lenses, got ${list.length}`)
                    return list
                },
                { message: "code lens readiness timeout" }
            )

            const lensOnLine = (word, linePart) =>
                lenses.some(lens => {
                    const lineText = doc.lineAt(lens.range.start.line).text
                    return (
                        lineText.includes(linePart) &&
                        lens.range.start.character === lineText.indexOf(word)
                    )
                })

            // Meta 契约类型及其成员不再生成引用镜头（引用只存在于生成代码，计数恒为 0）
            nodeAssert.ok(
                !lensOnLine("Meta", "interface Meta"),
                "the Meta declaration should not have a code lens"
            )
            nodeAssert.ok(
                !lensOnLine("props", "props: Props"),
                "the props member of Meta should not have a code lens"
            )
            nodeAssert.ok(
                !lensOnLine("refs", "refs:"),
                "the refs member of Meta should not have a code lens"
            )

            // 独立的 Props interface 及其属性仍有镜头，计数来自模板里的真实读取
            nodeAssert.ok(
                lensOnLine("Props", "interface Props"),
                "the Props interface should keep its code lens"
            )
            nodeAssert.ok(
                lensOnLine("title", "title: string"),
                "a used Props member should keep its code lens"
            )
            nodeAssert.ok(
                lensOnLine("unused", "unused?: string"),
                "an unused Props member should still keep its code lens"
            )

            // 只有 Meta 的脚本：导航树被过滤空后，组件级镜头仍需保留
            const metaOnlyDoc = await openFixture("code-lens", "meta-only.qk")
            const metaOnlyLenses = await eventually(
                async () => {
                    const list =
                        (await vscode.commands.executeCommand(
                            "vscode.executeCodeLensProvider",
                            metaOnlyDoc.uri,
                            100
                        )) || []
                    nodeAssert.ok(
                        list.length > 0,
                        "a Meta-only component should still provide the component lens"
                    )
                    return list
                },
                { message: "component lens readiness timeout" }
            )
            nodeAssert.ok(
                metaOnlyLenses.some(lens => {
                    const lineText = metaOnlyDoc.lineAt(lens.range.start.line).text
                    return (
                        lineText.includes("<lang-ts") &&
                        lens.range.start.character === lineText.indexOf("<lang-ts")
                    )
                }),
                "the component lens should remain on the <lang-ts> tag"
            )
            nodeAssert.ok(
                !metaOnlyLenses.some(lens =>
                    metaOnlyDoc.lineAt(lens.range.start.line).text.includes("interface Meta")
                ),
                "the Meta declaration should not have a lens in a Meta-only script"
            )
            nodeAssert.ok(
                !metaOnlyLenses.some(lens =>
                    metaOnlyDoc.lineAt(lens.range.start.line).text.includes("props: {")
                ),
                "the props member should not have a lens in a Meta-only script"
            )

            // type 别名形式的 Meta 声明同样被过滤
            const metaTypeDoc = await openFixture("code-lens", "meta-type.qk")
            const metaTypeLenses = await eventually(
                async () => {
                    const list =
                        (await vscode.commands.executeCommand(
                            "vscode.executeCodeLensProvider",
                            metaTypeDoc.uri,
                            100
                        )) || []
                    nodeAssert.ok(
                        list.length > 0,
                        "a type-alias Meta component should still provide the component lens"
                    )
                    return list
                },
                { message: "type-alias Meta lens readiness timeout" }
            )
            nodeAssert.ok(
                !metaTypeLenses.some(lens =>
                    metaTypeDoc.lineAt(lens.range.start.line).text.includes("type Meta")
                ),
                "a type-alias Meta declaration should not have a lens"
            )
        } finally {
            for (const key of [
                "js/ts.referencesCodeLens.enabled",
                "typescript.referencesCodeLens.enabled"
            ]) {
                await config
                    .update(key, undefined, vscode.ConfigurationTarget.Workspace)
                    .catch(() => {})
            }
        }
    })
})
