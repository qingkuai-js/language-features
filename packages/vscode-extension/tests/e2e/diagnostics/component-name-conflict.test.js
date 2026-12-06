const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, diagnosticsOf } = require("../utils/helpers")

describe("diagnostics/component-name-conflict", function () {
    it("reports a language-service warning when the component name is renamed", async function () {
        const doc = await openFixture("diagnostics", "component-name-conflict.qk")

        const warns = await eventually(
            () => {
                const list = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Warning
                )
                nodeAssert.ok(list.length > 0, "component name conflict warning should arrive")
                return list
            },
            { message: "component name conflict warning did not arrive" }
        )

        const hit = warns.find(d => d.code === 7003)
        nodeAssert.ok(
            hit,
            `should report warning 7003, got: ${JSON.stringify(warns.map(d => [d.code, d.message]))}`
        )
        nodeAssert.match(hit.message, /"ComponentNameConflict"/)
        nodeAssert.match(hit.message, /"ComponentNameConflict1"/)
        nodeAssert.deepStrictEqual(
            [hit.range.start.line, hit.range.start.character, hit.range.end.character],
            [1, 10, 31],
            `warning should point at the conflicting identifier, got: ${JSON.stringify(hit.range)}`
        )
    })
})
