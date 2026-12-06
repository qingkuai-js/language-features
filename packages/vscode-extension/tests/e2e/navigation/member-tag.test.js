const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, eventually, posOf } = require("../utils/helpers")

// member-ui.ts 中 MemberUI 的导出在第 2 行，成员 MemberChild 位于第 3 行
const EXPORT_LINE = 2
const MEMBER_LINE = 3

describe("navigation/member-tag", function () {
    let app
    before(async function () {
        await openFixture("navigation", "member-child.qk")
        app = await openFixture("navigation", "member-app.qk")
    })

    async function definitionsOf(pos) {
        const defs = await vscode.commands.executeCommand(
            "vscode.executeDefinitionProvider",
            app.uri,
            pos
        )
        const locations = defs ? (Array.isArray(defs) ? defs : [defs]) : []
        return locations.map(l => ({
            path: (l.uri || l.targetUri).fsPath,
            line: (l.targetSelectionRange || l.range || l.targetRange).start.line
        }))
    }

    function assertDefinition(result, line, message) {
        nodeAssert.ok(
            result.some(item => item.path.endsWith("member-ui.ts") && item.line === line),
            `${message}, got: ` + JSON.stringify(result)
        )
    }

    it("leading identifier definition resolves to the namespace export", async function () {
        // 悬停在 MemberUI 内部，定义应落在导出的 MemberUI 标识符上
        const pos = posOf(app, "<MemberUI.MemberChild", 1, -17)
        await eventually(
            async () => {
                const result = await definitionsOf(pos)
                assertDefinition(result, EXPORT_LINE, "leading identifier definition should point to the exported MemberUI")
                return result
            },
            {
                deadline: 20000,
                message: "leading identifier definition did not appear"
            }
        )
    })

    it("component segment definition resolves through the member expression", async function () {
        // 悬停在组件本身 MemberChild 上，定义应落在对象字面量的成员属性上
        const pos = posOf(app, "<MemberUI.MemberChild", 1, -3)
        await eventually(
            async () => {
                const result = await definitionsOf(pos)
                assertDefinition(result, MEMBER_LINE, "component segment definition should point to the MemberChild property")
                return result
            },
            {
                deadline: 20000,
                message: "component segment definition did not appear"
            }
        )
    })

    it("closing tag name definition mirrors the start tag name", async function () {
        const pos = posOf(app, "</MemberUI.MemberChild", 1, -3)
        await eventually(
            async () => {
                const result = await definitionsOf(pos)
                assertDefinition(result, MEMBER_LINE, "closing tag name definition should point to the MemberChild property")
                return result
            },
            {
                deadline: 20000,
                message: "closing tag name definition did not appear"
            }
        )
    })

    it("closing tag name references resolve through the member expression", async function () {
        const pos = posOf(app, "</MemberUI.MemberChild", 1, -3)
        await eventually(
            async () => {
                const refs =
                    (await vscode.commands.executeCommand(
                        "vscode.executeReferenceProvider",
                        app.uri,
                        pos
                    )) || []
                nodeAssert.ok(
                    refs.some(
                        l => l.uri.fsPath.endsWith("member-ui.ts") && l.range.start.line === MEMBER_LINE
                    ),
                    "closing tag name references should include the MemberChild property, got: " +
                        JSON.stringify(refs.map(l => l.uri.fsPath + "@" + l.range.start.line))
                )
                return refs
            },
            {
                deadline: 20000,
                message: "closing tag name references did not appear"
            }
        )
    })
})
