import type {
    InsertSnippetParams,
    GetCompletionsParms,
    GetCompletionsResult,
    ResolveCompletionParams,
    TPICCommonRequestParams
} from "../../../../types/communication"
import type { CompletionItem, CompletionTriggerKind } from "vscode-languageserver"
import type { CompletionHandler, ResolveCompletionHandler } from "../types/handlers"
import type { ComponentTagCompletionItem, AttributeCompletionItem } from "../../../../types/common"

import {
    doComplete,
    ScriptCompletionDetail,
    resolveScriptBlockCompletion
} from "qingkuai-language-service"
import { isString } from "../../../../shared-util/assert"
import { tpic, documents, connection, isTestingEnv } from "../state"
import { getCompileResult, getCompileResultByPath } from "../compile"
import { LS_HANDLERS, ProjectKind, TP_HANDLERS } from "../../../../shared-util/constant"

export const complete: CompletionHandler = async ({ textDocument, position, context }, token) => {
    const document = documents.get(textDocument.uri)
    if (!document || token.isCancellationRequested) {
        return null
    }

    const offset = document.offsetAt(position)
    const cr = await getCompileResult(document)
    const trigger = context?.triggerCharacter || ""
    const projectKind = await tpic.sendRequest<string, ProjectKind>(
        TP_HANDLERS.GetProjectKind,
        cr.filePath
    )

    // 在客户端指定文档中插入代码片段
    const insertSnippetOfDocument = (snippet: string | InsertSnippetParams) => {
        connection.sendNotification(LS_HANDLERS.InsertSnippet, {
            ...(isString(snippet) ? { text: snippet } : snippet),
            uri: document.uri,
            version: document.version
        } satisfies InsertSnippetParams)
    }

    return await doComplete(
        cr,
        offset,
        trigger,
        isTestingEnv,
        projectKind,
        insertSnippetOfDocument,
        getComponentTagCompletions,
        getAttributeCompletions,
        getScriptCompletions,
        context?.triggerKind
    )
}

export const resolveCompletion: ResolveCompletionHandler = async (item, token) => {
    if (!isString(item.data?.kind) || token.isCancellationRequested) {
        return item
    }
    return await resolveScriptBlockCompletion(
        item,
        getCompileResultByPath,
        getScriptCompletionDetail
    )
}

async function getComponentTagCompletions(fileName: string): Promise<ComponentTagCompletionItem[]> {
    return await tpic.sendRequest<string, ComponentTagCompletionItem[]>(
        TP_HANDLERS.GetComponentTagCompletions,
        fileName
    )
}

async function getAttributeCompletions(fileName: string, pos: number) {
    return await tpic.sendRequest<TPICCommonRequestParams, AttributeCompletionItem[] | null>(
        TP_HANDLERS.GetAttributeCompletions,
        {
            pos,
            fileName
        }
    )
}

async function getScriptCompletions(
    fileName: string,
    pos: number,
    triggerCharacter: string,
    triggerKind: CompletionTriggerKind | undefined
): Promise<GetCompletionsResult | null> {
    return await tpic.sendRequest<GetCompletionsParms>(TP_HANDLERS.GetCompletion, {
        fileName,
        pos,
        triggerKind,
        triggerCharacter
    })
}

async function getScriptCompletionDetail(item: CompletionItem): Promise<ScriptCompletionDetail> {
    return await tpic.sendRequest<ResolveCompletionParams>(
        TP_HANDLERS.ResolveCompletionItem,
        item.data
    )
}
