import type TS from "typescript"
import type { LSMessage } from "../types/service"
import type { TypescriptAdapter } from "./adapter"
import type { Getter, Setter } from "../../../../types/util"
import type { ASTPositionWithFlag } from "qingkuai/compiler"
import type { Pair, TsNormalizedPath } from "../../../../types/common"
import type { LSDiagnostic, FileInsertionItem, ComponentMemberRange } from "../types/adapter"
import type { UpdateContentParams, UpdateContentResult } from "../../../../types/communication"

import {
    recoverPositions,
    isIndexesInvalid,
    recoverNumberArray,
    compressNumberArray
} from "../../../../shared-util/qingkuai"
import { INITIAL_VERSION } from "../constants"
import { PositionFlag } from "qingkuai/compiler"
import { isArray } from "../../../../shared-util/assert"
import { traverseObject } from "../../../../shared-util/sundry"
import { getIdentifierDescriptionsMap } from "../util/qingkuai"

export class QingkuaiFileInfo {
    public isOpen = false
    public typesConfirmed = false
    public slotNames: string[] = []
    public qingkuaiPackagePath = ""
    public defaultExportTypeStr = ""
    public componentNameApplied = false
    public lsDiagnostics: LSDiagnostic[] = []
    public erasedExportNames = new Set<string>()
    public metaMemberTypeTexts: Record<string, string> = {}
    public componentMemberRanges: ComponentMemberRange[] = []
    public declaredSlotRanges = new Map<string, Pair<number>>()
    public slotOutletRanges = new Map<string, Pair<number>[]>()

    constructor(
        public code: string,
        public isTS: boolean,
        public version: number,
        public currentItos: number[],
        public currentStoi: number[],
        public path: TsNormalizedPath,
        public getTypeDelayIndexes: number[],
        public idDescriptions: Record<string, string>,
        private ts: typeof TS,
        private positions: ASTPositionWithFlag[],
        private getSourceFile: Getter<TS.SourceFile>
    ) {}

    get compressedIndexMap() {
        return {
            aitos: compressNumberArray(this.currentItos),
            astoi: compressNumberArray(this.currentStoi)
        }
    }

    getSourceIndex(interIndex: number) {
        return this.currentItos[interIndex]
    }

    getInterIndex(sourceIndex: number) {
        return this.currentStoi[sourceIndex]
    }

    isPositionFlagSetAtIndex(key: keyof typeof PositionFlag, index: number) {
        const position = this.getPositionByIndex(index)
        return !!position && !!(position.flag & PositionFlag[key])
    }

    pushDiagnostic(start: number, end: number, value: LSMessage, isSourceLoc?: boolean) {
        const [code, message, link] = value
        const category =
            code >= 3000 && code < 4000
                ? this.ts.DiagnosticCategory.Error
                : this.ts.DiagnosticCategory.Warning
        this.lsDiagnostics.push({
            code,
            category,
            isSourceLoc,
            url: link,
            start: start,
            source: "qk",
            length: end - start,
            messageText: message,
            file: this.getSourceFile()
        })
    }

    // 取字符串字面量的内容范围，排除引号
    getSourceRangeOfStringContent(node: TS.StringLiteral): Pair<number> | undefined {
        return this.getSourceRange([node.getStart() + 1, node.getEnd() - 1])
    }

    getSourceRange(source: TS.Node | Pair<number>): Pair<number> | undefined {
        const [start, end] = isArray(source) ? source : [source.getStart(), source.getEnd()]
        const sourceEnd = this.getSourceIndex(end)
        const sourceStart = this.getSourceIndex(start)
        return isIndexesInvalid(sourceStart, sourceEnd) ? undefined : [sourceStart, sourceEnd]
    }

    // 避免各调用点解引用 undefined 抛异常打断整条请求
    getPositionByIndex(index: number) {
        return index >= 0 && index < this.positions.length ? this.positions[index] : undefined
    }
}

export class FileInsertion {
    public items: FileInsertionItem[] = []

    private index = -1
    private nextAdjustSourceIndex = -1
    private insertInfo: Record<number, number> = {}

    constructor(
        private fileInfo: QingkuaiFileInfo,
        private updateContent: Setter<string>
    ) {}

