import { NEUTRAL_ADJUSTMENTS } from '../domain/catalog.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { dropFocusInside } from './dropFocus.ts';
import { formatLevel } from './formatValues.ts';
import { Ruler } from './Ruler.tsx';
import { LINK_CLASS, SubRow, SubText } from './SubRow.tsx';
import { ADJUSTMENT_TOOLS } from './toolDefinitions.ts';

const LEVEL_INPUT = {
  unitLabel: '',
  decimalCount: 0,
  buttonStep: 1,
  toTyped: (level: number) => level,
  fromTyped: (level: number) => level,
};

export function AdjustToolPanel() {
  const { store, requestDraw } = useEditor();
  const tool = useEditorState((state) => state.adjustmentTool);
  const level = useEditorState((state) => state.project.adjustments[tool]);
  const isNeutral = useEditorState((state) =>
    Object.values(state.project.adjustments).every((value) => value === 0),
  );
  const { name } = ADJUSTMENT_TOOLS.find(({ id }) => id === tool)!;
  const change = (adjustments: typeof NEUTRAL_ADJUSTMENTS) => {
    store.changeProject((project) => ({ ...project, adjustments }));
    requestDraw();
  };
  const reset = () => {
    change(NEUTRAL_ADJUSTMENTS);
    store.commitChange();
  };
  return (
    <>
      <SubRow>
        <SubText>{name}</SubText>
        <button
          type="button"
          className={`${LINK_CLASS} disabled:opacity-35`}
          disabled={isNeutral}
          onClick={reset}
        >
          Reset all
        </button>
      </SubRow>
      <Ruler
        key={tool}
        name={name}
        value={level}
        minValue={-100}
        maxValue={100}
        stepValue={1}
        defaultValue={0}
        detentValue={0}
        labelledValues={[-100, -50, 0, 50, 100]}
        cssPxPerValue={null}
        formatValue={formatLevel}
        typedInput={LEVEL_INPUT}
        onChange={(value) =>
          change({ ...store.getState().project.adjustments, [tool]: value })
        }
        onCommit={() => {
          store.commitChange();
          // The old app built the tool again here, so the Ruler lost the focus.
          dropFocusInside(document.querySelector('[data-tool-panel]'));
        }}
      />
    </>
  );
}
