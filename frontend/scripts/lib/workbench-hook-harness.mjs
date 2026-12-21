import { readFile } from 'node:fs/promises';

const sameDeps = (first, next) => first?.length === next?.length && first?.every((item, index) => Object.is(item, next[index]));

export async function hookFixture(path, symbol, environment) {
  const moduleUrl = new URL(path, import.meta.url);
  let code = (await readFile(moduleUrl, 'utf8'))
    .replaceAll('import.meta.url', JSON.stringify(moduleUrl.href))
    .replace(/^import[\s\S]*? from ['"][^'"]+['"];\n/gm, '')
    .replace(/export (default )?function/g, 'function')
    .replace(/^export const /gm, 'const ');
  if (path.endsWith('.jsx')) {
    const { transformWithOxc } = await import('vite');
    code = code.replace(/^export (?:default \w+|\{[^}]*\});$/gm, '');
    code = (await transformWithOxc(code, path, { jsx: { runtime: 'classic', pragma: 'element', pragmaFrag: 'Fragment' } })).code;
  }
  const slots = [];
  const effects = [];
  let cursor = 0;
  const useState = initial => {
    const index = cursor++;
    if (!slots[index]) slots[index] = { value: typeof initial === 'function' ? initial() : initial };
    return [slots[index].value, update => {
      slots[index].value = typeof update === 'function' ? update(slots[index].value) : update;
    }];
  };
  const useRef = current => {
    const index = cursor++;
    if (!slots[index]) slots[index] = { current };
    return slots[index];
  };
  const useCallback = (value, deps) => {
    const index = cursor++;
    if (!sameDeps(slots[index]?.deps, deps)) slots[index] = { value, deps };
    return slots[index].value;
  };
  const useMemo = (factory, deps) => {
    const index = cursor++;
    if (!sameDeps(slots[index]?.deps, deps)) slots[index] = { value: factory(), deps };
    return slots[index].value;
  };
  const useEffect = (effect, deps) => {
    const index = cursor++;
    if (sameDeps(slots[index]?.deps, deps)) return;
    effects.push(() => {
      slots[index]?.cleanup?.();
      slots[index] = { deps, cleanup: effect() };
    });
  };
  const imports = { useState, useRef, useEffect, useCallback, useMemo, ...environment };
  const hook = new Function(...Object.keys(imports), code + '\nreturn ' + symbol)(...Object.values(imports));
  return {
    render(...args) {
      cursor = 0;
      const result = hook(...args);
      while (effects.length) effects.shift()();
      return result;
    },
    unmount() { slots.forEach(slot => slot.cleanup?.()); },
  };
}

export const flush = () => new Promise(resolve => setImmediate(resolve));
