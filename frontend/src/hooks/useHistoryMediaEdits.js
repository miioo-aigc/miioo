/** 资产编辑由受理端固定 today_recent 会话，不走旧保存。 */
import { getAuthSessionGeneration } from "../api/request";
import { useMemo } from "react";
import { useAssetAsyncScope } from "./useAssetAsyncScope";
import { createAssetConversationEditAction } from "../components/assets/AssetConversationEditAction";
import { enterAcceptedAssetConversation } from "../components/creation/CreationConversationEntry";
export default function useHistoryMediaEdits({ enabled, item, api, ownerId }) {
  const capture = useAssetAsyncScope(JSON.stringify([ownerId, item.id, enabled]));
  return useMemo(() => {
    if (!enabled) return {};
    const generation = getAuthSessionGeneration();
    let action;
    const transport = api?.conversationEdits || api?.history?.conversationEdits;
    const createAction = () => { const ticket = capture(); return createAssetConversationEditAction({ ownerId, transport,
      isCurrent: () => ticket.isCurrent() && generation === getAuthSessionGeneration(),
      onAccepted: (receipt, type) => enterAcceptedAssetConversation(ownerId, receipt, { storage: window.localStorage,
        genType: type === "audio" ? "dubbing" : type, preview: Boolean(transport?.developmentPreview) }),
    }); };
    const submit = (options) => { action ||= createAction(); return action(item, options); };
    return { image: Object.assign(() => {}, { submitEdit: ({ options }) => submit(options) }),
      video: async (_source, options, onStarted) => { const result = await submit(options); onStarted?.(); return result; }, audio: submit };
  }, [enabled, item, api, ownerId, capture]);
}
