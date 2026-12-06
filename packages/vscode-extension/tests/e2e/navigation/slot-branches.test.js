const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, posOf, eventually } = require("../utils/helpers")

function toLocations(defs) {
    const list = Array.isArray(defs) ? defs : defs ? [defs] : []
    return list.map(item => {
        const uri = item.targetUri || item.uri
        const range = item.targetSelectionRange || item.range
        return { uri: uri.toString(), line: range.start.line }
    })
}

function slotLines(doc) {
    const text = doc.getText()
    const lines = []
    let index = text.indexOf("<slot")
    while (index !== -1) {
        lines.push(doc.positionAt(index).line)
        index = text.indexOf("<slot", index + 1)
    }
    return lines.sort((a, b) => a - b)
}

describe("navigation/slot-branches", function () {
    it("definition on a slot usage returns every outlet in exclusive branches", async function () {
        const parent = await openFixture("navigation", "slot-branches-parent.qk")
        const child = await openFixture("navigation", "slot-branches-child.qk")
        const position = posOf(parent, '"default"', 1, -2)

        await eventually(
            async () => {
                const defs = await vscode.commands.executeCommand(
                    "vscode.executeDefinitionProvider",
                    parent.uri,
                    position
                )
                nodeAssert.ok(
                    defs && defs.length >= 1,
                    "warmup: slot usage should have definitions"
                )
            },
            { message: "slot usage definition warmup timed out" }
        )

        const locations = toLocations(
            await vscode.commands.executeCommand(
                "vscode.executeDefinitionProvider",
                parent.uri,
                position
            )
        )
        nodeAssert.strictEqual(
            locations.length,
            2,
            `slot usage should jump to both outlets, got: ${JSON.stringify(locations)}`
        )
        nodeAssert.ok(
            locations.every(item => item.uri === child.uri.toString()),
            `definitions should stay in the child component, got: ${JSON.stringify(locations)}`
        )
        nodeAssert.deepStrictEqual(
            locations.map(item => item.line).sort((a, b) => a - b),
            slotLines(child),
            "definitions should cover every same-named slot outlet"
        )
    })

    it("definition on a slot tag returns every same-named outlet", async function () {
        const child = await openFixture("navigation", "slot-branches-child.qk")
        const position = posOf(child, "<slot", 1, -1)

        await eventually(
            async () => {
                const defs = await vscode.commands.executeCommand(
                    "vscode.executeDefinitionProvider",
                    child.uri,
                    position
                )
                nodeAssert.ok(defs && defs.length >= 1, "warmup: slot tag should have definitions")
            },
            { message: "slot tag definition warmup timed out" }
        )

        const locations = toLocations(
            await vscode.commands.executeCommand(
                "vscode.executeDefinitionProvider",
                child.uri,
                position
            )
        )
        nodeAssert.strictEqual(
            locations.length,
            2,
            `slot tag should jump to both outlets, got: ${JSON.stringify(locations)}`
        )
        nodeAssert.deepStrictEqual(
            locations.map(item => item.line).sort((a, b) => a - b),
            slotLines(child),
            "definitions should cover every same-named slot outlet"
        )
    })
})
