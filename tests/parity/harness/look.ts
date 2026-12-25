// What a screenshot of a still screen cannot show: roles and names, motion, and hover colors.
// Controls are found and named by role, never by class, because the two apps build them differently.
import type { Page } from '@playwright/test';

export interface Look {
  /** The accessibility tree of the top layer, without messages, which can stay there unseen. */
  tree: string;
  /** Names, states, and values of the controls that the tree may leave out. */
  values: string[];
  motion: { controls: string[]; all: string[] };
  hover: string[];
}

interface Control {
  id: string;
  values: string;
  motion: string;
  point: { x: number; y: number } | null;
}

// Runs inside the page, with reduced motion. An element that fades in with motion on starts unseen, so
// what is shown, and where to point, is marked here first. A moving element is also not in its place.
// The top layer is the open menu, or else the last open dialog, or
// else the page.
function markShown() {
  const visible = (element: Element) =>
    element.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
    });
  const layer =
    [...document.querySelectorAll('[role=menu]')].filter(visible).at(-1) ??
    [...document.querySelectorAll('[role=dialog]')].filter(visible).at(-1) ??
    document.body;
  layer.setAttribute('data-parity-layer', '');
  for (const element of document.querySelectorAll('body *'))
    if (visible(element)) {
      const box = element.getBoundingClientRect();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const isOnTop = element.contains(document.elementFromPoint(x, y));
      element.setAttribute('data-parity-shown', isOnTop ? `${x} ${y}` : '');
    }
}

// Runs inside the page, with motion on.
function readLayer() {
  const layer = document.querySelector('[data-parity-layer]')!;
  const keyframes = new Map<string, string>();
  const collect = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof CSSKeyframesRule)
        keyframes.set(
          rule.name,
          [...rule.cssRules]
            .map((frame) => {
              const { keyText, style } = frame as CSSKeyframeRule;
              // Sorted, and one way to write "no background": a build step may write the same rule differently.
              const declarations = [...style.cssText.matchAll(/[^;]+;/g)]
                .map(([text]) =>
                  text
                    .trim()
                    .replace('background: 0px 0px;', 'background: none;'),
                )
                .sort();
              return `${keyText}{${declarations.join(' ')}}`;
            })
            .join(''),
        );
      else if ('cssRules' in rule) collect(rule.cssRules as CSSRuleList);
    }
  };
  for (const sheet of document.styleSheets) {
    // The CSS of another origin cannot be read. It holds only fonts.
    if (sheet.href && new URL(sheet.href).origin !== location.origin) continue;
    collect(sheet.cssRules);
  }

  const motionOf = (element: Element, pseudo?: string) => {
    const style = getComputedStyle(element, pseudo);
    const parts: string[] = [];
    if (/[1-9]/.test(style.transitionDuration))
      parts.push(
        `transition ${style.transitionProperty} / ${style.transitionDuration} / ${style.transitionTimingFunction} / ${style.transitionDelay}`,
      );
    if (style.animationName !== 'none')
      parts.push(
        `animation ${style.animationName
          .split(', ')
          .map((name) => keyframes.get(name) ?? name)
          .join()} / ${style.animationDuration} / ${style.animationTimingFunction} / ${style.animationDelay} / ${style.animationIterationCount} / ${style.animationFillMode} / ${style.animationDirection}`,
      );
    return parts.join('; ');
  };

  const selector =
    'button, input, select, textarea, a[href], img[alt], [role=button], [role=tab], [role=tablist], [role=menuitem], [role=switch], [role=slider], [role=spinbutton], [role=status]';
  const named = [...layer.querySelectorAll(selector)];
  // Messages sit outside an open dialog, and still belong to the screen.
  for (const status of document.querySelectorAll('[role=status]'))
    if (!named.includes(status)) named.push(status);

  const shown = (element: Element) => element.hasAttribute('data-parity-shown');
  const controls = named.filter(shown).map((element, index): Control => {
    element.setAttribute('data-parity-control', String(index));
    const get = (name: string) => element.getAttribute(name);
    const role = get('role') ?? element.tagName.toLowerCase();
    const labelledBy = document.getElementById(get('aria-labelledby') ?? '');
    const name = (
      get('aria-label') ??
      labelledBy?.textContent ??
      (element.textContent.trim() || get('alt') || '')
    ).replace(/\s+/g, '');
    const states = [
      'aria-valuetext',
      'aria-valuenow',
      'aria-valuemin',
      'aria-valuemax',
      'aria-pressed',
      'aria-checked',
      'aria-selected',
      'aria-expanded',
    ]
      .filter((state) => get(state) !== null)
      .map((state) => `${state}=${get(state)}`);
    if ((element as HTMLButtonElement).disabled) states.push('disabled');
    const id = `${role} "${name}"`;
    const [x, y] = element
      .getAttribute('data-parity-shown')!
      .split(' ')
      .map(Number);
    return {
      id,
      values: `${id} ${states.join(' ')}`,
      motion: `${id}: ${motionOf(element)}`,
      point: y === undefined ? null : { x, y },
    };
  });

  const all = new Set<string>();
  for (const element of document.querySelectorAll('[data-parity-shown]')) {
    for (const pseudo of [undefined, '::before', '::after']) {
      const motion = motionOf(element, pseudo);
      if (motion) all.add(motion);
    }
  }
  return { controls, all: [...all].sort() };
}

const withoutMessages = (tree: string) => {
  const kept: string[] = [];
  let messageIndent = Infinity;
  for (const line of tree.split('\n')) {
    const indent = line.search(/\S/);
    if (indent > messageIndent) continue;
    messageIndent = /^\s*- status\b/.test(line) ? indent : Infinity;
    if (messageIndent === Infinity) kept.push(line);
  }
  return kept.join('\n');
};

function colorsOf(page: Page, index: number) {
  return page.evaluate((index) => {
    const control = document.querySelector(`[data-parity-control="${index}"]`)!;
    return [control, ...control.querySelectorAll('*')]
      .map((element) => {
        const style = getComputedStyle(element);
        return [
          style.color,
          style.backgroundColor,
          style.borderTopColor,
          style.boxShadow,
          style.opacity,
        ].join(' ');
      })
      .filter((colors, position, list) => list.indexOf(colors) === position)
      .join(' | ');
  }, index);
}

/**
 * Reads the screen of an app that runs with reduced motion. `hovered` keeps the controls already pointed
 * at, so that each control is pointed at once in a walk. Pass null to point at nothing.
 */
export async function readLook(
  page: Page,
  hovered: Set<string> | null,
): Promise<Look> {
  await page.evaluate(markShown);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { controls, all } = await page.evaluate(readLayer);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const layer = page.locator('[data-parity-layer]');
  const tree = withoutMessages(await layer.ariaSnapshot());
  const hover: string[] = [];
  if (hovered) {
    for (const [index, control] of controls.entries()) {
      if (!control.point || hovered.has(control.values)) continue;
      hovered.add(control.values);
      await page.mouse.move(control.point.x, control.point.y);
      hover.push(`${control.id}: ${await colorsOf(page, index)}`);
    }
    await page.mouse.move(0, 0);
  }
  await page.evaluate(() => {
    for (const name of [
      'data-parity-layer',
      'data-parity-shown',
      'data-parity-control',
    ])
      for (const element of document.querySelectorAll(`[${name}]`))
        element.removeAttribute(name);
  });

  return {
    tree,
    values: controls.map((control) => control.values).sort(),
    motion: {
      controls: controls.map((control) => control.motion).sort(),
      all,
    },
    hover: hover.sort(),
  };
}
