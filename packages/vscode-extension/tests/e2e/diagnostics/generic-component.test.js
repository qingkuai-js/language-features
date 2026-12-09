const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, diagnosticsOf } = require("../utils/helpers")

describe("diagnostics/generic-component", function () {
    it("generic Meta components are type checked", async function () {
        const doc = await openFixture("diagnostics", "tag-anchor-generic.qk")
        const errs = await eventually(
            () => {
                const found = diagnosticsOf(doc.uri).filter(
                    d =>
                        d.severity === vscode.DiagnosticSeverity.Error &&
                        /Property 'list' is missing/.test(String(d.message))
                )
                nodeAssert.strictEqual(
                    found.length,
                    1,
                    `expected a missing "list" diagnostic, got ${JSON.stringify(
                        diagnosticsOf(doc.uri).map(d => d.message)
                    )}`
                )
                return found
            },
            { message: "generic component diagnostics did not arrive" }
        )

        const message = String(errs[0].message)
        nodeAssert.ok(
            message.includes("list: string[]"),
            `generic component check should use the instantiated props type, got: ${message}`
        )
    })
})
