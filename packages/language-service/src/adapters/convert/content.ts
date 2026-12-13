import type TS from "typescript"

import type {
    MetaType,
    ExtractedSlotName,
    ExtractedSlotOutlet,
    ComponentMemberRange,
    ExtractedSlotContext,
    ExtractedSlotDeclaration
} from "../../types/adapter"
import type { QingkuaiFileInfo } from "../file"
import type { TypescriptAdapter } from "../adapter"
import type { Logger } from "../../../../../shared-util/log"
import type { Getter, Setter } from "../../../../../types/util"
import type { Pair, AdapterPath } from "../../../../../types/common"

import {
    InvalidMetaSlot,
    UnknownMetaMember,
    UndeclaredMetaSlot,
    BadExternalMetaType,
    TypeExportNotAllowed,
    MissingMetaSlotOutlet,
    MetaOrMemberNonObjectTs,
    ReservedMetaSlotContextName
} from "../../messages/error"
import {
    ComponentNameConflict,
    MetaOrMemberNonObjectJs,
    ComponentNameNotDerivable
} from "../../messages/warn"
import {
    walkTsNode,
    isInTopScope,
    isRestParameter,
    isComponentFuncReturns,
    isConfirmComponentArgument,
    getComponentDeclaredFileName
} from "../ts-ast"
import {
    LSU_AND_DOT,
    META_TYPE_ID,
    META_MEMBER_IDS,
    TAG_ATTRIBUTE_MEMBER_IDS
} from "../../constants"
import { setState, ts as stateTs } from "../state"
import { FileInsertion, FileReplacement } from "../file"
import { stringify } from "../../../../../shared-util/sundry"
import { getComponentNameFromFilePath } from "../../util/qingkuai"
import { isNumber, isUndefined } from "../../../../../shared-util/assert"
import { constants as qingkuaiConstants, util as qingkuaiUtil } from "qingkuai/compiler"

export function confirmTypesForCompileResultWithAdapter(
    adapter: TypescriptAdapter,
    fileInfo: QingkuaiFileInfo
) {
    return confirmTypesForCompileResult(
        adapter.ts,
        adapter.logger,
        adapter.path,
        fileInfo,
        newContent => {
            adapter.updateContent(fileInfo, newContent)
        },
        () => {
            return adapter.getDefaultProgram(fileInfo.path)
        }
    )
}

