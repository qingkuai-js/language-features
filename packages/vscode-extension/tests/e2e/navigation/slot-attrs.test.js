const vscode = require("vscode")
const nodeAssert = require("node:assert")

const { openFixture, posOf, eventually } = require("../utils/helpers")

function fileNameOf(doc) {
    return doc.uri.fsPath.split("/").pop()
}

function lineOf(doc, search, occurrence = 1) {
    const text = doc.getText()
    let index = -1
    for (let i = 0; i < occurrence; i++) {
        index = text.indexOf(search, index + 1)
        nodeAssert.notStrictEqual(
            index,
            -1,
            `fixture should contain occurrence ${occurrence} of '${search}'`
        )
    }
    return doc.positionAt(index).line
}

// 归一化为按文件排序的 "文件名:行号" 列表，避免断言依赖范围首尾字符
function toPlaces(items) {
    const list = Array.isArray(items) ? items : items ? [items] : []
    return list
        .map(item => {
            const uri = item.targetUri || item.uri
            const range = item.targetSelectionRange || item.range
            return `${uri.fsPath.split("/").pop()}:${range.start.line}`
        })
        .sort()
}

async function definitionsAt(doc, search, occurrence, shift) {
    return toPlaces(
        await vscode.commands.executeCommand(
            "vscode.executeDefinitionProvider",
            doc.uri,
            posOf(doc, search, occurrence, shift)
        )
    )
}

async function referencesAt(doc, search, occurrence, shift) {
    return toPlaces(
        await vscode.commands.executeCommand(
            "vscode.executeReferenceProvider",
            doc.uri,
            posOf(doc, search, occurrence, shift)
        )
    )
}

