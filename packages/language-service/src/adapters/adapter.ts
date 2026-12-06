import type TS from "typescript"

import type {
    AdapterTsProject,
    FileReferenceOptions,
    AdapterTsProjectService
} from "../types/adapter"
import type {
    GetQingkuaiConfigFunc,
    GetUserPreferencesFunc,
    CompileIntermidiateFunc,
    GetFormattingOptionsFunc,
    UpdateQingkuaiFileContentFunc
} from "../types/service"
import type {
    UpdateContentParams,
    GetCompletionsParms,
    SignatureHelpParams,
    ResolveCompletionParams,
    TPICCommonRequestParams,
    ResolveFilePathParams
} from "../../../../types/communication"
import type { QingkuaiFileInfo } from "./file"
import type { Getter } from "../../../../types/util"
import type { Logger } from "../../../../shared-util/log"
import type { AdapterFS, AdapterPath, TsNormalizedPath } from "../../../../types/common"

import {
    getAndConvertCompletionInfo,
    getAndConvertCompletionDetail,
    getAndConvertComponentTagCompletions
} from "./convert/completion"
import { setState } from "./state"
import { proxyProject } from "./proxies"
import { resolveFilePath } from "./convert/file"
import { getNavigationTree } from "./convert/navtree"
import { getAndConvertHoverTip } from "./convert/hover"
import { LocationConvertor } from "./convert/localtions"
import { getAndConvertReferences } from "./convert/reference"
import { getAndConvertDiagnostics } from "./convert/diagnostic"
import { getAndConvertInlayHints } from "./convert/inlay-hint"
import { getAndConvertSignatureHelp } from "./convert/signature"
import { isQingkuaiFileName } from "../../../../shared-util/assert"
import { ensureGetQingkuaiFileInfo, updateQingkuaiFile } from "./file"
import { getAndConvertAttributeCompletions } from "./convert/component"
import { findAndConvertImplementations } from "./convert/implementation"
import { confirmTypesForCompileResultWithAdapter } from "./convert/content"
import { getAndConvertDefinitions, getAndConvertTypeDefinitions } from "./convert/definition"
import { getAndConvertPrepareRenameLocation, getAndConvertRenameLocations } from "./convert/rename"

export class TypescriptAdapter {
    private initialized = false
    private hostCallbackDepth = 0
    private pendingTypeConfirmations = new Set<QingkuaiFileInfo>()

    public service = new AdapterService(this)
    public qingkuaiFileInfos = new Map<TsNormalizedPath, QingkuaiFileInfo>()

    constructor(
        public ts: typeof TS,
        public logger: Logger,
        public fs: AdapterFS,
        public path: AdapterPath,
        public compile: CompileIntermidiateFunc,
        public projectService: AdapterTsProjectService,
        public getQingkuaiConfig: GetQingkuaiConfigFunc,
        public updateContent: UpdateQingkuaiFileContentFunc,
        public getUserPreferences: GetUserPreferencesFunc,
        public getFormattingOptions: GetFormattingOptionsFunc
    ) {
        setState({ ts })
    }

    // 确定所有 qingkuai 文件的 Props、Refs 以及 Slots 类型定义
    initilize() {
        if (this.initialized) {
            return
        }
        for (const [_, fileInfo] of this.qingkuaiFileInfos) {
            if (!fileInfo.typesConfirmed) {
                this.confirmTypes(fileInfo)
            }
        }
        this.initialized = true
    }

    markProjectsAsDirty() {
        this.forEachProject(project => {
            // @ts-expect-error: access private method
            project.markAsDirty?.()
        })
    }

    // 在 host 回调中运行指定函数，确保在回调结束后再进行类型确认
    runInHostCallback<T>(callback: Getter<T>): T {
        this.hostCallbackDepth++
        try {
            return callback()
        } finally {
            if (--this.hostCallbackDepth === 0 && this.pendingTypeConfirmations.size) {
                queueMicrotask(() => this.flushPendingTypeConfirmations())
            }
        }
    }

    confirmTypes(fileInfo: QingkuaiFileInfo) {
        if (this.hostCallbackDepth) {
            this.pendingTypeConfirmations.add(fileInfo)
            return
        }
        confirmTypesForCompileResultWithAdapter(this, fileInfo)
    }

    forEachProject(callback: (project: TS.server.Project) => void) {
        this.projectService.forEachProject?.(callback)
    }

    proxyProject(project: AdapterTsProject) {
        proxyProject(this, project)
    }

    getNormalizedPath(fileName: string) {
        return this.ts.server.toNormalizedPath(fileName)
    }

    getDefaultSourceFile(path: TsNormalizedPath) {
        return this.getDefaultProgram(path)?.getSourceFile(path)
    }

    getDefaultProgram(path: TsNormalizedPath) {
        return this.getDefaultLanguageService(path)?.getProgram()
    }

    getDefaultLanguageService(path: TsNormalizedPath) {
        return this.getDefaultProject(path)?.getLanguageService()
    }

