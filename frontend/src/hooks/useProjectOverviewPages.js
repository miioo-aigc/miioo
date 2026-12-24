import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exampleOverviewPages } from '../utils/exampleOverviewPages.js';
import { apiReadOverviewCategory } from '../api/ProjectOverviewMedia.js';
import { getAuthSessionGeneration } from '../api/request.js';
import { subscribeAssetChanges } from '../utils/assetManagementEvents';
import { createOverviewPageController } from '../utils/projectOverviewPageController.js';

function useSection(section, projectId, episodeId, auth, version) {
  const scope = projectId + ':' + (episodeId || '') + ':' + auth;
  const [state, setState] = useState({ scope: null, pages: {} });
  const controller = useRef(null);
  useEffect(() => {
    if (!projectId) return;
    const instance = createOverviewPageController({ projectId, episodeId, readPage: apiReadOverviewCategory,
      isCurrent: () => auth === getAuthSessionGeneration(), onChange: pages => setState({ scope, pages }) });
    controller.current = instance;
    void instance.read(section);
    return () => { instance.dispose(); if (controller.current === instance) controller.current = null; };
  }, [projectId, episodeId, auth, scope, version, section]);
  const read = useCallback(cursor => controller.current?.read(section, cursor), [section]);
  return [state.scope === scope ? state.pages[section] : undefined, read];
}

export function useProjectOverviewPages(projectId, episodeId, example) {
  const publicPages = useMemo(() => example && exampleOverviewPages(example, episodeId), [example, episodeId]);
  const auth = getAuthSessionGeneration();
  const [version, setVersion] = useState(0);
  useEffect(() => subscribeAssetChanges(({ domain }) => { if (domain === 'focus') setVersion(value => value + 1); }), []);
  const id = example ? null : projectId;
  const [storyboards, readShots] = useSection('storyboards', id, episodeId, auth, version);
  const [films, readFilms] = useSection('exports', id, null, auth, version);
  const read = useCallback((section, cursor) => (section === 'storyboards' ? readShots : readFilms)(cursor), [readShots, readFilms]);
  const pages = useMemo(() => publicPages || { storyboards, exports: films }, [publicPages, storyboards, films]);
  return { pages, read };
}
