// The file input that buttons and menus open. See photoPicker.ts.
import { useEditor } from '../editor/useEditor.ts';
import { getPickTarget, setPhotoInput } from './photoPicker.ts';

export function HiddenPhotoInput() {
  const { actions } = useEditor();
  return (
    <input
      ref={(input) => {
        setPhotoInput(input);
        return () => setPhotoInput(null);
      }}
      type="file"
      className="file-input"
      accept="image/*"
      multiple
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        void actions.addPhotos(files, getPickTarget());
      }}
    />
  );
}
