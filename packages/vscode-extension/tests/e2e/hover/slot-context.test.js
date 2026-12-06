const nodeAssert = require("node:assert")

const { openFixture, eventually, posOf, firstHoverValue } = require("../utils/helpers")

describe("hover/slot-context", function () {
    it("shows the declared context property for slot attributes", async function () {
        const doc = await openFixture("hover", "slot-context.qk")
        const pos = posOf(doc, "!title", 1, -4)
        await eventually(
            async () => {
                const value = await firstHoverValue(doc, pos)
                nodeAssert.match(
                    value,
                    /property.*title.*string/s,
                    `slot context attribute hover should show the declared property, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                return value
            },
            {
                deadline: 20000,
                message: "slot context attribute hover did not appear"
            }
        )
    })

    it("keeps the static name attribute description on slot tags", async function () {
        const doc = await openFixture("hover", "slot-context.qk")
        const pos = posOf(doc, "name", 1, -2)
        await eventually(
            async () => {
                const value = await firstHoverValue(doc, pos)
                nodeAssert.match(
                    value,
                    /Specify the slot name/,
                    `slot name attribute hover should keep the slot attribute description, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                return value
            },
            {
                deadline: 20000,
                message: "slot name attribute description hover did not appear"
            }
        )
    })
})