export function confirmTypesForCompileResult(
    ts: typeof TS,
    logger: Logger,
    path: AdapterPath,
    fileInfo: QingkuaiFileInfo,
    updateContent: Setter<string>,
    getTsProgram: Getter<TS.Program | undefined>
) {
    let program: TS.Program | undefined

    let sourceFile!: TS.SourceFile
    let typeChecker!: TS.TypeChecker
    let componentFuncNode!: TS.VariableDeclaration

    const updateSourceFile = () => {
        program = getTsProgram()
        sourceFile = program?.getSourceFile(fileInfo.path)!
        typeChecker = program?.getTypeChecker()!
        return sourceFile
    }

    if (isUndefined(stateTs)) {
        setState({ ts })
    }

    if (fileInfo.typesConfirmed) {
        return
    }
    renameComponentExport(ts, path, fileInfo, updateContent)

    if (!updateSourceFile()) {
        return
    }

    let metaGenericText = ""
    let metaTypeParametersText = ""
    let templateTags: string[] = []
    let posOfSecondLineStart: number
    let metaType: MetaType | undefined

    try {
        posOfSecondLineStart = ts.getPositionOfLineAndCharacter(sourceFile, 1, 0)
    } catch {
        return
    }
    fileInfo.typesConfirmed = true

    let manualSlotsType: TS.Type | undefined
    const slotNames: ExtractedSlotName[] = []
    const typeExportRanges: Pair<number>[] = []
    const slotOutletCalls: ExtractedSlotOutlet[] = []
    const componentMemberRanges: ComponentMemberRange[] = []
    const slotContextGroups: ExtractedSlotContext[][][] = []
    const declaredSlots = new Map<string, ExtractedSlotDeclaration>()
    const [LSC, LSU] = [qingkuaiConstants.LSC, qingkuaiConstants.LSC.UTIL]

    const anyValueStr = LSU + ".anyValue"
    const metaInstanceId = "__qk__metaInstance"
    const emptyObjectStr = `${LSU}.EmptyObject`
    const insertion = new FileInsertion(fileInfo, updateContent)
    const getTypeDelayIndexesSet = new Set(fileInfo.getTypeDelayIndexes)
    const intrinsics = Array.from(META_MEMBER_IDS).filter(item => item !== "slots")

    const getOrCreateSlotIndex = (slotNameNode: TS.StringLiteral) => {
        let slotIndex = slotNames.findIndex(item => {
            return item.name === slotNameNode.text
        })
        if (slotIndex === -1) {
            slotNames.push({
                name: slotNameNode.text,
                sourceRange: fileInfo.getSourceRangeOfStringContent(slotNameNode)
            })
            slotIndex = slotNames.length - 1
            fileInfo.slotNames.push(slotNameNode.text)
        }
        return slotIndex
    }

    walkTsNode(sourceFile, node => {
        if (
            ts.isVariableDeclaration(node) &&
            node.initializer &&
            ts.isArrowFunction(node.initializer) &&
            node.name.getText() === LSC.COMPONENT &&
            isInTopScope(node)
        ) {
            componentFuncNode = node
        }

        if (ts.isObjectLiteralExpression(node) && isConfirmComponentArgument(node)) {
            componentMemberRanges.push(...collectComponentMemberRanges(ts, typeChecker, node))
        }

        if (!fileInfo.isTS) {
            ;((node as any).jsDoc as TS.JSDoc[] | undefined)?.forEach(jsDoc => {
                for (const jsDocTag of jsDoc.tags ?? []) {
                    if (
                        metaType ||
                        !ts.isJSDocTypedefTag(jsDocTag) ||
                        jsDocTag.name?.text !== META_TYPE_ID ||
                        !isInTopScope(jsDocTag)
                    ) {
                        continue
                    }
                    metaType = {
                        type: typeChecker.getTypeAtLocation(jsDocTag),
                        end: fileInfo.getSourceIndex(jsDocTag.name.getEnd()),
                        start: fileInfo.getSourceIndex(jsDocTag.name.getStart())
                    }
                    jsDocTag.parent.tags?.filter(ts.isJSDocTemplateTag)?.forEach(tag => {
                        tag.typeParameters.forEach(param => {
                            let templateTag = ` * @template `
                            const genericName = param.name.text
                            const constraintText = tag.constraint?.type.getText()
                            if (metaGenericText) {
                                metaGenericText += ", "
                            }
                            if (metaTypeParametersText) {
                                metaTypeParametersText += ", "
                            }
                            if (((metaTypeParametersText += genericName), constraintText)) {
                                templateTag += `{${constraintText}} `
                                metaTypeParametersText += ` extends ${constraintText}`
                            }
                            metaGenericText += `${genericName}`
                            templateTags.push(templateTag + genericName)
                        })
                    })
                }
            })
        } else if (
            (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) &&
            node.name.text === META_TYPE_ID &&
            !metaType &&
            isInTopScope(node)
        ) {
            if (node.typeParameters) {
                metaTypeParametersText = sourceFile.text.slice(
                    node.typeParameters.pos,
                    node.typeParameters.end
                )
            }
            node.typeParameters?.forEach(param => {
                if (metaGenericText) {
                    metaGenericText += ", "
                }
                metaGenericText += param.name.text
            })
            metaType = {
                type: typeChecker.getTypeAtLocation(node),
                end: fileInfo.getSourceIndex(node.name.getEnd()),
                start: fileInfo.getSourceIndex(node.name.getStart())
            }
        }

        if (!metaType && ts.isImportDeclaration(node) && isInTopScope(node)) {
            const identifiers: TS.Identifier[] = []
            if (node.importClause) {
                if (node.importClause.name) {
                    identifiers.push(node.importClause.name)
                }
                if (
                    node.importClause.namedBindings &&
                    !ts.isNamespaceImport(node.importClause.namedBindings)
                ) {
                    for (const spec of node.importClause.namedBindings.elements) {
                        identifiers.push(spec.name)
                    }
                }
            }
            for (const id of identifiers) {
                if (id.text !== META_TYPE_ID || metaType) {
                    continue
                }

                const symbol = typeChecker.getSymbolAtLocation(id)
                const aliasedSymbol = symbol && typeChecker.getAliasedSymbol(symbol)
                if (!aliasedSymbol || !(aliasedSymbol.flags & ts.SymbolFlags.Type)) {
                    continue
                }

                const aliasedDecl = aliasedSymbol.declarations?.[0]
                if (
                    !aliasedDecl ||
                    !(
                        ts.isTypeAliasDeclaration(aliasedDecl) ||
                        ts.isInterfaceDeclaration(aliasedDecl)
                    )
                ) {
                    continue
                }
                if (aliasedDecl.typeParameters?.length) {
                    fileInfo.pushDiagnostic(
                        fileInfo.getSourceIndex(id.getStart()),
                        fileInfo.getSourceIndex(id.getEnd()),
                        BadExternalMetaType(id.text),
                        true
                    )
                    continue
                }
                metaType = {
                    end: fileInfo.getSourceIndex(id.getEnd()),
                    start: fileInfo.getSourceIndex(id.getStart()),
                    type: typeChecker.getTypeAtLocation(aliasedDecl)
                }
                break
            }
        }

        // 插槽 outlet 的上下文：每个 outlet 一次调用，第二个参数是上下文对象字面量
        if (
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            ts.isIdentifier(node.expression.name) &&
            ts.isIdentifier(node.expression.expression) &&
            getTypeDelayIndexesSet.has(node.getStart()) &&
            ts.isStringLiteral(node.arguments[0]) &&
            ts.isObjectLiteralExpression(node.arguments[1]) &&
            node.expression.getText() === LSC.GET_TYPE_DELAY_MARKING
        ) {
            const group: ExtractedSlotContext[] = []
            const slotIndex = getOrCreateSlotIndex(node.arguments[0])
            for (const property of node.arguments[1].properties) {
                if (!ts.isPropertyAssignment(property)) {
                    continue
                }

                const propertyNameNode = property.name
                group.push({
                    property: {
                        name: ts.isStringLiteral(propertyNameNode)
                            ? propertyNameNode.text
                            : propertyNameNode.getText(),
                        sourceRange: fileInfo.getSourceRange(propertyNameNode)
                    },
                    valueType: typeChecker.typeToString(
                        typeChecker.getTypeAtLocation(property.initializer)
                    )
                })
            }

            const outletName = slotNames[slotIndex].name
            const outletNameRange = fileInfo.getSourceRangeOfStringContent(node.arguments[0])
            if (outletNameRange) {
                const nameRanges = fileInfo.slotOutletRanges.get(outletName) ?? []
                fileInfo.slotOutletRanges.set(outletName, nameRanges)
                nameRanges.push(outletNameRange)
            }
            slotOutletCalls.push({
                name: outletName,
                context: node.arguments[1],
                nameRange: outletNameRange,
                calleeEnd: node.expression.getEnd()
            })
            ;(slotContextGroups[slotIndex] ??= []).push(group)
        }

        // 组件只能导出值，记录诊断和需要擦除的类型导出范围
        const exportProperty = getExportPropertyInfo(ts, node)
        if (
            exportProperty &&
            ts.isReturnStatement(node.parent.parent) &&
            isComponentFuncReturns(node.parent)
        ) {
            let exportSymbol: TS.Symbol | undefined
            const nameNode = exportProperty.nameNode
            const localName = exportProperty.valueNode.text
            if (ts.isShorthandPropertyAssignment(node)) {
                exportSymbol = typeChecker.getShorthandAssignmentValueSymbol(node)
            } else {
                exportSymbol = typeChecker.getSymbolAtLocation(exportProperty.valueNode)
            }

            // 值为类型时没有值语义符号，在作用于中查找同名符号
            if (!exportSymbol) {
                const scopeSymbols = typeChecker.getSymbolsInScope(
                    node,
                    ts.SymbolFlags.Value |
                        ts.SymbolFlags.Type |
                        ts.SymbolFlags.Alias |
                        ts.SymbolFlags.Namespace
                )
                exportSymbol = scopeSymbols.find(s => s.name === localName)
            }
            if (exportSymbol && exportSymbol.flags & ts.SymbolFlags.Alias) {
                exportSymbol = typeChecker.getAliasedSymbol(exportSymbol)
            }

            if (exportSymbol && !(exportSymbol.flags & ts.SymbolFlags.Value)) {
                const exportedName = ts.isStringLiteral(nameNode)
                    ? nameNode.text
                    : nameNode.getText()
                fileInfo.pushDiagnostic(
                    fileInfo.getSourceIndex(nameNode.getStart()),
                    fileInfo.getSourceIndex(nameNode.getEnd()),
                    TypeExportNotAllowed(exportedName),
                    true
                )
                fileInfo.erasedExportNames.add(localName)

                // 连同属性后的逗号一起置空；内容长度不变，索引映射无需调整
                let end = node.getEnd()
                if (fileInfo.code[end] === ",") {
                    end++
                }
                typeExportRanges.push([node.getStart(), end])
            }
        }
    })

    // 擦除类型导出（用空格占位，保持内容长度不变，索引映射无需调整）
    if (typeExportRanges.length) {
        let code = fileInfo.code
        for (const [start, end] of typeExportRanges) {
            code = code.slice(0, start) + " ".repeat(end - start) + code.slice(end)
        }
        updateContent((fileInfo.code = code))
    }

    // 检查 Meta 及其成员类型是否符合约束
    if (metaType) {
        const NonObject = fileInfo.isTS ? MetaOrMemberNonObjectTs : MetaOrMemberNonObjectJs
        if (!(metaType.type.flags & ts.TypeFlags.Object)) {
            fileInfo.pushDiagnostic(metaType.start, metaType.end, NonObject(), true)
        }
        for (const property of typeChecker.getPropertiesOfType(metaType.type)) {
            const propStart = property.declarations?.[0]
                ? ((property.declarations[0] as any).name?.getStart?.() ??
                  property.declarations[0].getStart())
                : metaType.start
            const propEnd = property.declarations?.[0]
                ? ((property.declarations[0] as any).name?.getEnd?.() ??
                  property.declarations[0].getEnd())
                : metaType.end
            if (!META_MEMBER_IDS.has(property.name)) {
                fileInfo.pushDiagnostic(propStart, propEnd, UnknownMetaMember(property.name), true)
                continue
            }

            const propertyType = typeChecker.getTypeOfSymbolAtLocation(property, sourceFile)
            if (!isObjectLikeMemberType(ts, propertyType)) {
                fileInfo.pushDiagnostic(propStart, propEnd, NonObject(property.name), true)
                continue
            }
            if (property.name !== "slots") {
                continue
            }
            if (!(manualSlotsType = getObjectType(ts, propertyType))) {
                continue
            }

            // Meta["slots"] 对象的属性类型必须是形如 "(context: { ... }) => void" 的函数类型
            for (const slotProperty of typeChecker.getPropertiesOfType(manualSlotsType)) {
                let contextType: TS.Type | undefined
                let sourceRange: Pair<number> | undefined
                let contextParameter: TS.Symbol | undefined

                const slotName = slotProperty.name
                const declaration = slotProperty.declarations?.[0]
                const nameNode = declaration && (declaration as any).name
                const isOptional = !!(slotProperty.flags & ts.SymbolFlags.Optional)
                if (nameNode && declaration?.getSourceFile() === sourceFile) {
                    sourceRange = fileInfo.getSourceRange(nameNode)
                }
                if (!sourceRange) {
                    sourceRange = [metaType.start, metaType.end]
                }

                const slotDeclaration: ExtractedSlotDeclaration = {
                    sourceRange,
                    optional: isOptional
                }
                declaredSlots.set(slotName, slotDeclaration)
                fileInfo.declaredSlotRanges.set(slotName, sourceRange)

                const slotType = typeChecker.getNonNullableType(
                    typeChecker.getTypeOfSymbolAtLocation(slotProperty, sourceFile)
                )
                const signature = slotType.getCallSignatures()[0]
                if (signature?.parameters.length === 1) {
                    contextParameter = signature.parameters[0]
                }

                const contextParameterDecl =
                    contextParameter?.valueDeclaration ?? contextParameter?.declarations?.[0]
                if (contextParameter && !isRestParameter(contextParameterDecl)) {
                    contextType = typeChecker.getNonNullableType(
                        typeChecker.getTypeOfSymbolAtLocation(contextParameter, sourceFile)
                    )
                }
                if (!contextType || !(contextType.flags & ts.TypeFlags.Object)) {
                    fileInfo.pushDiagnostic(...sourceRange, InvalidMetaSlot(slotName), true)
                    continue
                }
                slotDeclaration.contextType = contextType

                // slots 契约中不能声明 name 属性，它是插槽名称的保留属性
                const nameProperty = typeChecker.getPropertyOfType(contextType, "name")
                if (nameProperty) {
                    const nameDeclaration = nameProperty.declarations?.find(declaration => {
                        return declaration.getSourceFile() === sourceFile
                    })
                    const namePropertyNode = nameDeclaration && (nameDeclaration as any).name
                    const nameRange = namePropertyNode
                        ? fileInfo.getSourceRange(namePropertyNode)
                        : undefined
                    fileInfo.pushDiagnostic(
                        ...(nameRange ?? sourceRange),
                        ReservedMetaSlotContextName(slotName),
                        true
                    )
                }
            }
        }
    }

    // 声明了 slots 契约时，需要在 getTypeDelayMarking 调用处加上类型参数，以检查上下文类型
    if (declaredSlots.size && !metaGenericText) {
        for (const { name, context, calleeEnd, nameRange } of slotOutletCalls) {
            if (!declaredSlots.get(name)?.contextType) {
                continue
            }

            const quotedName = stringify(name)
            const contextTypePrefix = `${LSU}.SlotContext<NonNullable<typeof ${metaInstanceId}["slots"][`
            if (fileInfo.isTS) {
                insertion.setEditIndex(calleeEnd)
                insertion.push(`<${contextTypePrefix}"`)
                insertion.push(quotedName.slice(1, -1), nameRange)
                insertion.push(`"]>>>`)
                insertion.flush()
            } else {
                const closingSourceIndex = fileInfo.getSourceIndex(
                    insertion.getEditedIndex(context.getEnd())
                )
                const contextEndSourceIndex: Pair<number> | undefined =
                    isNumber(closingSourceIndex) && closingSourceIndex !== -1
                        ? [closingSourceIndex, closingSourceIndex + 1]
                        : undefined
                insertion.setEditIndex(context.getEnd())
                insertion.push(")", contextEndSourceIndex)
                insertion.flush()

                // 包装层最后写入：内容映射覆盖 name 属性起点的映射，闭合括号的映射不能再盖回去
                insertion.setEditIndex(context.getStart())
                insertion.push(`((/** @type {${contextTypePrefix}"`)
                insertion.push(quotedName.slice(1, -1), nameRange)
                insertion.push(`"]>>} */ context) => context)(`)
                insertion.flush()
            }
        }
    }

    // 声明了 slots 契约时，需要检查插槽出口名称和契约是否匹配
    if (manualSlotsType) {
        const outletNames = new Set(slotOutletCalls.map(s => s.name))
        const hasStringIndexSignature = !!typeChecker.getIndexTypeOfType(
            manualSlotsType,
            ts.IndexKind.String
        )
        if (!hasStringIndexSignature) {
            for (const { name, nameRange } of slotOutletCalls) {
                if (!declaredSlots.has(name) && nameRange) {
                    fileInfo.pushDiagnostic(...nameRange, UndeclaredMetaSlot(name), true)
                }
            }
        }
        for (const [name, slot] of declaredSlots) {
            if (!slot.optional && !outletNames.has(name)) {
                fileInfo.pushDiagnostic(...slot.sourceRange, MissingMetaSlotOutlet(name), true)
            }
        }
    }

    const getIntrinsicType = (member: string, inArg?: boolean) => {
        if (!metaType) {
            return emptyObjectStr
        }

        const memberSymbol = typeChecker.getPropertyOfType(metaType.type, member)
        if (!memberSymbol) {
            return emptyObjectStr
        }
        if (inArg) {
            const memberType = `Meta${metaGenericText ? `<${metaGenericText}>` : ""}["${member}"]`
            if (member === "props" || member === "refs") {
                fileInfo.metaMemberTypeTexts[member] = memberType
            }
            return memberType
        }

        const inner = `typeof ${metaInstanceId}["${member}"]`
        return `${LSU}.Prettify<${member === "refs" ? inner : `Readonly<${inner}>`}>`
    }

    const getIntrinsicDeclrations = () => {
        let wrapMetaFuncType = "() => Meta"
        const partsOfResult: string[] = []
        if (metaTypeParametersText && metaGenericText) {
            wrapMetaFuncType = `<${metaTypeParametersText}>(meta: Meta<${metaGenericText}>) => typeof meta`
        }

        if (fileInfo.isTS) {
            partsOfResult.push(
                `const ${metaInstanceId} = (${anyValueStr} as (${wrapMetaFuncType}))();`
            )
            for (const item of intrinsics) {
                partsOfResult.push(`const ${item}: ${getIntrinsicType(item)} = ${anyValueStr};`)
            }
        } else {
            partsOfResult.push(
                `const ${metaInstanceId} = (/** @type ${wrapMetaFuncType} */() => {})();`
            )
            for (const item of intrinsics) {
                partsOfResult.push(
                    `/** @type {${getIntrinsicType(item)}} */\nconst ${item} = ${anyValueStr};`
                )
            }
        }
        return partsOfResult.join("\n")
    }

    if (isUndefined(componentFuncNode)) {
        logger?.warn(
            `confirmTypesForCompileResult: component func not found in ${fileInfo.path}, skip type confirmation`
        )
        return
    }

    if (fileInfo.isTS) {
        insertion.setEditIndex(posOfSecondLineStart)
        insertion.push(getIntrinsicDeclrations())
        insertion.flush()
        if (metaTypeParametersText) {
            insertion.setEditIndex(componentFuncNode.initializer!.getStart())
            insertion.push(`<${metaTypeParametersText}>`)
            insertion.flush()
        }
        insertion.setEditIndex(componentFuncNode.initializer!.getStart() + 5)
        insertion.push(
            intrinsics.reduce((ret, cur, index) => {
                const isLast = index === intrinsics.length - 1
                return `${ret}${cur}: ${getIntrinsicType(cur, true)}; ${isLast ? "slots: " : ""}`
            }, ": { ")
        )
    } else {
        insertion.setEditIndex(0)
        insertion.push(getIntrinsicDeclrations())
        insertion.flush()
        insertion.setEditIndex(componentFuncNode.parent.getStart())
        insertion.push("/**\n" + templateTags.join("\n") + "\n")
        insertion.push(
            intrinsics.reduce((ret, cur, index) => {
                const postfix = index === intrinsics.length - 1 ? " * @param {" : ""
                return `${ret} * @param {${getIntrinsicType(cur, true)}} meta.${cur}\n${postfix}`
            }, " * @param {Object} meta\n")
        )
    }

    if (manualSlotsType) {
        insertion.push(
            `${LSU}.NormalizeSlots<NonNullable<Meta${metaGenericText && `<${metaGenericText}>`}["slots"]>>`
        )
    } else if (slotNames.length) {
        insertion.push("{ ")
        for (let i = 0; i < slotNames.length; i++) {
            insertion.push(qingkuaiUtil.toPropertyKey(slotNames[i].name), slotNames[i].sourceRange)
            insertion.push("?")

            const groups = slotContextGroups[i]?.length ? slotContextGroups[i] : [[]]
            const normalize = shouldNormalizeSlotContext(groups)
            insertion.push(": (context: ")
            if (normalize) {
                insertion.push(`${LSU}.NormalizeSlotContext<`)
            }
            for (let g = 0; g < groups.length; g++) {
                insertion.push(g === 0 ? "{ " : " | { ")
                for (const { property, valueType } of groups[g]) {
                    insertion.push(qingkuaiUtil.toPropertyKey(property.name), property.sourceRange)
                    insertion.push(`: ${valueType}; `)
                }
                insertion.push("}")
            }
            if (normalize) {
                insertion.push(">")
            }
            insertion.push(") => void;")
        }
        insertion.push(" }")
    } else {
        insertion.push(`${LSU_AND_DOT}EmptyObject`)
    }
    if (fileInfo.isTS) {
        insertion.push("}")
    } else {
        insertion.push("} meta.slots\n */\n")
    }
    insertion.flush()

    // 更新组件成员区间的范围为编辑后的索引
    fileInfo.componentMemberRanges = componentMemberRanges.map(item => {
        return {
            ...item,
            range: [
                insertion.getEditedIndex(item.range[0]),
                insertion.getEditedIndex(item.range[1])
            ]
        }
    })
    updateSourceFile()

    const sourceFileSymbol = typeChecker.getSymbolAtLocation(sourceFile)!
    const defaultExportSymbol = sourceFileSymbol.exports?.get(ts.InternalSymbolName.Default)
    if (defaultExportSymbol) {
        const defaultExportType = typeChecker.getTypeOfSymbolAtLocation(
            defaultExportSymbol,
            sourceFile
        )
        const typeStr = typeChecker.typeToString(
            defaultExportType,
            sourceFile,
            ts.TypeFormatFlags.NoTruncation
        )
        fileInfo.defaultExportTypeStr = typeStr.replaceAll(LSU_AND_DOT, "")
    }
}

