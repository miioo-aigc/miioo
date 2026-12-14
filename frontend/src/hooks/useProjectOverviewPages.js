import { useCallback, useEffect, useRef, useState } from 'react';
import { apiReadOverviewCategory } from '../api/ProjectOverviewMedia.js';
import { getAuthSessionGeneration } from '../api/request.js';
import { subscribeAssetChanges } from '../utils/assetManagementEvents';
import { createOverviewPageController } from '../utils/projectOverviewPageController.js';

export function useProjectOverviewPages(projectId, episodeId) {
  const auth = getAuthSessionGeneration();
  const scope = projectId + ':' + (episodeId || '') + ':' + auth;
  const [state, setState] = useState({ scope: null, pages: {} });
  const controller = useRef(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const instance = createOverviewPageController({ projectId, episodeId, readPage: apiReadOverviewCategory,
      isCurrent: () => auth === getAuthSessionGeneration(), onChange: pages => setState({ scope, pages }) });
    controller.current = instance;
    for (const section of ['storyboards', 'audio', 'exports']) void instance.read(section);
    return () => { instance.dispose(); if (controller.current === instance) controller.current = null; };
  }, [projectId, episodeId, auth, scope, version]);
  useEffect(() => subscribeAssetChanges(({ domain }) => { if (domain === 'focus') setVersion(value => value + 1); }), []);
  const read = useCallback((section, cursor) => controller.current?.read(section, cursor), []);
  return { pages: state.scope === scope ? state.pages : {}, read };
}