    get isEmpty() {
        return this.items.length === 0
    }

    get editStartIndex() {
        return this.getEditedIndex(this.index)
    }

    setEditIndex(index: number) {
        this.index = index
    }

    getEditedIndex(index: number) {
        let ret = index
        traverseObject(this.insertInfo, (key, value) => {
            if (key < index) {
                ret += value
            }
        })
        return ret
    }

    push(content: string, sourceRange?: Pair<number>) {
        this.items.push({ content, sourceRange })
    }

    flush() {
        if (!this.items.length) {
            return
        }

        let newContent: string
        const startIndex = this.editStartIndex
        const originalContent = this.fileInfo.code
        newContent = originalContent.slice(0, startIndex)

        for (const item of this.items) {
            newContent += item.content
        }
        newContent += this.fileInfo.code.slice(startIndex)
        this.updateContent(newContent)
        this.nextAdjustSourceIndex = -1
        this.adjustIndexMap()

        for (const item of this.items) {
            this.insertInfo[this.index] ??= 0
            this.insertInfo[this.index] += item.content.length
        }
        this.index = -1
        this.items = []
    }

    private adjustIndexMap() {
        const newItos: number[] = []
        const itos = this.fileInfo.currentItos
        const stoi = this.fileInfo.currentStoi
        const editStartIndex = this.editStartIndex
        const prefixEnd = Math.min(editStartIndex, itos.length)
        for (let i = 0; i < prefixEnd; i++) {
            newItos.push(itos[i])
        }

        for (let i = 0, j = editStartIndex; i < this.items.length; i++) {
            const item = this.items[i]
            const contentLength = item.content.length
            const [interStart, interEnd] = [j, (j += contentLength)]
            for (let i = 0; i < stoi.length; i++) {
                if (stoi[i] > interStart) {
                    stoi[i] += contentLength
                }
            }
            if (!item.sourceRange) {
                for (let k = 0; k < contentLength; k++) {
                    newItos.push(-1)
                }

                if (this.nextAdjustSourceIndex !== -1) {
                    newItos[interStart] = this.nextAdjustSourceIndex
                    stoi[this.nextAdjustSourceIndex] = interStart
                    this.nextAdjustSourceIndex = -1
                }
                continue
            }

            const [sourceStart, sourceEnd] = item.sourceRange
            stoi[sourceEnd] = interEnd
            this.nextAdjustSourceIndex = sourceEnd

            for (let i = 0; i < contentLength; i++) {
                newItos.push(Math.min(sourceStart + i, sourceEnd - 1))
            }
            if (contentLength) {
                for (let i = 0; i < sourceEnd - sourceStart; i++) {
                    stoi[sourceStart + i] = Math.min(interStart + i, interEnd - 1)
                }
            }
        }
        for (let i = editStartIndex; i < itos.length; i++) {
            newItos.push(itos[i])
        }
        this.fileInfo.currentItos = newItos
    }
}

export class FileReplacement {
    private items: { start: number; end: number; content: string }[] = []

    constructor(
        private fileInfo: QingkuaiFileInfo,
        private updateContent: Setter<string>
    ) {}

    replace(start: number, end: number, content: string) {
        this.items.push({ start, end, content })
    }

    flush() {
        if (!this.items.length) {
            return
        }

        let code = this.fileInfo.code
        for (const item of this.items.sort((a, b) => b.start - a.start)) {
            this.adjustIndexMap(item.start, item.end, item.content.length)
            code = code.slice(0, item.start) + item.content + code.slice(item.end)
        }
        this.items = []
        this.updateContent(code)
    }

    private adjustIndexMap(start: number, end: number, newLength: number) {
        const delta = newLength - (end - start)
        if (!delta) {
            return
        }
        const itos = this.fileInfo.currentItos
        const stoi = this.fileInfo.currentStoi
        const newItos = itos.slice(0, start)
        for (let i = 0; i < newLength; i++) {
            newItos.push(-1)
        }
        for (let i = end; i < itos.length; i++) {
            newItos.push(itos[i])
        }
        this.fileInfo.currentItos = newItos
        for (let i = 0; i < stoi.length; i++) {
            if (stoi[i] >= end) {
                stoi[i] += delta
            } else if (stoi[i] >= start) {
                stoi[i] = start
            }
        }
    }
}