// 记录组件实参对象中 props / refs 及其直接属性的区间，供诊断时直接定位成员和属性
function collectComponentMemberRanges(
    ts: typeof TS,
    checker: TS.TypeChecker,
    argumentObject: TS.ObjectLiteralExpression
): ComponentMemberRange[] {
    const outerCall = argumentObject.parent
    const result: ComponentMemberRange[] = []
    if (!ts.isCallExpression(outerCall) || !ts.isCallExpression(outerCall.expression)) {
        return result
    }

    const componentExpression = outerCall.expression.arguments[0]
    const componentFilePath = componentExpression
        ? getComponentDeclaredFileName(componentExpression, checker)
        : undefined
    for (const property of argumentObject.properties) {
        if (
            !ts.isPropertyAssignment(property) ||
            !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) ||
            !TAG_ATTRIBUTE_MEMBER_IDS.has(property.name.text) ||
            !ts.isObjectLiteralExpression(property.initializer)
        ) {
            continue
        }

        const member = property.name.text
        result.push({
            member,
            componentFilePath,
            range: [property.getStart(), property.getEnd()]
        })

        for (const attribute of property.initializer.properties) {
            if (
                ts.isPropertyAssignment(attribute) &&
                (ts.isIdentifier(attribute.name) || ts.isStringLiteral(attribute.name))
            ) {
                result.push({
                    member,
                    componentFilePath,
                    attribute: attribute.name.text,
                    range: [attribute.getStart(), attribute.getEnd()]
                })
            }
        }
    }
    return result
}

