const nodeAssert = require("node:assert")

const { openFixture, eventually, labelOf, completeAt } = require("../utils/helpers")

function insertTextOf(item) {
    if (item.textEdit) {
        const edit = item.textEdit
        return typeof edit === "string" ? edit : edit.newText
    }
    if (item.insertText) {
        return typeof item.insertText === "string" ? item.insertText : item.insertText.value
    }
    return null
}

describe("completions/component-attributes", function () {
    it("offers props resolved from the component usage position", async function () {
        const doc = await openFixture("completions", "component-attrs.qk")
        const text = doc.getText()
        const offset = text.indexOf("<ComponentAttrsChild ") + "<ComponentAttrsChild ".length

        const items = await eventually(
            async () => {
                const list = await completeAt(doc, offset)
                nodeAssert.ok(
                    list.some(item => labelOf(item) === "title"),
                    `should include the string prop 'title', got: ${JSON.stringify(list.map(labelOf))}`
                )
                return list
            },
            { message: "component attribute completion did not appear" }
        )

        const title = items.find(item => labelOf(item) === "title")
        nodeAssert.strictEqual(
            insertTextOf(title),
            'title="$1"',
            "string prop should insert an auto-quoted value"
        )
    })
})
