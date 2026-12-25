import type { TabId } from '../editor/editorStore.ts';

/** The Tab whose tools show. Photo Editing has tools of its own. */
export function getCurrentTab(state: {
  isEditingPhoto: boolean;
  activeTab: TabId;
}): TabId | 'photoEditing' {
  return state.isEditingPhoto ? 'photoEditing' : state.activeTab;
}
