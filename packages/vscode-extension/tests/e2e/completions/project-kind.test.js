const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, posOf, eventually, labelOf } = require("../utils/helpers")

describe("completions/project-kind", function () {
    // 在无脚本块的模板文件中接受组件自动导入，返回应用编辑后的全文
    async function acceptAutoImport(folder) {
        const doc = await openFixture("project-kind", folder, "app.qk")
        const pos = posOf(doc, "KindChild", 1, -1)

        const hit = await eventually(
            async () => {
                const list = await vscode.commands.executeCommand(
                    "vscode.executeCompletionItemProvider",
                    doc.uri,
                    pos
                )
                const item = list.items.find(
                    i => labelOf(i) === "KindChild" && (i.additionalTextEdits || []).length > 0
                )
                nodeAssert.ok(
                    item,
                    `component completions should include 'KindChild' with an auto-import edit, got: ${JSON.stringify(list.items.map(labelOf))}`
                )
                return item
            },
            { message: "workspace component index readiness timeout" }
        )

        const mainText = typeof hit.insertText === "string" ? hit.insertText : hit.insertText?.value
        const rawRange = hit.range || hit.textEdit?.range || hit.textEdit?.replace
        const mainRange = Array.isArray(rawRange) ? rawRange[rawRange.length - 1] : rawRange
        nodeAssert.ok(mainText && mainRange, "component item should carry a main insert")

        const edit = new vscode.WorkspaceEdit()
        edit.replace(doc.uri, mainRange, mainText)
        for (const extra of hit.additionalTextEdits || []) {
            edit.replace(doc.uri, extra.range, extra.newText)
        }
        nodeAssert.ok(await vscode.workspace.applyEdit(edit), "acceptance edit should apply")
        return doc.getText()
    }

    it("creates a lang-ts script block in a tsconfig project", async function () {
        const text = await acceptAutoImport("ts")
        nodeAssert.match(
            text,
            /<lang-ts>\r?\n\s*import KindChild from "\.\/kind-child(?:\.qk)?"\s*;?\r?\n<\/lang-ts>/,
            `auto import should create a lang-ts block, got: ${JSON.stringify(text)}`
        )
        nodeAssert.ok(
            !/<lang-js>/.test(text),
            `should not create a lang-js block, got: ${JSON.stringify(text)}`
        )
    })

    it("creates a lang-js script block in a jsconfig project", async function () {
        const text = await acceptAutoImport("js")
        nodeAssert.match(
            text,
            /<lang-js>\r?\n\s*import KindChild from "\.\/kind-child(?:\.qk)?"\s*;?\r?\n<\/lang-js>/,
            `auto import should create a lang-js block, got: ${JSON.stringify(text)}`
        )
        nodeAssert.ok(
            !/<lang-ts>/.test(text),
            `should not create a lang-ts block, got: ${JSON.stringify(text)}`
        )
    })
})
