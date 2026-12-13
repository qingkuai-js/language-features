const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, posOf, eventually } = require("../utils/helpers")

function fileNameOf(doc) {
    return doc.uri.fsPath.split("/").pop()
}

function lineOf(doc, search, occurrence = 1) {
    const text = doc.getText()
    let index = -1
    for (let i = 0; i < occurrence; i++) {
        index = text.indexOf(search, index + 1)
        nodeAssert.notStrictEqual(
            index,
            -1,
            `fixture should contain occurrence ${occurrence} of '${search}'`
        )
    }
    return doc.positionAt(index).line
}

async function definitionsAt(doc, search, occurrence, shift) {
    const items = await vscode.commands.executeCommand(
        "vscode.executeDefinitionProvider",
        doc.uri,
        posOf(doc, search, occurrence, shift)
    )
    return (Array.isArray(items) ? items : items ? [items] : [])
        .map(item => {
            const uri = item.targetUri || item.uri
            const range = item.targetSelectionRange || item.range
            return `${uri.fsPath.split("/").pop()}:${range.start.line}`
        })
        .sort()
}

describe("navigation/slot-union", function () {
    it("definition: normalized union context member → child outlet attribute", async function () {
        const child = await openFixture("navigation", "slot-union-nav-child.qk")
        const parent = await openFixture("navigation", "slot-union-nav-parent.qk")

        // 预热屏障：冷启动下导航链路渐进可用，等待首个定义返回后再进入断言
        await eventually(
            async () => {
                const defs = await definitionsAt(parent, "ctx.value", 1, -5)
                nodeAssert.ok(defs.length > 0, "warmup: normalized slot context definition")
            },
            { message: "normalized slot context navigation warmup timed out" }
        )

        nodeAssert.deepStrictEqual(await definitionsAt(parent, "ctx.value", 1, -5), [
            `${fileNameOf(child)}:${lineOf(child, "!value")}`
        ])
    })
})
