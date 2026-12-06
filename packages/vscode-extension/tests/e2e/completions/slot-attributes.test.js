const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, labelOf, completeAt } = require("../utils/helpers")

// 过滤 VS Code 自带的 text 类词补全，只保留语言服务返回的补全项
const lsItemsOf = items => items.filter(item => item.kind !== vscode.CompletionItemKind.Text)

async function pollComplete(doc, offset, cond, message) {
    return eventually(async () => {
        const items = await completeAt(doc, offset)
        nodeAssert.ok(cond(items), `${message}, got: ${JSON.stringify(items.map(labelOf))}`)
        return items
    })
}

describe("completions/slot-attributes", function () {
    it("offers declared slot context properties on outlet tags", async function () {
        const doc = await openFixture("completions", "slot-context-attrs.qk")
        const offset = doc.getText().indexOf("!foo") + 1

        const items = await pollComplete(
            doc,
            offset,
            list => list.some(item => labelOf(item) === "!active"),
            "should include the declared slot context property 'active'"
        )
        nodeAssert.ok(items.some(item => labelOf(item) === "!foo"))
    })

    it("offers JSDoc-declared slot context properties in JS components", async function () {
        const doc = await openFixture("completions", "slot-context-attrs-js.qk")
        const offset = doc.getText().indexOf("!foo") + 1

        await pollComplete(
            doc,
            offset,
            list => list.some(item => labelOf(item) === "!active"),
            "should include the JSDoc-declared slot context property 'active'"
        )
    })

    it("offers nothing when the slot context type is not declared", async function () {
        const warmup = await openFixture("completions", "slot-context-attrs.qk")
        await pollComplete(
            warmup,
            warmup.getText().indexOf("!foo") + 1,
            list => list.some(item => labelOf(item) === "!active"),
            "warmup: declared slot context completion"
        )

        const doc = await openFixture("completions", "slot-no-context.qk")
        const items = lsItemsOf(await completeAt(doc, doc.getText().indexOf("!foo") + 1))
        nodeAssert.strictEqual(
            items.length,
            0,
            `slot without declared context should not fall back to HTML attributes, got: ${JSON.stringify(items.map(labelOf))}`
        )
    })

    it("does not offer event attributes on outlet tags", async function () {
        const doc = await openFixture("completions", "slot-context-event.qk")
        const items = lsItemsOf(await completeAt(doc, doc.getText().indexOf("@c") + 1))
        nodeAssert.strictEqual(
            items.length,
            0,
            `event attributes are not supported on slot tags, got: ${JSON.stringify(items.map(labelOf))}`
        )
    })

    it("keeps the slot name attribute completion", async function () {
        const doc = await openFixture("completions", "slot-no-context.qk")
        const items = lsItemsOf(await completeAt(doc, doc.getText().indexOf('name="main"') + 1))
        nodeAssert.ok(
            items.some(item => labelOf(item) === "name"),
            `slot tags should still suggest the static name attribute, got: ${JSON.stringify(items.map(labelOf))}`
        )
    })
})
