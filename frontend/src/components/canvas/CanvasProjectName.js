import { validateName } from '../../utils/nameRules.js';
export { NAME_MAX_LENGTH as PROJECT_NAME_MAX_LENGTH, normalizeName as normalizeProjectName } from '../../utils/nameRules.js';

export function validateProjectName(value) {
  return validateName(value).replace(/^名称/, '项目名称');
}
