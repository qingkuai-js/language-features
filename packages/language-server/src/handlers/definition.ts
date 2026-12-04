import type {
    FindDefinitionsResult,
    TPICCommonRequestParams,
    FindDefinitionsResultItem,
    GetDeclaredSlotLocationParams
} from "../../../../types/communication"
import type { Pair, CompileResult } from "../../../../types/common"
import type { DefinitionHandler, TypeDefinitionHandler } from "../types/handlers"

import { resolveFilePath } from "./file"
import { TP_HANDLERS } from "../../../../shared-util/constant"
import { getCompileResult, getCompileResultByPath } from "../compile"
import { tpic, documents, limitedScriptLanguageFeatures } from "../state"
import { findDefinitions as _findDefinitions } from "qingkuai-language-service"
import { findTypeDefinitions as _findTypeDefinitions } from "qingkuai-language-service"

export const findDefinitions: DefinitionHandler = async ({ textDocument, position }, token) => {
    const document = documents.get(textDocument.uri)
    if (limitedScriptLanguageFeatures || !document || token.isCancellationRequested) {
        return null
    }

    const cr = await getCompileResult(document)
    const offset = document.offsetAt(position)
    return _findDefinitions(
        cr,
        offset,
        resolveFilePath,
        findScriptBlockDefinitions,
        getCompileResultByPath,
        getDeclaredSlotLocation
    )
}

export const findTypeDefinitions: TypeDefinitionHandler = async (
    { textDocument, position },
    token
) => {
    const document = documents.get(textDocument.uri)
    if (!document || limitedScriptLanguageFeatures || token.isCancellationRequested) {
        return null
    }

    const cr = await getCompileResult(document)
    const offset = document.offsetAt(position)
    return await _findTypeDefinitions(cr, offset, findScriptBlockTypeDefinitions)
}

async function findScriptBlockDefinitions(
    cr: CompileResult,
    pos: number
): Promise<FindDefinitionsResult | null> {
    return await tpic.sendRequest<TPICCommonRequestParams>(TP_HANDLERS.FindDefinition, {
        pos,
        fileName: cr.filePath
    })
}

async function getDeclaredSlotLocation(
    fileName: string,
    slotName: string
): Promise<Pair<number> | null> {
    return await tpic.sendRequest<GetDeclaredSlotLocationParams, Pair<number> | null>(
        TP_HANDLERS.GetDeclaredSlotLocation,
        { fileName, slotName }
    )
}

async function findScriptBlockTypeDefinitions(
    fileName: string,
    pos: number
): Promise<FindDefinitionsResultItem[] | null> {
    return await tpic.sendRequest<TPICCommonRequestParams>(TP_HANDLERS.FindTypeDefinition, {
        fileName,
        pos
    })
}