describe("navigation/slot-attrs", function () {
    let child
    let parentA
    let parentB
    let plainChild
    let plainParent
    let branchChild
    let branchParent

    before(async function () {
        child = await openFixture("navigation", "slot-attrs-child.qk")
        parentA = await openFixture("navigation", "slot-attrs-parent-a.qk")
        parentB = await openFixture("navigation", "slot-attrs-parent-b.qk")
        plainChild = await openFixture("navigation", "slot-branches-child.qk")
        plainParent = await openFixture("navigation", "slot-branches-parent.qk")
        branchChild = await openFixture("navigation", "slot-branches-context-child.qk")
        branchParent = await openFixture("navigation", "slot-branches-context-parent.qk")

        // 预热屏障：冷启动下导航链路渐进可用，等待首个定义返回后再进入断言
        await eventually(
            async () => {
                const defs = await vscode.commands.executeCommand(
                    "vscode.executeDefinitionProvider",
                    parentA.uri,
                    posOf(parentA, "slotCtx.title", 1, -5)
                )
                nodeAssert.ok(defs && defs.length > 0, "warmup: slot context definition")
            },
            { message: "slot attribute navigation warmup timed out" }
        )
    })

    it("definition: parent slot context member → child outlet attribute", async function () {
        const titleLine = lineOf(child, "!title")
        nodeAssert.deepStrictEqual(await definitionsAt(parentA, "slotCtx.title", 1, -5), [
            `${fileNameOf(child)}:${titleLine}`
        ])
        nodeAssert.deepStrictEqual(await definitionsAt(parentA, "slotCtx.active", 1, -6), [
            `${fileNameOf(child)}:${lineOf(child, "!active")}`
        ])
    })

    it("definition: exclusive-branch outlets cover every same-named attribute", async function () {
        nodeAssert.deepStrictEqual(
            await definitionsAt(branchParent, "ctx.value", 1, -5),
            [
                `${fileNameOf(branchChild)}:${lineOf(branchChild, "!value", 1)}`,
                `${fileNameOf(branchChild)}:${lineOf(branchChild, "!value", 2)}`
            ].sort()
        )
    })

    it("definition: same-shaped outlets keep every outlet attribute", async function () {
        const sameChild = await openFixture("navigation", "slot-branches-context-same-child.qk")
        const sameParent = await openFixture("navigation", "slot-branches-context-same-parent.qk")
        nodeAssert.deepStrictEqual(
            await definitionsAt(sameParent, "ctx.value", 1, -5),
            [
                `${fileNameOf(sameChild)}:${lineOf(sameChild, "!value", 1)}`,
                `${fileNameOf(sameChild)}:${lineOf(sameChild, "!value", 2)}`
            ].sort()
        )

        const parentLine = `${fileNameOf(sameParent)}:${lineOf(sameParent, "ctx.value")}`
        nodeAssert.deepStrictEqual(
            await referencesAt(sameChild, "!value", 1, -5),
            [
                `${fileNameOf(sameChild)}:${lineOf(sameChild, "!value", 1)}`,
                `${fileNameOf(sameChild)}:${lineOf(sameChild, "!value", 2)}`,
                parentLine
            ].sort()
        )
    })

    it("references: parent slot context member → outlet + every parent usage", async function () {
        const expected = [
            `${fileNameOf(child)}:${lineOf(child, "!title")}`,
            `${fileNameOf(parentA)}:${lineOf(parentA, "slotCtx.title")}`,
            `${fileNameOf(parentB)}:${lineOf(parentB, "otherCtx.title")}`
        ].sort()
        nodeAssert.deepStrictEqual(await referencesAt(parentA, "slotCtx.title", 1, -5), expected)
        nodeAssert.deepStrictEqual(await referencesAt(parentB, "otherCtx.title", 1, -5), expected)
    })

    it("references: child dynamic slot attribute → every parent usage", async function () {
        const parentLine = `${fileNameOf(parentA)}:${lineOf(parentA, "slotCtx.title")}`
        nodeAssert.deepStrictEqual(
            await referencesAt(child, "!title", 1, -5),
            [
                `${fileNameOf(child)}:${lineOf(child, "!title")}`,
                parentLine,
                `${fileNameOf(parentB)}:${lineOf(parentB, "otherCtx.title")}`
            ].sort()
        )
        nodeAssert.deepStrictEqual(
            await referencesAt(child, "!count", 1, -5),
            [`${fileNameOf(child)}:${lineOf(child, "!count")}`, parentLine].sort()
        )
        nodeAssert.deepStrictEqual(
            await referencesAt(child, "!active", 1, -6),
            [`${fileNameOf(child)}:${lineOf(child, "!active")}`, parentLine].sort()
        )
    })

    it("references: child static slot attribute → parent usage", async function () {
        nodeAssert.deepStrictEqual(
            await referencesAt(child, 'kind="box"', 1, -9),
            [
                `${fileNameOf(child)}:${lineOf(child, 'kind="box"')}`,
                `${fileNameOf(parentA)}:${lineOf(parentA, "slotCtx.title")}`
            ].sort()
        )
    })

    it("references: exclusive-branch slot attribute → sibling outlet + parent usage", async function () {
        const parentLine = `${fileNameOf(branchParent)}:${lineOf(branchParent, "ctx.value")}`
        nodeAssert.deepStrictEqual(
            await referencesAt(branchChild, "!value", 1, -5),
            [
                `${fileNameOf(branchChild)}:${lineOf(branchChild, "!value", 1)}`,
                `${fileNameOf(branchChild)}:${lineOf(branchChild, "!value", 2)}`,
                parentLine
            ].sort()
        )
        nodeAssert.deepStrictEqual(
            await referencesAt(branchChild, "!value", 2, -5),
            [
                `${fileNameOf(branchChild)}:${lineOf(branchChild, "!value", 1)}`,
                `${fileNameOf(branchChild)}:${lineOf(branchChild, "!value", 2)}`,
                parentLine
            ].sort()
        )
    })

    it("definition/references: slot attribute value expression uses script navigation", async function () {
        const declarationLine = lineOf(child, "let slotTitle")
        const attributeLine = lineOf(child, "!title")
        nodeAssert.deepStrictEqual(await definitionsAt(child, "{slotTitle}", 1, -8), [
            `${fileNameOf(child)}:${declarationLine}`
        ])
        nodeAssert.deepStrictEqual(
            await referencesAt(child, "{slotTitle}", 1, -8),
            [
                `${fileNameOf(child)}:${attributeLine}`,
                `${fileNameOf(child)}:${declarationLine}`
            ].sort()
        )
    })

    it("definition/references: slot name attribute value and slot tag name", async function () {
        const outletLine = lineOf(child, 'name="main"')
        const expectedReferences = [
            `${fileNameOf(child)}:${outletLine}`,
            `${fileNameOf(parentA)}:${lineOf(parentA, "#slot")}`,
            `${fileNameOf(parentB)}:${lineOf(parentB, "#slot")}`
        ].sort()

        nodeAssert.deepStrictEqual(await definitionsAt(child, '"main"', 1, -5), [
            `${fileNameOf(child)}:${outletLine}`
        ])
        nodeAssert.deepStrictEqual(await referencesAt(child, '"main"', 1, -5), expectedReferences)
        nodeAssert.deepStrictEqual(
            await referencesAt(child, 'name="main"', 1, -10),
            expectedReferences
        )
        nodeAssert.deepStrictEqual(await referencesAt(child, "<slot", 1, -4), expectedReferences)
    })

    it("definition: declared slots win over outlet names", async function () {
        const doc = await openFixture("navigation", "slot-declared-nav.qk")
        const expected = [`${fileNameOf(doc)}:${lineOf(doc, "main:")}`]

        nodeAssert.deepStrictEqual(await definitionsAt(doc, '"main"', 1, -5), expected)
        nodeAssert.deepStrictEqual(await definitionsAt(doc, 'name="main"', 1, -10), expected)
        nodeAssert.deepStrictEqual(await definitionsAt(doc, "<slot", 1, -4), expected)
    })

    it("definition: declared contract property resolves to itself", async function () {
        const doc = await openFixture("navigation", "slot-declared-nav.qk")
        const links = await eventually(async () => {
            const list = await vscode.commands.executeCommand(
                "vscode.executeDefinitionProvider",
                doc.uri,
                posOf(doc, "main:", 1, -4)
            )
            return list && list.length ? list : null
        })
        const range = links[0].targetSelectionRange ?? links[0].range
        nodeAssert.deepStrictEqual(
            [range.start.line, range.start.character, range.end.line, range.end.character],
            [3, 12, 3, 16],
            `contract property definition should cover the property name itself, got: ${JSON.stringify(range)}`
        )
    })

    it("references: declared outlet reference covers the name attribute", async function () {
        const doc = await openFixture("navigation", "slot-declared-nav.qk")
        const links = await eventually(async () => {
            const list = await vscode.commands.executeCommand(
                "vscode.executeReferenceProvider",
                doc.uri,
                posOf(doc, "main:", 1, -4)
            )
            return list && list.length ? list : null
        })
        const outlet = links.find(item => {
            const uri = item.uri || item.targetUri
            const range = item.range || item.targetSelectionRange
            return uri.fsPath.endsWith("slot-declared-nav.qk") && range.start.line === 8
        })
        nodeAssert.ok(
            outlet,
            `expected a reference on the outlet line, got: ${JSON.stringify(links.map(item => (item.uri || item.targetUri).fsPath + ":" + (item.range || item.targetSelectionRange).start.line))}`
        )
        const range = outlet.range || outlet.targetSelectionRange
        nodeAssert.deepStrictEqual(
            [range.start.line, range.start.character, range.end.line, range.end.character],
            [8, 6, 8, 17],
            `outlet reference should cover the whole name attribute, got: ${JSON.stringify(range)}`
        )
    })

    it("definition: JSDoc declared slots win over outlet names", async function () {
        const doc = await openFixture("navigation", "slot-declared-nav-js.qk")
        const expected = [`${fileNameOf(doc)}:${lineOf(doc, "slots.main")}`]

        const first = await eventually(async () => {
            const places = await definitionsAt(doc, '"main"', 1, -5)
            return places.length ? places : null
        })
        nodeAssert.deepStrictEqual(first, expected)
        const second = await eventually(async () => {
            const places = await definitionsAt(doc, 'name="main"', 1, -10)
            return places.length ? places : null
        })
        nodeAssert.deepStrictEqual(second, expected)
    })

    it("definition: imported declared slots jump to the external contract", async function () {
        const contract = await openFixture("navigation", "slot-declared-import.ts")
        const doc = await openFixture("navigation", "slot-declared-import.qk")
        nodeAssert.deepStrictEqual(await definitionsAt(doc, '"main"', 1, -5), [
            `${fileNameOf(contract)}:${lineOf(contract, "main:")}`
        ])
    })

    it("definition: declared contract wins over exclusive-branch outlets", async function () {
        const doc = await openFixture("navigation", "slot-declared-branches.qk")
        const expected = [`${fileNameOf(doc)}:${lineOf(doc, "main:")}`]

        nodeAssert.deepStrictEqual(await definitionsAt(doc, '"main"', 1, -5), expected)
        nodeAssert.deepStrictEqual(await definitionsAt(doc, '"main"', 2, -5), expected)
    })

    it("references: declared contract and outlets link both ways", async function () {
        const doc = await openFixture("navigation", "slot-declared-nav.qk")
        const expected = [
            `${fileNameOf(doc)}:${lineOf(doc, "main:")}`,
            `${fileNameOf(doc)}:${lineOf(doc, 'name="main"')}`
        ].sort()

        nodeAssert.deepStrictEqual(await referencesAt(doc, '"main"', 1, -5), expected)
        nodeAssert.deepStrictEqual(await referencesAt(doc, "main:", 1, -4), expected)
    })

    it("references: JSDoc declared contract points to outlets", async function () {
        const doc = await openFixture("navigation", "slot-declared-nav-js.qk")
        nodeAssert.deepStrictEqual(await referencesAt(doc, "slots.main", 1, -4), [
            `${fileNameOf(doc)}:${lineOf(doc, 'name="main"')}`
        ])
    })

    it("definition/references: #slot usage in parent", async function () {
        nodeAssert.deepStrictEqual(await definitionsAt(parentA, '"main"', 1, -5), [
            `${fileNameOf(child)}:${lineOf(child, 'name="main"')}`
        ])
        nodeAssert.deepStrictEqual(
            await referencesAt(parentA, '"main"', 1, -5),
            [
                `${fileNameOf(child)}:${lineOf(child, 'name="main"')}`,
                `${fileNameOf(parentA)}:${lineOf(parentA, "#slot")}`,
                `${fileNameOf(parentB)}:${lineOf(parentB, "#slot")}`
            ].sort()
        )
    })

    it("definition/references: default slot in exclusive branches covers every outlet", async function () {
        const firstOutletLine = lineOf(plainChild, "<slot", 1)
        const secondOutletLine = lineOf(plainChild, "<slot", 2)
        const parentLine = `${fileNameOf(plainParent)}:${lineOf(plainParent, '"default"')}`

        nodeAssert.deepStrictEqual(await definitionsAt(plainChild, "<slot", 2, -1), [
            `${fileNameOf(plainChild)}:${firstOutletLine}`,
            `${fileNameOf(plainChild)}:${secondOutletLine}`
        ])
        // #slot 侧不再补充同名出口，只能拿到 TS 引用结果里的第一个出口和当前使用处
        nodeAssert.deepStrictEqual(
            await referencesAt(plainParent, '"default"', 1, -8),
            [`${fileNameOf(plainChild)}:${firstOutletLine}`, parentLine].sort()
        )
        nodeAssert.deepStrictEqual(await referencesAt(plainChild, "<slot", 1, -1), [
            `${fileNameOf(plainChild)}:${firstOutletLine}`,
            `${fileNameOf(plainChild)}:${secondOutletLine}`,
            parentLine
        ])
        nodeAssert.deepStrictEqual(await referencesAt(plainChild, "<slot", 2, -1), [
            `${fileNameOf(plainChild)}:${firstOutletLine}`,
            `${fileNameOf(plainChild)}:${secondOutletLine}`,
            parentLine
        ])
    })
})
