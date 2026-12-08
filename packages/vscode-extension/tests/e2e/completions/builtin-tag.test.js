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

    it("offers built-in tag completions after a closing tag", async function () {
        const doc = await openFixture("completions", "builtin-tag.qk")
        const text = "<p>ok</p>spread"

        await setDocText(doc, text)
        const items = await pollItems(doc, text.length, list =>
            list.some(item => labelOf(item) === "qk:spread")
        )
        const hit = items.find(item => labelOf(item) === "qk:spread")
        nodeAssert.ok(
            hit,
            `text after a closing tag should offer qk:spread, got: ${JSON.stringify(items.map(labelOf))}`
        )
        nodeAssert.ok(hit.range, "qk:spread completion should have a replacement range")
        nodeAssert.deepStrictEqual(hit.range.start.character, 9)
        nodeAssert.deepStrictEqual(hit.range.end.character, 15)
    })

    it("offers component tag completions after a closing tag", async function () {
        const doc = await openFixture("completions", "builtin-tag.qk")
        const text = "<p>ok</p>AChild"

        await setDocText(doc, text)
        const items = await pollItems(
            doc,
            text.length,
            list => list.some(item => labelOf(item) === "AChild"),
            undefined,
            10000
        )
        const hit = items.find(item => labelOf(item) === "AChild")
        nodeAssert.ok(
            hit,
            `text after a closing tag should offer AChild, got: ${JSON.stringify(items.map(labelOf))}`
        )
        const range = hit.range || hit.textEdit?.range
        nodeAssert.ok(range, "AChild completion should have a replacement range")
        nodeAssert.deepStrictEqual(range.start.character, 9)
        nodeAssert.deepStrictEqual(range.end.character, 15)
    })
})
