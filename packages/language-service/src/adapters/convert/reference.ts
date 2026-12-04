import type { AdapterTsProject } from "../../types/adapter"
import type { TsNormalizedPath } from "../../../../../types/common"

import type {
    FindReferenceResultItem,
    TPICCommonRequestParams
} from "../../../../../types/communication"
import type { TypescriptAdapter } from "../adapter"

import { isIndexesInvalid } from "../../../../../shared-util/qingkuai"
import { getNodeAtPositionWithin, isComponentFuncReturns } from "../ts-ast"
import { debugAssert, isQingkuaiFileName } from "../../../../../shared-util/assert"

// 待办：优先使用 originFileName、originTextSpan 以及 originContextSpan 以支持 .d.ts.map 映射文件

export function getAndConvertReferences(
    adapter: TypescriptAdapter,
    params: TPICCommonRequestParams
): FindReferenceResultItem[] | null {
    const result: FindReferenceResultItem[] = []
    const filePath = adapter.getNormalizedPath(params.fileName)
    const languageService = adapter.getDefaultLanguageService(filePath)!
    if (!debugAssert(languageService)) {
        return null
    }

    /**
     * 返回值已被 {@link proxyFindReferencesToConvert} 处理，所有 reference 项的位置信息都是基于源码的，无需进行索引映射
     */
    const data = languageService.findReferences(filePath, params.pos)
    data?.forEach(item => {
        item.references.forEach(reference => {
            const referenceLocationConvertor = adapter.service.createLocationConvertor(
                reference.fileName
            )
            result.push({
                range: referenceLocationConvertor.languageServerRange.fromSourceTextSpan(
                    reference.textSpan
                ),
                isDefinition: reference.isDefinition,
                fileName: adapter.getNormalizedPath(reference.fileName)
            })
        })
    })

    // JSDoc 声明的插槽契约属性上 TS 不追踪引用，这里补上当前文件中同名 outlet 的 name 属性
    if (!result.length) {
        const outletReferences = getDeclaredSlotOutletReferences(adapter, filePath, params.pos)
        if (outletReferences) {
            return outletReferences
        }
    }
    return result
}

// 光标位于 JSDoc 声明的插槽契约属性上时，返回当前文件中同名 outlet 的位置
function getDeclaredSlotOutletReferences(
    adapter: TypescriptAdapter,
    filePath: TsNormalizedPath,
    interIndex: number
): FindReferenceResultItem[] | undefined {
    const fileInfo = adapter.service.ensureGetQingkuaiFileInfo(filePath)
    if (fileInfo.isTS) {
        return
    }

    const sourceIndex = fileInfo.getSourceIndex(interIndex)
    if (isIndexesInvalid(sourceIndex)) {
        return
    }

    let slotName: string | undefined
    for (const [name, range] of fileInfo.declaredSlotRanges) {
        if (sourceIndex >= range[0] && sourceIndex < range[1]) {
            slotName = name
            break
        }
    }
    if (!slotName) {
        return
    }

    const outletRanges = fileInfo.slotOutletRanges.get(slotName)
    if (!outletRanges?.length) {
        return
    }

    const locationConvertor = adapter.service.createLocationConvertor(filePath)
    return outletRanges.map(([start, end]) => {
        return {
            range: locationConvertor.languageServerRange.fromSourceTextSpan({
                start,
                length: end - start
            }),
            fileName: filePath,
            isDefinition: false
        }
    })
}

export function proxyFindReferencesToConvert(
    adapter: TypescriptAdapter,
    project: AdapterTsProject
) {
    const languageService = project.getLanguageService()
    const findReferences = languageService.findReferences
    languageService.findReferences = (fileName, position) => {
        const result = findReferences.call(languageService, fileName, position)

        // 当查找到的引用是组件导出时，再次查找引用并追加到结果中
        result?.forEach(item => {
            item.references.forEach(reference => {
                if (reference.fileName !== fileName) {
                    return
                }

                const sourceFile = languageService.getProgram()?.getSourceFile(reference.fileName)
                const node =
                    sourceFile && getNodeAtPositionWithin(sourceFile, reference.textSpan.start)
                if (!node || !adapter.ts.isIdentifier(node) || !isComponentFuncReturns(node)) {
                    return
                }
                result.push(
                    ...(findReferences.call(languageService, fileName, node.getStart()) ?? [])
                )
            })
        })

        result?.forEach(item => {
            item.references = item.references.filter(reference => {
                if (!isQingkuaiFileName(reference.fileName)) {
                    return true
                }

                const referenceLocationConvertor = adapter.service.createLocationConvertor(
                    reference.fileName
                )
                reference.textSpan = referenceLocationConvertor.textSpan.toSourceTextSpan(
                    reference.textSpan
                )
                reference.contextSpan =
                    reference.contextSpan &&
                    referenceLocationConvertor.textSpan.toSourceTextSpan(reference.contextSpan)
                return reference.textSpan !== referenceLocationConvertor.textSpan.defaultValue
            })
        })
        return result
    }
}
