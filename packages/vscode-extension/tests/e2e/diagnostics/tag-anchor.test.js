const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, diagnosticsOf, firstHoverValue } = require("../utils/helpers")

describe("diagnostics/tag-anchor", function () {
    it("missing attributes are reported on the component tag name", async function () {
        const doc = await openFixture("diagnostics", "tag-anchor.qk")
        const errs = await eventually(
            () => {
                const found = diagnosticsOf(doc.uri).filter(
                    d =>
                        d.severity === vscode.DiagnosticSeverity.Error &&
                        /Property '(?:label|bound)' is missing/.test(String(d.message))
                )
                nodeAssert.strictEqual(
                    found.length,
                    2,
                    `expected missing "label" and "bound" diagnostics, got ${JSON.stringify(
                        diagnosticsOf(doc.uri).map(d => d.message)
                    )}`
                )
                return found
            },
            { message: "missing attribute diagnostics did not arrive" }
        )

        // 诊断锚在标签名上（不含 `<`），长度等于标签名而不是生成对象的键名
        const text = doc.getText()
        const tagName = "TagAnchorChild"
        const nameStart = text.indexOf(`<${tagName}`) + 1
        const expectedRange = new vscode.Range(
            doc.positionAt(nameStart),
            doc.positionAt(nameStart + tagName.length)
        )
        for (const diagnostic of errs) {
            nodeAssert.ok(
                diagnostic.range.isEqual(expectedRange),
                `diagnostic should cover the component tag name, got ${diagnostic.range.start.line}:${diagnostic.range.start.character}-${diagnostic.range.end.line}:${diagnostic.range.end.character}`
            )
        }

        // 消息前缀给出成员路径：Meta["props"] / Meta["refs"]
        const messageOf = name =>
            String(
                errs.find(d => String(d.message).includes(`Property '${name}' is missing`)).message
            )
        nodeAssert.ok(
            messageOf("label").startsWith(`Meta["props"]: `),
            `missing prop message should start with the props member path, got: ${messageOf("label")}`
        )
        nodeAssert.ok(
            messageOf("bound").startsWith(`Meta["refs"]: `),
            `missing ref message should start with the refs member path, got: ${messageOf("bound")}`
        )

        // 悬停保持干净：展开的成员类型，不出现 Member 包装
        const hoverText = await eventually(
            async () => {
                const value = await firstHoverValue(doc, doc.positionAt(nameStart))
                nodeAssert.ok(
                    value.includes("props:"),
                    "hover should include the expanded props member"
                )
                return value
            },
            { message: "component tag hover did not arrive" }
        )
        nodeAssert.ok(
            !hoverText.includes("Member<"),
            `hover should not show the Member wrapper, got: ${hoverText}`
        )
    })

    it("attribute diagnostics are prefixed with the attribute path", async function () {
        const doc = await openFixture("diagnostics", "tag-anchor-attrs.qk")
        const errs = await eventually(
            () => {
                const found = diagnosticsOf(doc.uri).filter(
                    d => d.severity === vscode.DiagnosticSeverity.Error
                )
                nodeAssert.strictEqual(
                    found.length,
                    2,
                    `expected value type and excess attribute diagnostics, got ${JSON.stringify(
                        found.map(d => d.message)
                    )}`
                )
                return found
            },
            { message: "attribute diagnostics did not arrive" }
        )

        const messages = errs.map(d => String(d.message))
        nodeAssert.ok(
            messages.some(
                m => m.startsWith(`Meta["props"].label: `) && m.includes("not assignable")
            ),
            `value type error should be prefixed with the attribute path, got: ${JSON.stringify(messages)}`
        )
        nodeAssert.ok(
            messages.some(
                m => m.startsWith(`Meta["props"].nope: `) && m.includes("does not exist")
            ),
            `excess attribute should be prefixed with the attribute path, got: ${JSON.stringify(messages)}`
        )
    })
})
