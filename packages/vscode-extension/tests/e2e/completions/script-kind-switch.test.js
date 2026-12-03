const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, setDocText, completeAt, labelOf } = require("../utils/helpers")

describe("completions/script-kind-switch", function () {
    it("keeps the TypeScript server usable after the script language changes", async function () {
        const doc = await openFixture("completions", "script-kind-switch.qk")

        // 先触发一次编译，让该文件以 JS 进入 Program
        await vscode.commands.executeCommand(
            "vscode.executeCompletionItemProvider",
            doc.uri,
            doc.positionAt(doc.getText().indexOf("<div"))
        )

        // JS -> TS
        const tsText = '<lang-ts>\n    cons\n</lang-ts>\n\n<div>after</div>'
        await setDocText(doc, tsText)
        nodeAssert.strictEqual(doc.getText(), tsText)

        await eventually(
            async () => {
                const items = await completeAt(doc, tsText.indexOf("cons") + 4)
                nodeAssert.ok(
                    items.some(item => labelOf(item) === "console"),
                    `script completions should keep working after switching to lang-ts, got: ${JSON.stringify(items.map(labelOf).slice(0, 30))}`
                )
                return items
            },
            { message: "script completions after switching to lang-ts did not appear" }
        )

        // TS -> JS
        const jsText = "div\n"
        await setDocText(doc, jsText)

        await eventually(
            async () => {
                const items = await completeAt(doc, 3)
                nodeAssert.ok(
                    items.some(item => labelOf(item) === "div"),
                    `template completions should keep working after switching back to lang-js, got: ${JSON.stringify(items.map(labelOf).slice(0, 30))}`
                )
                return items
            },
            { message: "template completions after switching back to lang-js did not appear" }
        )
    })
})