function renameComponentExport(
    ts: typeof TS,
    path: AdapterPath,
    fileInfo: QingkuaiFileInfo,
    updateContent: Setter<string>
) {
    if (fileInfo.componentNameApplied) {
        return
    }
    fileInfo.componentNameApplied = true

    const requested = getComponentNameFromFilePath(fileInfo.path, path)
    const sourceFile = ts.createSourceFile(
        fileInfo.path,
        fileInfo.code,
        ts.ScriptTarget.Latest,
        true,
        fileInfo.isTS ? ts.ScriptKind.TS : ts.ScriptKind.JS
    )
    const baseName = requested || "Anonymous"
    const identifiers = getModuleScopeIdentifiers(ts, sourceFile)

    let name = baseName
    for (let i = 1; identifiers.has(name); i++) {
        name = baseName + i
    }

    if (!requested) {
        fileInfo.pushDiagnostic(0, 0, ComponentNameNotDerivable(name), true)
    } else if (name !== requested) {
        fileInfo.pushDiagnostic(
            ...(fileInfo.getSourceRange(identifiers.get(requested)!) ?? [0, 0]),
            ComponentNameConflict(requested, name),
            true
        )
    }

    const starts: number[] = []
    const carrier = qingkuaiConstants.LSC.COMPONENT_DEFAULT
    const replacement = new FileReplacement(fileInfo, updateContent)
    for (let i = 0, index = fileInfo.code.length; i < 2; i++) {
        index = fileInfo.code.lastIndexOf(carrier, index)
        if (index === -1 || starts.includes(index)) {
            return
        }
        starts.push(index)
        index -= carrier.length
    }
    for (const start of starts) {
        replacement.replace(start, start + carrier.length, name)
    }
    replacement.flush()
}

