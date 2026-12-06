const vscode = require("vscode")
const nodePath = require("node:path")
const nodeAssert = require("node:assert")

const { openFixture, posOf, eventually, diagnosticsOf } = require("../utils/helpers")

function locationList(defs) {
    const list = defs ? (Array.isArray(defs) ? defs : [defs]) : []
    return list.map(l => {
        const uri = l.uri || l.targetUri
        const range = l.range || l.targetSelectionRange || l.targetRange
        return {
            file: nodePath.basename(uri.fsPath),
            fsPath: uri.fsPath,
            line: range.start.line,
            character: range.start.character
        }
    })
}

/** 等待跨文件索引就绪后执行 definition 请求 */
function definitionAt(doc, pos) {
    return eventually(
        async () => {
            const defs = await vscode.commands.executeCommand(
                "vscode.executeDefinitionProvider",
                doc.uri,
                pos
            )
            const list = locationList(defs)
            nodeAssert.ok(list.length > 0, "definition should not be empty")
            return list
        },
        { message: "definition request timed out" }
    )
}

function referencesAt(doc, pos) {
    return eventually(
        async () => {
            const refs =
                (await vscode.commands.executeCommand(
                    "vscode.executeReferenceProvider",
                    doc.uri,
                    pos
                )) || []
            nodeAssert.ok(refs.length > 0, "references should not be empty")
            return refs
        },
        { message: "references request timed out" }
    )
}

function hasParentUsage(refs) {
    return refs.some(l => l.uri.fsPath.endsWith("export-cases-parent.qk"))
}

