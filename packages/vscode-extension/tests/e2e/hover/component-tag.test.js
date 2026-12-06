const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, posOf, firstHoverValue } = require("../utils/helpers")

describe("hover/component-tag", function () {
    let app
    before(async function () {
        await openFixture("hover", "component-main.qk")
        app = await openFixture("hover", "component-app.qk")
    })

    it("imported component tag hover shows the native quick info signature", async function () {
        // 悬停在开始标签名 ComponentMain 内部
        const pos = posOf(app, "<ComponentMain", 1, -3)
        await eventually(
            async () => {
                const value = await firstHoverValue(app, pos)
                nodeAssert.match(
                    value,
                    /\(alias\) const ComponentMain: QingkuaiComponent</,
                    `component tag hover should be the native quick info, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                nodeAssert.match(
                    value,
                    /import ComponentMain/,
                    `component tag hover should keep the import line, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                return value
            },
            {
                deadline: 20000,
                message: "component tag type signature hover did not appear"
            }
        )
    })

    it("JavaScript component tag hover shows the native quick info signature", async function () {
        await openFixture("hover", "component-js-child.qk")
        const doc = await openFixture("hover", "component-js-app.qk")
        const pos = posOf(doc, "<ComponentJsChild", 1, -3)
        await eventually(
            async () => {
                const value = await firstHoverValue(doc, pos)
                nodeAssert.match(
                    value,
                    /\(alias\) const ComponentJsChild: QingkuaiComponent</,
                    `JS component tag hover should be the native quick info, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                return value
            },
            {
                deadline: 20000,
                message: "JS component tag type signature hover did not appear"
            }
        )
    })

    it("component prop hover shows (property) name: type", async function () {
        // 悬停在属性名 title 内部（! 之后）
        const pos = posOf(app, "!title", 1, -3)
        await eventually(
            async () => {
                const value = await firstHoverValue(app, pos)
                nodeAssert.match(
                    value,
                    /property.*title.*string/s,
                    `component prop hover should be in (property) title: string form, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                return value
            },
            {
                deadline: 20000,
                message: "component prop type hover did not appear"
            }
        )
    })

    it("unknown unimported component tag hover shows any", async function () {
        const doc = await openFixture("hover", "component-unknown.qk")
        const pos = posOf(doc, "<UnknownComp", 1, -3)

        await eventually(
            async () => {
                const value = await firstHoverValue(doc, pos)
                nodeAssert.match(
                    value,
                    /\bany\b/,
                    `unknown component tag hover should show any, got: ${JSON.stringify(value)}`
                )
                return value
            },
            { message: "unknown component tag hover did not show any" }
        )
    })

    it("end tag name hover covers the end tag name", async function () {
        const doc = await openFixture("hover", "component-end-tag.qk")
        const pos = posOf(doc, "</ComponentMain", 1, -3)

        await eventually(
            async () => {
                const hovers = await vscode.commands.executeCommand(
                    "vscode.executeHoverProvider",
                    doc.uri,
                    pos
                )
                const hit = (hovers || []).find(hover => {
                    const content = hover.contents && hover.contents[0]
                    const value =
                        typeof content === "string" ? content : (content && content.value) || ""
                    return value.trim()
                })
                nodeAssert.ok(hit, "end tag name hover should appear")

                const text = doc.getText()
                const endTagNameStart = text.indexOf("</ComponentMain") + 2
                const start = doc.positionAt(endTagNameStart)
                const end = doc.positionAt(endTagNameStart + "ComponentMain".length)
                const range = hit.range
                nodeAssert.deepStrictEqual(
                    [range.start.line, range.start.character, range.end.line, range.end.character],
                    [start.line, start.character, end.line, end.character],
                    `hover should cover the end tag name, got: ${JSON.stringify(range)}`
                )
                return hit
            },
            { message: "end tag name hover did not arrive" }
        )
    })
})
