const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, diagnosticsOf } = require("../utils/helpers")

/** 等待指定文件出现满足条件的 Error 级诊断 */
function waitForErrorMatching(doc, pattern, message) {
    return eventually(
        () => {
            const errs = diagnosticsOf(doc.uri).filter(
                d => d.severity === vscode.DiagnosticSeverity.Error && pattern.test(d.message)
            )
            nodeAssert.ok(errs.length > 0, message)
            return errs
        },
        { message: message + " (did not arrive before timeout)" }
    )
}

describe("diagnostics/export-unused", function () {
    it("erasing type exports does not leave unused import/type diagnostics", async function () {
        const doc = await openFixture("no-unused", "child.qk")

        // 两个类型导出各报一条 3005，说明擦除前的分类已完成
        await eventually(
            () => {
                const count = diagnosticsOf(doc.uri).filter(
                    d =>
                        d.severity === vscode.DiagnosticSeverity.Error &&
                        /cannot be exported from a component/.test(d.message)
                ).length
                nodeAssert.strictEqual(count, 2, "both type exports should be reported")
                return count
            },
            { message: "type export diagnostics timed out" }
        )

        const unused = diagnosticsOf(doc.uri).filter(d => /never (read|used)/.test(d.message))
        nodeAssert.deepStrictEqual(
            unused.map(d => d.message),
            [],
            `orphaned declarations should not be reported as unused, got: ${JSON.stringify(
                unused.map(d => d.message)
            )}`
        )
    })

    it("keeps genuine unused declarations reported", async function () {
        // 同目录 tsconfig 开启了 noUnusedLocals；无关的未使用局部变量仍应报错，
        // 证明测试环境确实开启了该检查，上一条用例的“无诊断”不是因为检查未生效
        const doc = await openFixture("no-unused", "control.qk")
        const errs = await waitForErrorMatching(
            doc,
            /never read/,
            "unrelated unused declaration should still be reported"
        )
        nodeAssert.ok(
            errs.some(d => /unusedLocal/.test(d.message)),
            `should report the unused local variable, got: ${JSON.stringify(errs.map(d => d.message))}`
        )
    })
})
