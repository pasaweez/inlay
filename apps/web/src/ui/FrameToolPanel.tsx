// Margin, Spacing, Corners, and Background.
import { useEffect, useRef } from 'react';
import { NEW_PROJECT_SHEET_STYLE } from '../domain/catalog.ts';
import { getPaperWidthMm } from '../domain/paper.ts';
import type { SheetStyle } from '../domain/types.ts';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { dropFocusInside } from './dropFocus.ts';
import { formatMm } from './formatValues.ts';
import { Ruler } from './Ruler.tsx';
import { useSelectionHighlight } from './SelectionHighlight.tsx';
import { SubRow, SubText, TOOL_ROW_CLASS } from './SubRow.tsx';
import {
  BACKGROUND_SWATCHES,
  getFrameRulerStepPercent,
  getMarginSides,
  labelledMmToPercent,
  MARGIN_SIDES,
  mmTypedInput,
} from './toolDefinitions.ts';

/** Changes the Sheet Style and draws. The caller commits. */
function useSheetStyleChange() {
  const { store, requestDraw } = useEditor();
  return (change: (style: SheetStyle) => Partial<SheetStyle>) => {
    store.changeProject((project) => ({
      ...project,
      sheetStyle: { ...project.sheetStyle, ...change(project.sheetStyle) },
    }));
    requestDraw();
  };
}

function FrameRuler({
  name,
  value,
  maxValue,
  defaultValue,
  labelledMm,
  onChange,
}: {
  name: string;
  value: number;
  maxValue: number;
  defaultValue: number;
  labelledMm: readonly number[];
  onChange: (value: number) => void;
}) {
  const { store } = useEditor();
  const paperWidthMm = useEditorState((state) =>
    getPaperWidthMm(state.project.sheetStyle),
  );
  return (
    <Ruler
      name={name}
      value={value}
      minValue={0}
      maxValue={maxValue}
      stepValue={getFrameRulerStepPercent(paperWidthMm)}
      defaultValue={defaultValue}
      detentValue={null}
      labelledValues={labelledMmToPercent(labelledMm, paperWidthMm)}
      cssPxPerValue={null}
      formatValue={(percent) => formatMm(percent, paperWidthMm)}
      typedInput={mmTypedInput(paperWidthMm)}
      onChange={onChange}
      onCommit={store.commitChange}
    />
  );
}

function MarginPanel() {
  const { store } = useEditor();
  const change = useSheetStyleChange();
  const marginSides = useEditorState((state) => state.marginSides);
  const sides = getMarginSides(marginSides);
  const value = useEditorState(
    (state) => state.project.sheetStyle.marginPercent[sides.sides[0]],
  );
  const ref = useRef<HTMLDivElement>(null);
  useSelectionHighlight(ref, '[aria-pressed=true]', 'side', 'fill');
  return (
    <>
      <SubRow ref={ref}>
        {MARGIN_SIDES.map(({ id, name, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className="relative z-1 grid h-10 w-11 place-items-center rounded-[10px] text-ink-muted aria-pressed:text-ink"
            aria-label={name}
            title={name}
            aria-pressed={id === marginSides}
            onClick={() => {
              store.changeUi({ marginSides: id });
              dropFocusInside(ref.current);
            }}
          >
            <Icon aria-hidden="true" className="size-[18px]" />
          </button>
        ))}
      </SubRow>
      <FrameRuler
        key={marginSides}
        name={`Margin, ${sides.name.toLowerCase()}`}
        value={value}
        maxValue={15}
        defaultValue={NEW_PROJECT_SHEET_STYLE.marginPercent.top}
        labelledMm={[0, 5, 10, 15]}
        onChange={(newValue) =>
          change((style) => ({
            marginPercent: {
              ...style.marginPercent,
              ...Object.fromEntries(
                sides.sides.map((side) => [side, newValue]),
              ),
            },
          }))
        }
      />
    </>
  );
}

function SpacingPanel() {
  const change = useSheetStyleChange();
  const value = useEditorState(
    (state) => state.project.sheetStyle.spacingPercent,
  );
  return (
    <>
      <SubRow>
        <SubText>Spacing between photos</SubText>
      </SubRow>
      <FrameRuler
        key="spacing"
        name="Spacing"
        value={value}
        maxValue={6}
        defaultValue={NEW_PROJECT_SHEET_STYLE.spacingPercent}
        labelledMm={[0, 2, 4, 6]}
        onChange={(spacingPercent) => change(() => ({ spacingPercent }))}
      />
    </>
  );
}

function CornerPanel() {
  const change = useSheetStyleChange();
  const value = useEditorState(
    (state) => state.project.sheetStyle.cornerRadiusPercent,
  );
  return (
    <>
      <SubRow>
        <SubText>Corner radius</SubText>
      </SubRow>
      <FrameRuler
        key="corners"
        name="Corners"
        value={value}
        maxValue={8}
        defaultValue={NEW_PROJECT_SHEET_STYLE.cornerRadiusPercent}
        labelledMm={[0, 2, 4, 6, 8]}
        onChange={(cornerRadiusPercent) =>
          change(() => ({ cornerRadiusPercent }))
        }
      />
    </>
  );
}

/** React's onChange fires on every move. The native `change` fires once, when the picker closes. */
function CustomColor({ color }: { color: string }) {
  const { store } = useEditor();
  const change = useSheetStyleChange();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = ref.current!;
    const commit = () => store.commitChange();
    input.addEventListener('change', commit);
    return () => input.removeEventListener('change', commit);
  }, [store]);
  return (
    <label
      className="swatch [background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]"
      aria-label="Custom color"
    >
      <input
        ref={ref}
        type="color"
        className="size-full cursor-pointer opacity-0"
        value={color}
        onChange={(event) =>
          change(() => ({ backgroundColor: event.target.value }))
        }
      />
    </label>
  );
}

function BackgroundPanel() {
  const { store, startCrossfade } = useEditor();
  const change = useSheetStyleChange();
  const color = useEditorState(
    (state) => state.project.sheetStyle.backgroundColor,
  );
  const ref = useRef<HTMLDivElement>(null);
  useSelectionHighlight(ref, '[aria-pressed=true]', 'bg', 'swatch');
  const pick = (backgroundColor: string) => {
    if (backgroundColor !== color) startCrossfade(200);
    change(() => ({ backgroundColor }));
    store.commitChange();
    dropFocusInside(ref.current);
  };
  return (
    <>
      <SubRow>
        <SubText>Background</SubText>
      </SubRow>
      <div ref={ref} className={TOOL_ROW_CLASS}>
        {BACKGROUND_SWATCHES.map((swatch) => (
          <button
            key={swatch.color}
            type="button"
            className="swatch"
            style={{ background: swatch.color }}
            aria-label={swatch.name}
            aria-pressed={swatch.color === color}
            onClick={() => pick(swatch.color)}
          />
        ))}
        <CustomColor color={color} />
      </div>
    </>
  );
}

export function FrameToolPanel() {
  const frameTool = useEditorState((state) => state.frameTool);
  if (frameTool === 'background') return <BackgroundPanel />;
  if (frameTool === 'margin') return <MarginPanel />;
  if (frameTool === 'spacing') return <SpacingPanel />;
  return <CornerPanel />;
}
