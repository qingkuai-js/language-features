import type { GeneralFunc } from "../../../../types/util"
import type { PromiseWithState } from "../../../../types/common"
import type { IpcParticipant } from "../../../../shared-util/ipc/types"

export type SetStateOptions = Partial<{
    tpic: IpcParticipant
    workspaceReadyNotified: boolean
    tpicConnectedResolver: GeneralFunc
    tpicConnectedPromise: PromiseWithState
    limitedScriptLanguageFeatures: boolean
}>
