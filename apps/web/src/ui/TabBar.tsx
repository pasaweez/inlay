// The four Tabs, with a short line under the active one.
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { isMotionReduced } from '../drawing/motion.ts';
import type { TabId } from '../editor/editorStore.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { useSelectionHighlight } from './SelectionHighlight.tsx';
import { TABS } from './toolDefinitions.ts';

const getTabOrder = (tabId: TabId) => TABS.findIndex(({ id }) => id === tabId);

/** The new tools slide in from the side of the tab that was tapped. */
function slideTools(direction: number): void {
  if (!direction || isMotionReduced()) return;
  document.querySelector('[data-tool-keys]')?.animate(
    [
      { opacity: 0, transform: `translateX(${direction * 24}px)` },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' },
  );
}

/** The line slides only after a tap. Other changes move it at once. */
function placeBar(bar: HTMLElement, nav: HTMLElement, isSliding: boolean) {
  const tab = nav.querySelector<HTMLElement>('[aria-selected=true]');
  if (!tab) {
    bar.style.opacity = '0';
    return;
  }
  bar.style.opacity = '1';
  if (!isSliding) bar.style.transition = 'none';
  bar.style.width = `${tab.offsetWidth * 0.4}px`;
  bar.style.transform = `translateX(${tab.offsetLeft + tab.offsetWidth * 0.3}px)`;
  if (isSliding) return;
  void bar.offsetWidth;
  bar.style.transition = '';
}

function useTabLine(activeTab: TabId | null) {
  const navRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const isTapped = useRef(false);
  const place = useCallback((isSliding: boolean) => {
    placeBar(barRef.current!, navRef.current!, isSliding);
  }, []);
  useLayoutEffect(() => {
    place(isTapped.current);
    isTapped.current = false;
  }, [activeTab, place]);
  useEffect(() => {
    const observer = new ResizeObserver(() => place(false));
    observer.observe(navRef.current!);
    return () => observer.disconnect();
  }, [place]);
  return { navRef, barRef, isTapped };
}

export function TabBar() {
  const { store, actions, requestDraw } = useEditor();
  const isEditing = useEditorState((state) => state.isEditingPhoto);
  const activeTab = useEditorState((state) => state.activeTab);
  const selectedTab = isEditing ? null : activeTab;
  const { navRef, barRef, isTapped } = useTabLine(selectedTab);
  useSelectionHighlight(
    navRef,
    `[data-tab=${selectedTab ?? 'layout'}]`,
    'tabs',
    'tab',
  );
  const open = (tabId: TabId) => {
    const from = getTabOrder(
      store.getState().isEditingPhoto ? 'layout' : store.getState().activeTab,
    );
    const direction = Math.sign(getTabOrder(tabId) - from);
    isTapped.current = true;
    flushSync(() => {
      if (store.getState().isToolbarCollapsed)
        store.changeUi({ isToolbarCollapsed: false });
      if (store.getState().isEditingPhoto) actions.selectCell(null);
      store.changeUi({ activeTab: tabId, isSwapMode: false });
    });
    slideTools(direction);
    requestDraw();
  };
  return (
    <nav ref={navRef} className="tabs" role="tablist" data-dim={isEditing}>
      {TABS.map(({ id, name, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          data-tab={id}
          className="tab"
          aria-selected={id === selectedTab}
          onClick={() => open(id)}
        >
          <Icon aria-hidden="true" />
          {name}
        </button>
      ))}
      <span ref={barRef} className="tab-line" />
    </nav>
  );
}
