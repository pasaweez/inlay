// The Photos tab: each loaded Photo, to place it again.
import { useMemo, useState } from 'react';
import { useEditor, useEditorState } from '../editor/useEditor.ts';
import { dropFocusInside } from './dropFocus.ts';
import { SubRow, SubText, TOOL_ROW_CLASS } from './SubRow.tsx';

/** While files load, the list stays as it was, so it does not move under the finger. */
function useLoadedPhotos() {
  const { photoLibrary } = useEditor();
  const revision = useEditorState((state) => state.photoLibraryRevision);
  const isLoading = useEditorState((state) => state.photosToLoadCount > 0);
  const [photos, setPhotos] = useState(() => photoLibrary.getReadyPhotos());
  const newest = useMemo(
    () => ({ revision, list: photoLibrary.getReadyPhotos() }),
    [photoLibrary, revision],
  );
  if (!isLoading && newest.list !== photos) setPhotos(newest.list);
  return photos;
}

export function PhotoLibraryPanel() {
  const { actions } = useEditor();
  const photos = useLoadedPhotos();
  const project = useEditorState((state) => state.project);
  const usedIds = new Set(
    project.sheets.flatMap((sheet) => sheet.cells.map((cell) => cell.photoId)),
  );
  return (
    <>
      <SubRow>
        <SubText>
          {photos.length
            ? 'Select a cell, then tap a photo to place it.'
            : 'Photos you add appear here.'}
        </SubText>
      </SubRow>
      <div className={TOOL_ROW_CLASS}>
        {photos.map((photo) => (
          <button
            key={photo.id}
            type="button"
            className="relative size-11 flex-none overflow-hidden rounded-[4px] bg-surface-pressed"
            data-used={usedIds.has(photo.id) || undefined}
            aria-label={`Place ${photo.fileName || 'photo'}`}
            onClick={() => {
              actions.placeLibraryPhoto(photo.id);
              dropFocusInside(document.activeElement);
            }}
          >
            <img
              className="block size-full object-cover"
              src={photo.thumbnailUrl ?? undefined}
              alt=""
            />
          </button>
        ))}
      </div>
    </>
  );
}
