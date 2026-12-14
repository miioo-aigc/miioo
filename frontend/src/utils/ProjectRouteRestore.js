// Only a successful list read can consume the initial route; failures leave it pending.
export function createProjectRouteRestore(route, storage, session, ownerId = null) {
  const key = route.key !== 'home' ? route.key : storage.getItem('miioo_active_key');
  const projectId = route.projectId
    || (route.key === 'home' ? storage.getItem('miioo_active_project_id') : null);
  let owner = ownerId;
  let pending = key === 'project' && projectId
    ? { projectId, step: route.projectId ? route.step : null, session }
    : null;
  return {
    cancel() { pending = null; },
    adoptSession(currentSession, currentOwnerId) {
      if (!pending || (owner && currentOwnerId && owner !== currentOwnerId)) return false;
      owner = currentOwnerId;
      pending = { ...pending, session: currentSession };
      return true;
    },
    consume(projects, currentSession) {
      const target = pending;
      if (!target) return null;
      pending = null;
      if (target.session !== currentSession) return null;
      return { ...target, exists: projects.some((project) => project.id === target.projectId) };
    },
  };
}