function getModuleScopeIdentifiers(ts: typeof TS, sourceFile: TS.SourceFile) {
    const identifiers = new Map<string, TS.Identifier>()
    for (const statement of sourceFile.statements) {
        if (ts.isImportDeclaration(statement)) {
            const importClause = statement.importClause
            if (!importClause || importClause.isTypeOnly) {
                continue
            }
            if (importClause.name) {
                identifiers.set(importClause.name.text, importClause.name)
            }

            const namedBindings = importClause.namedBindings
            if (!namedBindings) {
                continue
            }
            if (ts.isNamespaceImport(namedBindings)) {
                identifiers.set(namedBindings.name.text, namedBindings.name)
            } else {
                for (const element of namedBindings.elements) {
                    if (!element.isTypeOnly) {
                        identifiers.set(element.name.text, element.name)
                    }
                }
            }
            continue
        }
        if (ts.isImportEqualsDeclaration(statement)) {
            identifiers.set(statement.name.text, statement.name)
            continue
        }
        if (ts.isVariableStatement(statement)) {
            for (const declaration of statement.declarationList.declarations) {
                collectBindingNames(ts, declaration.name, identifiers)
            }
            continue
        }
        if (
            ts.isFunctionDeclaration(statement) ||
            ts.isClassDeclaration(statement) ||
            ts.isEnumDeclaration(statement)
        ) {
            if (statement.name) {
                identifiers.set(statement.name.text, statement.name)
            }
        }
    }
    for (const name of [...identifiers.keys()]) {
        if (name.startsWith(qingkuaiConstants.PRESERVED_IDPREFIX)) {
            identifiers.delete(name)
        }
    }
    return identifiers
}