export function updateQingkuaiFile(
    adapter: TypescriptAdapter,
    params: UpdateContentParams
): UpdateContentResult {
    const path = adapter.getNormalizedPath(params.fileName)
    const existing = adapter.qingkuaiFileInfos.get(path)
    const positions = recoverPositions(params.positions)
    const flags = recoverNumberArray(params.positionFlags)
    for (let i = 0; i < positions.length; i++) {
        positions[i].flag = flags[i]
    }
    const newFileInfo = new QingkuaiFileInfo(
        params.content,
        params.isTS,
        existing?.version ?? INITIAL_VERSION,
        recoverNumberArray(params.itos),
        recoverNumberArray(params.stoi),
        path,
        params.getTypeDelayIndexes,
        params.identifierDescriptions,
        adapter.ts,
        positions,
        () => adapter.getDefaultSourceFile(path)!
    )
    newFileInfo.isOpen = !!existing?.isOpen
    adapter.updateContent(newFileInfo, params.content)
    adapter.qingkuaiFileInfos.set(path, newFileInfo)
    adapter.service.confirmTypes(newFileInfo)
    return newFileInfo.compressedIndexMap
}

export function ensureGetQingkuaiFileInfo(adapter: TypescriptAdapter, path: TsNormalizedPath) {
    const existing = adapter.qingkuaiFileInfos.get(path)
    if (existing) {
        return existing
    }

    const newFileInfo = compileQingkuaiFile(adapter, path)
    return (adapter.service.confirmTypes(newFileInfo), newFileInfo)
}

function compileQingkuaiFile(adapter: TypescriptAdapter, path: TsNormalizedPath) {
    const compileRes = adapter.compile(path)
    const existing = adapter.qingkuaiFileInfos.get(path)
    const newVersion = existing ? existing.version + 1 : INITIAL_VERSION
    const fileInfo = new QingkuaiFileInfo(
        compileRes.code,
        compileRes.scriptDescriptor.isTS,
        newVersion,
        compileRes.indexMap.itos,
        compileRes.indexMap.stoi,
        path,
        compileRes.getTypeDelayInterIndexes,
        getIdentifierDescriptionsMap(compileRes),
        adapter.ts,
        compileRes.positions,
        () => adapter.getDefaultSourceFile(path)!
    )
    return (adapter.qingkuaiFileInfos.set(path, fileInfo), fileInfo)
}

// function diff(oldContent: string, newContent: string): DiffResult {
//     const oldLength = oldContent.length
//     const newLength = newContent.length

//     let diffStartIndex = 0
//     let oldEndIndex = oldLength - 1
//     let newEndIndex = newLength - 1

//     // 新旧内容无变化，返回无变化表示
//     // If contents are identical, return no change
//     if (oldContent === newContent) {
//         return {
//             start: 0,
//             end: 0,
//             content: ""
//         }
//     }

//     // 新旧内容其中之一是空文本
//     // one of the old and new contents is the empty text
//     if (oldLength === 0) {
//         return {
//             start: 0,
//             end: 0,
//             content: newContent
//         }
//     }
//     if (newLength === 0) {
//         return {
//             start: 0,
//             end: oldLength,
//             content: ""
//         }
//     }

//     // 从前向后找到首个不同字符的索引
//     // find the index of first different character from front to back
//     while (
//         diffStartIndex < oldLength &&
//         diffStartIndex < newLength &&
//         oldContent[diffStartIndex] === newContent[diffStartIndex]
//     ) {
//         diffStartIndex++
//     }

//     // 从后向前找到首个不同字符的索引
//     // find the index of first different character from back to front
//     while (
//         diffStartIndex <= oldEndIndex &&
//         diffStartIndex <= newEndIndex &&
//         oldContent[oldEndIndex] === newContent[newEndIndex]
//     ) {
//         oldEndIndex--
//         newEndIndex--
//     }

//     return {
//         start: diffStartIndex,
//         end: oldEndIndex + 1,
//         content: newContent.slice(diffStartIndex, oldEndIndex + 1)
//     }
// }
