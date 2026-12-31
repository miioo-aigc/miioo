import { notifyMediaEditAccepted } from '../stores/mediaEditNotice.js';
import { assetImageTurn, imagePreview } from '../components/assets/AssetImageTurn.js';
import { creationConversationTransport } from '../api/CreationConversationHttp.js';

import { getAuthSessionGeneration } from "../api/request";
import { useMemo } from "react";
import { useAssetAsyncScope } from "./useAssetAsyncScope";
import { createAssetConversationEditAction } from "../components/assets/AssetConversationEditAction";

export default function useHistoryMediaEdits({ enabled, item, api, ownerId }) {
  const capture = useAssetAsyncScope(JSON.stringify([ownerId, item.id, enabled]));
  return useMemo(() => {
    if (!enabled) return {};
    const generation = getAuthSessionGeneration();
    let action;
    const configured = api?.conversationEdits || api?.history?.conversationEdits;
    const createAction = () => { const ticket = capture(); const isCurrent = () => ticket.isCurrent() && generation === getAuthSessionGeneration();
      const transport = configured || assetImageTurn(creationConversationTransport, item, isCurrent, undefined, ownerId);
      const accept = createAssetConversationEditAction({ ownerId, transport, isCurrent, onAccepted: notifyMediaEditAccepted });
      return async (source, options) => {
        const receipt = await accept(source, options);
        if (receipt.turn.mediaType === 'audio') return receipt;
        return transport.usesTurns ? imagePreview(creationConversationTransport, receipt, isCurrent) : receipt;
      };
    };
    const submit = (options) => { action ||= createAction(); return action(item, options); };
    return { image: Object.assign(() => {}, { workbench: !configured, submitEdit: ({ options }) => submit(options) }),
      video: async (_source, options, onStarted) => { const result = await submit(options); onStarted?.(); return result; }, audio: submit };
  }, [enabled, item, api, ownerId, capture]);
}
