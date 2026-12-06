const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, posOf, eventually, labelOf } = require("../utils/helpers")

describe("completions/reexport-component", function () {
    it("re-exported component stays without an import edit when already imported", async function () {
        const doc = await openFixture("completions", "reexport-app.qk")
        const pos = posOf(doc, "<ReexportKid", 1, -3)

        const hit = await eventually(
            async () => {
                const list = await vscode.commands.executeCommand(
                    "vscode.executeCompletionItemProvider",
                    doc.uri,
                    pos
                )
                const item = list.items.find(i => labelOf(i) === "ReexportKid")
                nodeAssert.ok(
                    item,
                    `re-exported component completion should include 'ReexportKid', got: ${JSON.stringify(list.items.map(labelOf))}`
                )
                return item
            },
            { message: "re-exported component completion did not appear" }
        )

        nodeAssert.ok(
            !(hit.additionalTextEdits || []).length,
            `imported re-exported component should not carry an import edit, got: ${JSON.stringify(hit.additionalTextEdits)}`
        )
    })

    it("unimported re-exported component uses the re-export import path", async function () {
        const doc = await openFixture("completions", "reexport-unimported.qk")
        const pos = posOf(doc, "ReexportKid", 1, -1)

        await eventually(
            async () => {
                const list = await vscode.commands.executeCommand(
                    "vscode.executeCompletionItemProvider",
                    doc.uri,
                    pos
                )
                const item = list.items.find(i => labelOf(i) === "ReexportKid")
                nodeAssert.ok(
                    item,
                    `re-exported component completion should include 'ReexportKid', got: ${JSON.stringify(list.items.map(labelOf))}`
                )
                const edits = item.additionalTextEdits || []
                nodeAssert.ok(
                    edits.length > 0,
                    `unimported re-exported component should carry an import edit, got: ${JSON.stringify(edits)}`
                )
                nodeAssert.match(
                    edits[0].newText,
                    /import \{ ReexportKid \} from "\.\/reexport-ui(\.js)?"/,
                    `auto import should use the re-export module path, got: ${JSON.stringify(edits[0].newText)}`
                )
                return item
            },
            { message: "re-exported component auto-import completion did not appear" }
        )
    })
})
