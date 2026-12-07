const nodeAssert = require("node:assert")

const { openFixture, labelOf, pollItems, setDocText } = require("../utils/helpers")

describe("completions/builtin-tag", function () {
    it("offers qk:spread for both qk and spread abbreviations", async function () {
        const doc = await openFixture("completions", "builtin-tag.qk")

        let items = await pollItems(doc, doc.getText().replace(/\n+$/, "").length, list =>
            list.some(item => labelOf(item) === "qk:spread")
        )
        let hit = items.find(item => labelOf(item) === "qk:spread")
        nodeAssert.ok(
            hit,
            `spread abbreviation should offer qk:spread, got: ${JSON.stringify(items.map(labelOf))}`
        )
        nodeAssert.strictEqual(hit.filterText, "qk:spread spread")

        await setDocText(doc, "qk")
        items = await pollItems(doc, 2, list => list.some(item => labelOf(item) === "qk:spread"))
        hit = items.find(item => labelOf(item) === "qk:spread")
        nodeAssert.ok(
            hit,
            `qk abbreviation should offer qk:spread, got: ${JSON.stringify(items.map(labelOf))}`
        )
        nodeAssert.strictEqual(hit.filterText, "qk:spread spread")
    })
})
