const nodeAssert = require("node:assert")

const { openFixture, eventually, posOf, firstHoverValue } = require("../utils/helpers")

describe("hover/component-member-tag", function () {
    let app
    before(async function () {
        await openFixture("hover", "member-child.qk")
        app = await openFixture("hover", "member-app.qk")
    })

    it("member-expression component tag hover resolves the component type", async function () {
        const pos = posOf(app, "<MemberUI.MemberChild", 1, -3)
        await eventually(
            async () => {
                const value = await firstHoverValue(app, pos)
                nodeAssert.match(
                    value,
                    /\(property\) MemberChild: QingkuaiComponent</,
                    `member component tag hover should be the native quick info, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                return value
            },
            {
                deadline: 20000,
                message: "member component tag type hover did not appear"
            }
        )
    })

    it("member-expression leading identifier hover shows its own type", async function () {
        // 悬停在 MemberUI 内部，而不是组件本身 MemberChild
        const pos = posOf(app, "<MemberUI.MemberChild", 1, -17)
        await eventually(
            async () => {
                const value = await firstHoverValue(app, pos)
                nodeAssert.match(
                    value,
                    /\(alias\) const MemberUI:/,
                    `leading identifier hover should be the native quick info, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                nodeAssert.doesNotMatch(
                    value,
                    /satisfies/,
                    `leading identifier hover should not use the component tag format, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                return value
            },
            {
                deadline: 20000,
                message: "leading identifier hover did not appear"
            }
        )
    })

    it("member-expression component attribute hover resolves the property type", async function () {
        const pos = posOf(app, "!title", 1, -3)
        await eventually(
            async () => {
                const value = await firstHoverValue(app, pos)
                nodeAssert.match(
                    value,
                    /property.*title.*string/s,
                    `member component prop hover should be in (property) title: string form, got: ${JSON.stringify(value.slice(0, 160))}`
                )
                return value
            },
            {
                deadline: 20000,
                message: "member component prop type hover did not appear"
            }
        )
    })
})
