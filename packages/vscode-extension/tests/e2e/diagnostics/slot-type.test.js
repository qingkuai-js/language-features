const vscode = require("vscode")
const nodeAssert = require("node:assert")

const {
    openFixture,
    eventually,
    diagnosticsOf,
    waitForNoErrors,
    setDocText
} = require("../utils/helpers")

describe("diagnostics/slot-type", function () {
    it("slot context accessing an undeclared member should error", async function () {
        await openFixture("diagnostics", "slot-child.qk")

        const doc = await openFixture("diagnostics", "slot-parent-bad.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d => /nopeMember/.test(d.message)),
                    `slot context undeclared member should report TS2339, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "slot context type error diagnostic did not arrive" }
        )
    })

    it("slot context accessing a declared member should not error", async function () {
        await openFixture("diagnostics", "slot-child.qk")

        const doc = await openFixture("diagnostics", "slot-parent-good.qk")
        await waitForNoErrors(doc.uri)
    })

    it("accepts a hand-written Meta slots contract", async function () {
        const doc = await openFixture("diagnostics", "slot-declared-child.qk")
        await waitForNoErrors(doc.uri)
    })

    it("treats inferred slots as optional", async function () {
        await openFixture("diagnostics", "slot-child.qk")

        const doc = await openFixture("diagnostics", "slot-inferred-parent-omit.qk")
        await waitForNoErrors(doc.uri)
    })

    it("requires parents to pass slots declared as required", async function () {
        await openFixture("diagnostics", "slot-required-child.qk")

        const doc = await openFixture("diagnostics", "slot-required-parent.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(
                        d =>
                            /Property 'main' is missing/.test(d.message) && d.range.start.line === 4
                    ),
                    `required slot omission should report on the component tag, got: ${JSON.stringify(errs.map(d => ({ message: d.message, line: d.range.start.line })))}`
                )
                return true
            },
            { message: "required slot omission diagnostic did not arrive" }
        )
    })

    it("accepts parents that pass declared required slots", async function () {
        await openFixture("diagnostics", "slot-required-child.qk")

        const doc = await openFixture("diagnostics", "slot-required-parent-good.qk")
        await waitForNoErrors(doc.uri)
    })

    it("treats slots declared optional as optional", async function () {
        const child = await openFixture("diagnostics", "slot-optional-child.qk")
        await waitForNoErrors(child.uri)

        const doc = await openFixture("diagnostics", "slot-optional-parent.qk")
        await waitForNoErrors(doc.uri)
    })

    it("exposes the declared slot context type to parents", async function () {
        await openFixture("diagnostics", "slot-declared-wider-child.qk")

        const doc = await openFixture("diagnostics", "slot-declared-wider-parent.qk")
        await waitForNoErrors(doc.uri)
    })

    it("reports a non-function slot declared in Meta", async function () {
        const doc = await openFixture("diagnostics", "slot-invalid-member.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d => /slot "main".*must be a function type/.test(d.message)),
                    `expected the invalid Meta slot diagnostic, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "invalid Meta slot diagnostic did not arrive" }
        )
    })

    it("reports slot functions without a single object context parameter", async function () {
        const doc = await openFixture("diagnostics", "slot-invalid-parameters.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                for (const name of [
                    "noParameter",
                    "twoParameters",
                    "nonObject",
                    "restParameter"
                ]) {
                    nodeAssert.ok(
                        errs.some(d =>
                            new RegExp(
                                `slot "${name}".*exactly one object context parameter`
                            ).test(d.message)
                        ),
                        `expected the invalid parameter shape of slot "${name}" to be reported, got: ${JSON.stringify(errs.map(d => d.message))}`
                    )
                }
                return true
            },
            { message: "invalid slot parameter shape diagnostics did not arrive" }
        )
    })

    it("reports slot outlet names that are not declared in Meta.slots", async function () {
        const doc = await openFixture("diagnostics", "slot-undeclared-name.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d =>
                        /slot "footer" is not declared in the component contract "Meta\.slots"/.test(
                            d.message
                        )
                    ),
                    `expected the undeclared slot diagnostic, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "undeclared slot diagnostic did not arrive" }
        )
    })

    it("reports declared required slots without a matching outlet", async function () {
        const doc = await openFixture("diagnostics", "slot-missing-outlet.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d =>
                        /slot "main" is declared.*no matching <slot> outlet/.test(d.message)
                    ),
                    `expected the missing outlet diagnostic, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                nodeAssert.ok(
                    !errs.some(d => /slot "footer" is declared/.test(d.message)),
                    "optional declared slot should not require an outlet"
                )
                return true
            },
            { message: "missing slot outlet diagnostic did not arrive" }
        )
    })

    it("keeps slot name sets open for index-signature contracts", async function () {
        const doc = await openFixture("diagnostics", "slot-index-signature.qk")
        await waitForNoErrors(doc.uri)
    })

    it("reports a name property declared in the slot context", async function () {
        const doc = await openFixture("diagnostics", "slot-reserved-name.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d =>
                        /context of slot "main" cannot declare a "name" property/.test(d.message)
                    ),
                    `expected the reserved slot context name diagnostic, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "reserved slot context name diagnostic did not arrive" }
        )
    })

    it("checks slot names even when Meta is generic", async function () {
        const doc = await openFixture("diagnostics", "slot-generic-names.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d => /slot "footer" is not declared/.test(d.message)),
                    `expected the undeclared slot diagnostic, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                nodeAssert.ok(
                    errs.some(d => /slot "main" is declared.*no matching/.test(d.message)),
                    `expected the missing outlet diagnostic, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "generic Meta slot name diagnostics did not arrive" }
        )
    })

    it("checks outlet contexts against the hand-written Meta slots constraint", async function () {
        const doc = await openFixture("diagnostics", "slot-declared-child-bad.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(
                        d =>
                            /does not exist in type/.test(d.message) ||
                            /Property 'declared' is missing/.test(d.message) ||
                            /not assignable/.test(d.message)
                    ),
                    `expected the outlet context to be checked against Meta.slots, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "slot outlet constraint diagnostic did not arrive" }
        )
    })

    it("reports missing context properties required by the Meta slots constraint", async function () {
        const doc = await openFixture("diagnostics", "slot-declared-child-missing.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d => /Property 'declared' is missing/.test(d.message)),
                    `expected the missing outlet context property to be reported, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "missing outlet context property diagnostic did not arrive" }
        )
    })

    it("accepts a hand-written Meta slots constraint in JSDoc", async function () {
        const doc = await openFixture("diagnostics", "slot-declared-child-js.qk")
        await waitForNoErrors(doc.uri)
    })

    it("reports an invalid Meta slot declared in JSDoc", async function () {
        const doc = await openFixture("diagnostics", "slot-invalid-member-js.qk")
        await setDocText(doc, doc.getText() + "\n")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d => /slot "main".*must be a function type/.test(d.message)),
                    `expected the invalid JSDoc Meta slot diagnostic, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "invalid JSDoc Meta slot diagnostic did not arrive" }
        )
    })

    it("accepts Meta slots declared with DeclareSlots", async function () {
        const child = await openFixture("diagnostics", "slot-declared-tool-child.qk")
        await waitForNoErrors(child.uri)

        const good = await openFixture("diagnostics", "slot-declared-tool-parent-good.qk")
        await waitForNoErrors(good.uri)

        const footer = await openFixture("diagnostics", "slot-declared-tool-parent-footer.qk")
        await waitForNoErrors(footer.uri)
    })

    it("reports undeclared members on DeclareSlots slot contexts", async function () {
        await openFixture("diagnostics", "slot-declared-tool-child.qk")

        const doc = await openFixture("diagnostics", "slot-declared-tool-parent-bad.qk")
        await eventually(
            () => {
                const errs = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.ok(
                    errs.some(d => /nope/.test(d.message)),
                    `expected an undeclared member error on the DeclareSlots context, got: ${JSON.stringify(errs.map(d => d.message))}`
                )
                return true
            },
            { message: "DeclareSlots context type error diagnostic did not arrive" }
        )
    })

    it("accepts JSDoc Meta slots declared with DeclareSlots", async function () {
        const child = await openFixture("diagnostics", "slot-declared-tool-js-child.qk")
        await waitForNoErrors(child.uri)

        const doc = await openFixture("diagnostics", "slot-declared-tool-js-parent.qk")
        await waitForNoErrors(doc.uri)
    })
})
