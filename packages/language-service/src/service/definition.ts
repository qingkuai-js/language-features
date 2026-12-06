import type {
    ResolveFilePathFunc,
    GetCompileResultFunc,
    FindScriptDefinitionsFunc,
    GetDeclaredSlotLocationFunc,
    FindScriptTypeDefinitionsFunc
} from "../types/service"
import type { CompileResult } from "../../../../types/common"
import type { LocationLink, Range } from "vscode-languageserver-types"

import { URI } from "vscode-uri"
import { SRC_IS_LINK_TAGS } from "../constants"
import { isRangeOverlapped } from "../util/sundry"
import { excuteCssCommonHandler } from "../util/css"
import { isIndexesInvalid } from "../../../../shared-util/qingkuai"
import { PositionFlag, util as qingkuaiUtils } from "qingkuai/compiler"
import { findTemplateAttribute, findTemplateNodeAt, findTagNameRanges } from "../util/qingkuai"

export async function findDefinitions(
    cr: CompileResult,
    offset: number,
    resolveFilePath: ResolveFilePathFunc,
    findScriptDefinitions: FindScriptDefinitionsFunc,
    getCompileResult?: GetCompileResultFunc,
    getDeclaredSlotLocation?: GetDeclaredSlotLocationFunc
) {
    if (cr.isPositionFlagSetAtIndex(PositionFlag.InStyle, offset)) {
        const cssRet = excuteCssCommonHandler("findDefinition", cr, offset)
        return cssRet && [cssRet]
    }

    let shouldResolveFilePath = false
    let slotName: string | undefined = undefined
    let componentTag: string | undefined = undefined
    let originSelectionRange: Range | undefined = undefined
    const surroundingNode = findTemplateNodeAt(cr.templateNodes, offset)

    const breakToFindReferencesDirectly = () => {
        if (!originSelectionRange) {
            return null
        }
        return [
            {
                targetUri: cr.document.uri,
                targetRange: originSelectionRange,
                originSelectionRange: originSelectionRange,
                targetSelectionRange: originSelectionRange
            } satisfies LocationLink
        ]
    }

    if (surroundingNode) {
        const surroundingAttribute = findTemplateAttribute(offset, surroundingNode)
        if (cr.isPositionFlagSetAtIndex(PositionFlag.InScript, offset)) {
            if (
                surroundingAttribute?.name.raw === "#slot" &&
                offset >= surroundingAttribute.value.loc.start.index
            ) {
                const parsed = cr.getParsedDirective(surroundingAttribute)
                if (parsed?.base.trim() && offset >= parsed.baseStartSourceIndex) {
                    if ((slotName = cr.getSlotDirectiveName(surroundingNode))) {
                        originSelectionRange = cr.getVscodeRange(
                            parsed.baseStartSourceIndex,
                            parsed.baseStartSourceIndex + parsed.base.length
                        )
                        componentTag = surroundingNode.parent?.componentTag
                    }
                }
            }
        } else {
            const tagNameRanges = findTagNameRanges(surroundingNode, offset)
            const surroundingNodeContext = cr.getTemplateNodeContext(surroundingNode)

            // 将选择范围确定为标签名称/属性名称的范围
            if (!!tagNameRanges.start && offset < tagNameRanges.start[1]) {
                originSelectionRange = cr.getVscodeRange(...tagNameRanges.start)
            }
            if (!!tagNameRanges.end && offset > tagNameRanges.end[0]) {
                originSelectionRange = cr.getVscodeRange(...tagNameRanges.end)
            }
            if (surroundingAttribute) {
                if (surroundingNode.tag === "slot" && surroundingAttribute.name.raw === "name") {
                    originSelectionRange = cr.getVscodeRange(surroundingAttribute.loc)
                } else {
                    originSelectionRange = cr.getVscodeRange(surroundingAttribute.name.loc)
                }
            }

            const onNameAttribute = surroundingAttribute?.name.raw === "name"
            const onStartTagName = !!tagNameRanges.start && offset < tagNameRanges.start[1]
            if (surroundingNode.tag === "slot" && (onStartTagName || onNameAttribute)) {
                const nameAttribute = surroundingNodeContext.attributesMap.name
                const slotName = nameAttribute?.value.raw ?? "default"
                const slotNodes = cr.getSlotTemplateNodes(slotName)

                // 插槽名在虚拟代码中映射到 name 属性范围，查询前统一归一到属性开头的后一位
                if (nameAttribute?.value.raw) {
                    offset = nameAttribute.loc.start.index
                }

                // 没有声明契约时返回所有同名出口（互斥分支中可能有多个同名 slot 节点）；
                // 声明了 Meta.slots 时原生定义只会命中其中一个，优先返回契约中声明的同名键
                if (slotNodes.length > 1) {
                    const declaredRange = getDeclaredSlotLocation
                        ? await getDeclaredSlotLocation(cr.filePath, slotName)
                        : null
                    if (declaredRange) {
                        const targetRange = cr.getVscodeRange(...declaredRange)
                        return [
                            {
                                targetRange,
                                targetUri: cr.document.uri,
                                targetSelectionRange: targetRange,
                                originSelectionRange: originSelectionRange ?? targetRange
                            } satisfies LocationLink
                        ]
                    }

                    return slotNodes.map(node => {
                        const nameAttribute = cr.getTemplateNodeContext(node).attributesMap.name
                        const targetSelectionRange = nameAttribute
                            ? cr.getVscodeRange(nameAttribute.loc)
                            : cr.getVscodeRange(node.loc.start.index + 1, node.loc.start.index + 5)
                        return {
                            targetSelectionRange,
                            targetUri: cr.document.uri,
                            targetRange: cr.getVscodeRange(node.loc),
                            originSelectionRange: originSelectionRange ?? targetSelectionRange
                        } satisfies LocationLink
                    })
                }
            }

            // 根据标签和属性判断是否需要解析文件路径
            if (surroundingAttribute?.name.raw === "src") {
                shouldResolveFilePath =
                    SRC_IS_LINK_TAGS.has(surroundingNode.tag) ||
                    qingkuaiUtils.isEmbeddedStyleTag(surroundingNode.tag)
            } else if (surroundingNode.tag === "link") {
                shouldResolveFilePath = surroundingAttribute?.name.raw === "href"
            } else if (surroundingNode.tag === "object") {
                shouldResolveFilePath = surroundingAttribute?.name.raw === "data"
            }
            if (shouldResolveFilePath && surroundingAttribute?.value) {
                return [
                    {
                        targetUri: URI.file(
                            await resolveFilePath(cr, surroundingAttribute.value.raw)
                        ).toString(),
                        targetRange: cr.getVscodeRange(0, 0),
                        targetSelectionRange: cr.getVscodeRange(0, 0),
                        originSelectionRange: cr.getVscodeRange(surroundingAttribute.value.loc)
                    }
                ] satisfies LocationLink[]
            }

            // 嵌入脚本标签或没有 name 属性的 slot 标签处直接查找引用
            if (
                (surroundingNode.isEmbedded && /[jt]s$/.test(surroundingNode.tag)) ||
                ("slot" === surroundingNode.tag && !surroundingNodeContext.attributesMap.name)
            ) {
                return breakToFindReferencesDirectly()
            }

            // 结束标签名没有映射到虚拟文件，按标签名内的相对位置映射到开始标签名
            if (surroundingNode.componentTag) {
                if (tagNameRanges.start && tagNameRanges.end && offset >= tagNameRanges.end[0]) {
                    offset = tagNameRanges.start[0] + (offset - tagNameRanges.end[0])
                }
            }

            // 组件未使用 #slot 指令的直接子元素的标签将 offset 调整为开始标签名
            else if (
                tagNameRanges.start &&
                surroundingNode.parent?.componentTag &&
                !cr.getTemplateNodeContext(surroundingNode.parent).attributesMap["#slot"]
            ) {
                offset = tagNameRanges.start[0]
            }
        }
    }

    // slot 的开始/结束标签名没有映射到插槽名，转发到 name 属性开头让 TypeScript 解析为契约中的同名键
    if (surroundingNode?.tag === "slot") {
        const nameAttribute = cr.getTemplateNodeContext(surroundingNode).attributesMap.name
        if (nameAttribute?.value.raw && findTagNameRanges(surroundingNode, offset).start) {
            offset = nameAttribute.loc.start.index
        }
    }

    const interIndex = cr.getInterIndex(offset)
    if (isIndexesInvalid(interIndex)) {
        return null
    }

    const res = await findScriptDefinitions(cr, interIndex)
    if (!originSelectionRange && res) {
        originSelectionRange = res.range
    }

    // #slot 指令处的定义：返回目标组件中所有同名 slot 出口
    if (slotName && getCompileResult) {
        const targetFiles = new Set<string>()
        const slotDefinitions: LocationLink[] = []
        for (const item of res?.definitions ?? []) {
            if (!item.fileName.endsWith(".qk")) {
                continue
            }
            if (
                originSelectionRange &&
                item.fileName === cr.filePath &&
                isRangeOverlapped(item.targetSelectionRange, originSelectionRange)
            ) {
                continue
            }
            targetFiles.add(item.fileName)
        }
        for (const fileName of targetFiles) {
            const targetCr = await getCompileResult(fileName)
            const nodes = targetCr.getSlotTemplateNodes(slotName)
            if (nodes.length < 2) {
                continue
            }
            for (const node of nodes) {
                const nameAttribute = targetCr.getTemplateNodeContext(node).attributesMap.name
                const targetSelectionRange = nameAttribute
                    ? targetCr.getVscodeRange(nameAttribute.loc)
                    : targetCr.getVscodeRange(node.loc.start.index + 1, node.loc.start.index + 5)
                slotDefinitions.push({
                    targetSelectionRange,
                    originSelectionRange,
                    targetUri: URI.file(fileName).toString(),
                    targetRange: targetCr.getVscodeRange(node.loc)
                })
            }
        }
        if (slotDefinitions.length) {
            return slotDefinitions
        }
    }

    if (!res?.definitions.length) {
        return null
    }

    return res.definitions.map<LocationLink>(item => {
        return {
            originSelectionRange,
            targetRange: item.targetRange,
            targetUri: URI.file(item.fileName).toString(),
            targetSelectionRange: item.targetSelectionRange
        }
    })
}

export async function findTypeDefinitions(
    cr: CompileResult,
    offset: number,
    findTypeDefinitions: FindScriptTypeDefinitionsFunc
) {
    if (!cr.isPositionFlagSetAtIndex(PositionFlag.InScript, offset)) {
        return null
    }

    const definitions = await findTypeDefinitions(cr.filePath, cr.getInterIndex(offset))
    if (!definitions?.length) {
        return null
    }
    return definitions.map(item => {
        return {
            targetRange: item.targetRange,
            targetUri: URI.file(item.fileName).toString(),
            targetSelectionRange: item.targetSelectionRange
        }
    })
}
