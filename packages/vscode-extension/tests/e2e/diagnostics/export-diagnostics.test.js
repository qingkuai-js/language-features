const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, diagnosticsOf, waitForNoErrors } = require("../utils/helpers")

/** 等待指定文件出现至少一个 Error 级诊断，返回命中诊断 */
async function waitForError(uri, message) {
    return eventually(
        () => {
            const errs = diagnosticsOf(uri).filter(
                d => d.severity === vscode.DiagnosticSeverity.Error
            )
            nodeAssert.ok(errs.length > 0, message)
            return errs
        },
        { message: message + " (did not arrive before timeout)" }
    )
}

describe("diagnostics/export-validation", function () {
    it("exporting a locally declared type should error", async function () {
        const doc = await openFixture("diagnostics", "export-type.qk")
        const errs = await waitForError(doc.uri, "type export should produce a diagnostic")
        nodeAssert.ok(
            errs.some(d => /cannot be exported from a component/.test(d.message)),
            `should report the type cannot be exported, got: ${JSON.stringify(errs.map(d => d.message))}`
        )
    })

    it("exporting an imported type from a JS component should error", async function () {
        const doc = await openFixture("diagnostics", "export-js-type.qk")
        const errs = await waitForError(doc.uri, "JS type export should produce a diagnostic")
        nodeAssert.ok(
            errs.some(d => /cannot be exported from a component/.test(d.message)),
            `should report the imported type cannot be exported, got: ${JSON.stringify(errs.map(d => d.message))}`
        )
    })

    it("exporting an undeclared identifier should error", async function () {
        const doc = await openFixture("diagnostics", "export-undeclared.qk")
        const errs = await waitForError(doc.uri, "undeclared export should produce a diagnostic")
        nodeAssert.ok(
            errs.some(d => /No value exists in scope/.test(d.message)),
            `should report the export name has no value in scope, got: ${JSON.stringify(errs.map(d => d.message))}`
        )
    })

    it("exporting a declared value should not error", async function () {
        // 先让同目录的报错样例产生诊断，确认语言服务已经在该窗口出诊断
        const errorDoc = await openFixture("diagnostics", "export-type.qk")
        await waitForError(errorDoc.uri, "export diagnostics should be active")

        const doc = await openFixture("diagnostics", "export-value-ok.qk")
        await waitForNoErrors(doc.uri)
    })

    it("duplicate export names should error", async function () {
        const doc = await openFixture("diagnostics", "export-duplicate.qk")
        const errs = await waitForError(
            doc.uri,
            "duplicate export names should produce a diagnostic"
        )
        nodeAssert.ok(
            errs.some(d => /multiple properties with the same name/.test(d.message)),
            `should report duplicate exported names, got: ${JSON.stringify(errs.map(d => d.message))}`
        )
    })

    it("export declarations with syntax errors should error", async function () {
        const doc = await openFixture("diagnostics", "export-malformed.qk")
        const errs = await waitForError(
            doc.uri,
            "malformed export declarations should produce a diagnostic"
        )
        nodeAssert.ok(
            errs.some(d => /Identifier expected|',' expected|';' expected/.test(d.message)),
            `should report the export syntax error, got: ${JSON.stringify(errs.map(d => d.message))}`
        )
    })
})