    getDefaultProject(path: TsNormalizedPath) {
        return this.projectService.getDefaultProjectForFile(path, false)
    }

    private flushPendingTypeConfirmations() {
        const pending = this.pendingTypeConfirmations
        this.pendingTypeConfirmations = new Set()
        for (const fileInfo of pending) {
            if (
                !fileInfo.typesConfirmed &&
                this.qingkuaiFileInfos.get(fileInfo.path) === fileInfo
            ) {
                try {
                    this.confirmTypes(fileInfo)
                } catch (error) {
                    this.logger.error(`Failed to confirm types of ${fileInfo.path}: ${error}`)
                }
            }
        }
    }
}

class AdapterService {
    constructor(private adapter: TypescriptAdapter) {}

    // 获取引用指定文件的文件名列表
    getFileReferences(fileName: string, options?: FileReferenceOptions) {
        const referenceFileNames = new Set<string>()
        const find = (by: string) => {
            this.adapter.forEachProject(project => {
                const languageService = project.getLanguageService()
                languageService.getFileReferences(by).forEach(entry => {
                    if (!options?.justOpening || this.isFileOpening(entry.fileName)) {
                        referenceFileNames.add(entry.fileName)
                    }
                    if (options?.recursive) {
                        find(entry.fileName)
                    }
                })
            })
        }
        return (find(fileName), Array.from(referenceFileNames))
    }

    getPackagePath(from: string, packageName: string) {
        const path = this.adapter.getNormalizedPath(from)
        const project = this.adapter.getDefaultProject(path)
        const program = project?.getLanguageService().getProgram()
        const compilerOptions = program?.getCompilerOptions()
        const sourceFile = this.adapter.getDefaultSourceFile(path)
        if (!project || !compilerOptions || !sourceFile) {
            return ""
        }

        const literal = this.adapter.ts.factory.createStringLiteral(packageName)

        // @ts-expect-error: set private property
        literal.parent = sourceFile

        const resolvedModules = project.resolveModuleNameLiterals?.(
            [literal],
            path,
            undefined,
            compilerOptions,
            sourceFile,
            undefined
        )
        return resolvedModules?.[0]?.resolvedModule?.resolvedFileName ?? ""
    }

    isFileOpening(fileName: string) {
        if (isQingkuaiFileName(fileName)) {
            return this.adapter.service.ensureGetQingkuaiFileInfo(fileName).isOpen
        }
        return this.adapter.projectService.openFiles.has(
            this.adapter.projectService.toPath(fileName)
        )
    }

    confirmTypes(fileInfo: QingkuaiFileInfo) {
        this.adapter.confirmTypes(fileInfo)
    }

    createLocationConvertor(fileName: string) {
        return new LocationConvertor(this.adapter, fileName)
    }

    resolveFilePath(params: ResolveFilePathParams) {
        return resolveFilePath(this.adapter, params)
    }

    getHoverTip(params: TPICCommonRequestParams) {
        return getAndConvertHoverTip(this.adapter, params)
    }

    getDiagnostics(fileName: string) {
        return getAndConvertDiagnostics(this.adapter, fileName)
    }

    getInlayHints(fileName: string) {
        return getAndConvertInlayHints(this.adapter, fileName)
    }

    getNavigationTree(fileName: string) {
        return getNavigationTree(this.adapter, fileName)
    }

    getSignatureHelp(params: SignatureHelpParams) {
        return getAndConvertSignatureHelp(this.adapter, params)
    }

    getImplementations(params: TPICCommonRequestParams) {
        return findAndConvertImplementations(this.adapter, params)
    }

    getReferences(params: TPICCommonRequestParams) {
        return getAndConvertReferences(this.adapter, params)
    }

    getDefinitions(params: TPICCommonRequestParams) {
        return getAndConvertDefinitions(this.adapter, params)
    }

    getTypeDefinitions(params: TPICCommonRequestParams) {
        return getAndConvertTypeDefinitions(this.adapter, params)
    }

    getCompletionInfo(params: GetCompletionsParms) {
        return getAndConvertCompletionInfo(this.adapter, params)
    }

    getCompletionDetail(params: ResolveCompletionParams) {
        return getAndConvertCompletionDetail(this.adapter, params)
    }

    getRenameLocations(params: TPICCommonRequestParams) {
        return getAndConvertRenameLocations(this.adapter, params)
    }

    getAndConvertPrepareRenameLocation(params: TPICCommonRequestParams) {
        return getAndConvertPrepareRenameLocation(this.adapter, params)
    }

    getComponentTagCompletions(fileName: string) {
        return getAndConvertComponentTagCompletions(this.adapter, fileName)
    }

    getAttributeCompletions(params: TPICCommonRequestParams) {
        return getAndConvertAttributeCompletions(this.adapter, params)
    }

    updateQingkuaiFile(params: UpdateContentParams) {
        return updateQingkuaiFile(this.adapter, params)
    }

    ensureGetQingkuaiFileInfo(fileName: string) {
        return ensureGetQingkuaiFileInfo(this.adapter, this.adapter.getNormalizedPath(fileName))
    }
}
