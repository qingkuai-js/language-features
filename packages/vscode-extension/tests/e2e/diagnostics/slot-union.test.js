const { openFixture, waitForNoErrors } = require("../utils/helpers")

describe("diagnostics/slot-union", function () {
    it("parent content can destructure a union of outlet contexts", async function () {
        await openFixture("diagnostics", "slot-union-child.qk")

        const doc = await openFixture("diagnostics", "slot-union-parent.qk")
        await waitForNoErrors(doc.uri)
    })

    it("union context supports discriminant narrowing", async function () {
        await openFixture("diagnostics", "slot-union-child.qk")

        const doc = await openFixture("diagnostics", "slot-union-narrow-parent.qk")
        await waitForNoErrors(doc.uri)
    })

    it("JSDoc output supports the normalized union", async function () {
        await openFixture("diagnostics", "slot-union-child-js.qk")

        const doc = await openFixture("diagnostics", "slot-union-parent-js.qk")
        await waitForNoErrors(doc.uri)
    })

    it("hand-written Meta.slots unions are normalized for the parent", async function () {
        await openFixture("diagnostics", "slot-declared-union-child.qk")

        const doc = await openFixture("diagnostics", "slot-declared-union-parent.qk")
        await waitForNoErrors(doc.uri)
    })
})
