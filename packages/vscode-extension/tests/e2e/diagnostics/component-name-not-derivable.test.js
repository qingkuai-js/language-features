const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, diagnosticsOf } = require("../utils/helpers")

describe("diagnostics/component-name-not-derivable", function () {
    it("reports a file-level warning when the component name cannot be derived", async function () {
        const doc = await openFixture("diagnostics", "123.qk")

        const warns = await eventually(
            () => {
                const list = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Warning
                )
                nodeAssert.ok(list.length > 0, "component name warning should arrive")
                return list
            },
            { message: "component name fallback warning did not arrive" }
        )

        const hit = warns.find(d => d.code === 7004)
        nodeAssert.ok(
            hit,
            `should report warning 7004, got: ${JSON.stringify(warns.map(d => [d.code, d.message]))}`
        )
        nodeAssert.match(hit.message, /"Anonymous"/)
        nodeAssert.deepStrictEqual(
            [
                hit.range.start.line,
                hit.range.start.character,
                hit.range.end.line,
                hit.range.end.character
            ],
            [0, 0, 0, 0],
            `warning should be file-level, got: ${JSON.stringify(hit.range)}`
        )
    })
})