describe("navigation/export-cases", function () {
    before(async function () {
        await openFixture("navigation", "export-cases-child.qk")
        await openFixture("navigation", "export-cases-parent.qk")
    })

    it("definition: plain named export", async function () {
        const parent = await openFixture("navigation", "export-cases-parent.qk")
        const defs = await definitionAt(parent, posOf(parent, "inst.plainValue", 1, -3))
        nodeAssert.ok(
            defs.some(d => d.file === "export-cases-child.qk"),
            `plain export definition should point to the child component, got: ${JSON.stringify(defs)}`
        )
    })

    it("definition: aliased export lands on the exported name", async function () {
        const parent = await openFixture("navigation", "export-cases-parent.qk")
        const defs = await definitionAt(parent, posOf(parent, "inst.exposedName", 1, -3))
        nodeAssert.ok(
            defs.some(d => d.file === "export-cases-child.qk"),
            `aliased export definition should point to the child component, got: ${JSON.stringify(defs)}`
        )
        nodeAssert.ok(
            defs.some(d => d.file === "export-cases-child.qk" && d.line === 6),
            `aliased export definition should land on the exported name ` +
                `(export { localValue as exposedName }), got: ${JSON.stringify(defs)}`
        )
    })

    it("definition: string-literal export name", async function () {
        const parent = await openFixture("navigation", "export-cases-parent.qk")
        const defs = await definitionAt(parent, posOf(parent, 'inst["x-y"]', 1, -3))
        nodeAssert.ok(
            defs.some(d => d.file === "export-cases-child.qk" && d.line === 8),
            `string-literal export definition should land on the exported name, got: ${JSON.stringify(defs)}`
        )
    })

    it("definition: declaration-site export", async function () {
        const parent = await openFixture("navigation", "export-cases-parent.qk")
        const defs = await definitionAt(parent, posOf(parent, "inst.declaredValue", 1, -3))
        nodeAssert.ok(
            defs.some(d => d.file === "export-cases-child.qk" && d.line === 9),
            `declaration-site export definition should land on the declaration, got: ${JSON.stringify(defs)}`
        )
    })

    it("definition: imported value export", async function () {
        const parent = await openFixture("navigation", "export-cases-parent.qk")
        const defs = await definitionAt(parent, posOf(parent, "inst.extValue", 1, -3))
        nodeAssert.ok(
            defs.some(d => d.file === "export-cases-child.qk" || d.file === "export-helper.ts"),
            `imported value export definition should reach the child import or the helper module, got: ${JSON.stringify(defs)}`
        )
    })

    it("definition: exported function declaration", async function () {
        const parent = await openFixture("navigation", "export-cases-parent.qk")
        const defs = await definitionAt(parent, posOf(parent, "inst.helperFn", 1, -3))
        nodeAssert.ok(
            defs.some(d => d.file === "export-cases-child.qk" && d.line === 11),
            `exported function definition should land on the function declaration, got: ${JSON.stringify(defs)}`
        )
    })

    it("references: plain exported name finds instance usage in parent", async function () {
        const child = await openFixture("navigation", "export-cases-child.qk")
        const refs = await referencesAt(child, posOf(child, "export { plainValue", 1, -3))
        nodeAssert.ok(
            hasParentUsage(refs),
            `references of plain exported name should include the parent usage, got: ` +
                JSON.stringify(
                    refs.map(l => nodePath.basename(l.uri.fsPath) + "@" + l.range.start.line)
                )
        )
    })

    it("references: aliased exported name finds instance usage in parent", async function () {
        const child = await openFixture("navigation", "export-cases-child.qk")
        const refs = await referencesAt(
            child,
            posOf(child, "export { localValue as exposedName", 1, -3)
        )
        nodeAssert.ok(
            hasParentUsage(refs),
            `references of aliased exported name should include the parent usage, got: ` +
                JSON.stringify(
                    refs.map(l => nodePath.basename(l.uri.fsPath) + "@" + l.range.start.line)
                )
        )
    })

    it("references: declaration-site exported name finds instance usage in parent", async function () {
        const child = await openFixture("navigation", "export-cases-child.qk")
        const refs = await referencesAt(child, posOf(child, "export const declaredValue", 1, -3))
        nodeAssert.ok(
            hasParentUsage(refs),
            `references of declaration-site export should include the parent usage, got: ` +
                JSON.stringify(
                    refs.map(l => nodePath.basename(l.uri.fsPath) + "@" + l.range.start.line)
                )
        )
    })

    it("references: exported function declaration finds instance usage in parent", async function () {
        const child = await openFixture("navigation", "export-cases-child.qk")
        const refs = await referencesAt(child, posOf(child, "export function helperFn", 1, -3))
        nodeAssert.ok(
            hasParentUsage(refs),
            `references of exported function should include the parent usage, got: ` +
                JSON.stringify(
                    refs.map(l => nodePath.basename(l.uri.fsPath) + "@" + l.range.start.line)
                )
        )
    })

    it("references: string-literal exported name finds instance usage in parent", async function () {
        const child = await openFixture("navigation", "export-cases-child.qk")
        const refs = await referencesAt(child, posOf(child, 'export { dashValue as "x-y"', 1, -3))
        nodeAssert.ok(
            hasParentUsage(refs),
            `references of string-literal exported name should include the parent usage, got: ` +
                JSON.stringify(
                    refs.map(l => nodePath.basename(l.uri.fsPath) + "@" + l.range.start.line)
                )
        )
    })

    it("references: aliased local declaration includes the export specifier", async function () {
        const child = await openFixture("navigation", "export-cases-child.qk")
        const refs = await referencesAt(child, posOf(child, "const localValue", 1, -3))
        nodeAssert.ok(
            refs.some(
                l => l.uri.fsPath.endsWith("export-cases-child.qk") && l.range.start.line === 6
            ),
            `references of the local declaration should include the export specifier, got: ` +
                JSON.stringify(
                    refs.map(l => nodePath.basename(l.uri.fsPath) + "@" + l.range.start.line)
                )
        )
    })

    it("definition: JS component exported value", async function () {
        await openFixture("navigation", "export-js-child.qk")
        const parent = await openFixture("navigation", "export-js-parent.qk")
        const defs = await definitionAt(parent, posOf(parent, "jsInst.jsValue", 1, -3))
        nodeAssert.ok(
            defs.some(d => d.file === "export-js-child.qk" && d.line === 1),
            `JS component export definition should land on the declaration, got: ${JSON.stringify(defs)}`
        )
    })

    it("definition: JS component exported function", async function () {
        await openFixture("navigation", "export-js-child.qk")
        const parent = await openFixture("navigation", "export-js-parent.qk")
        const defs = await definitionAt(parent, posOf(parent, "jsInst.jsHelper", 1, -3))
        nodeAssert.ok(
            defs.some(d => d.file === "export-js-child.qk" && d.line === 2),
            `JS component function export definition should land on the declaration, got: ${JSON.stringify(defs)}`
        )
    })

    it("references: JS component exported value finds instance usage in parent", async function () {
        const child = await openFixture("navigation", "export-js-child.qk")
        await openFixture("navigation", "export-js-parent.qk")
        const refs = await referencesAt(child, posOf(child, "export const jsValue", 1, -3))
        nodeAssert.ok(
            refs.some(l => l.uri.fsPath.endsWith("export-js-parent.qk")),
            `references of JS exported value should include the parent usage, got: ` +
                JSON.stringify(
                    refs.map(l => nodePath.basename(l.uri.fsPath) + "@" + l.range.start.line)
                )
        )
    })

    it("type exports report 3005 and are not navigable on the instance", async function () {
        const child = await openFixture("navigation", "export-type-child.qk")
        const parent = await openFixture("navigation", "export-type-parent.qk")

        await eventually(
            async () => {
                const diags = diagnosticsOf(child.uri).map(d => d.message)
                nodeAssert.ok(
                    diags.some(m => /cannot be exported from a component/.test(m)),
                    `child should report the type export, got: ${JSON.stringify(diags)}`
                )
                return diags
            },
            { message: "type export diagnostic timed out" }
        )

        const list = locationList(
            await vscode.commands.executeCommand(
                "vscode.executeDefinitionProvider",
                parent.uri,
                posOf(parent, "typeInst.TypeOnly", 1, -3)
            )
        )
        nodeAssert.deepStrictEqual(
            list,
            [],
            `type exports should not be navigable on the instance, got: ${JSON.stringify(list)}`
        )
    })

    it("type exports make the consumer member unavailable", async function () {
        await openFixture("navigation", "export-type-child.qk")
        const parent = await openFixture("navigation", "export-type-parent.qk")
        await eventually(
            async () => {
                const diags = diagnosticsOf(parent.uri).map(d => d.message)
                nodeAssert.ok(
                    diags.some(m => /does not exist/.test(m)),
                    `consumer should report the missing member, got: ${JSON.stringify(diags)}`
                )
                return diags
            },
            { message: "missing instance member diagnostic timed out" }
        )
    })
})