function collectBindingNames(
    ts: typeof TS,
    name: TS.BindingName,
    identifiers: Map<string, TS.Identifier>
) {
    if (ts.isIdentifier(name)) {
        identifiers.set(name.text, name)
        return
    }
    for (const element of name.elements) {
        if (!ts.isOmittedExpression(element)) {
            collectBindingNames(ts, element.name, identifiers)
        }
    }
}

function getExportPropertyInfo(ts: typeof TS, node: TS.Node) {
    if (ts.isShorthandPropertyAssignment(node)) {
        return {
            nameNode: node.name,
            valueNode: node.name
        }
    }
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.initializer)) {
        return {
            nameNode: node.name,
            valueNode: node.initializer
        }
    }
    return undefined
}

// 成员类型是否可视为对象类型：对象，或“对象 | undefined”这类可选成员联合。
function isObjectLikeMemberType(ts: typeof TS, type: TS.Type): boolean {
    if (type.flags & ts.TypeFlags.Object) {
        return true
    }
    if (type.isUnion()) {
        return type.types.every(part => {
            return part.flags & (ts.TypeFlags.Object | ts.TypeFlags.Undefined)
        })
    }
    return false
}

// 从可选成员的联合类型中取对象部分中取出对象类型
function getObjectType(ts: typeof TS, type: TS.Type): TS.Type | undefined {
    if (type.flags & ts.TypeFlags.Object) {
        return type
    }
    if (type.isUnion()) {
        return type.types.find(part => {
            return part.flags & ts.TypeFlags.Object
        })
    }
    return undefined
}

// 同名插槽多个出口的上下文键集不一致时，联合类型无法直接解构，需要补键归一化
function shouldNormalizeSlotContext(groups: ExtractedSlotContext[][]) {
    if (groups.length < 2) {
        return false
    }

    const getSlotContextKeys = (group: ExtractedSlotContext[]) => {
        return new Set(group.map(item => item.property.name))
    }

    const firstKeys = getSlotContextKeys(groups[0])
    return groups.some(group => {
        const keys = getSlotContextKeys(group)
        return keys.size !== firstKeys.size || [...keys].some(key => !firstKeys.has(key))
    })
}
