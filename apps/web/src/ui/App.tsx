import { useEffect } from 'react';
import { EdgeAllowanceDialog } from './EdgeAllowanceDialog.tsx';
import { ExportDialog } from './ExportDialog.tsx';
import { HiddenPhotoInput } from './HiddenPhotoInput.tsx';
import { ImageViewer } from './ImageViewer.tsx';
import { Menu } from './Menu.tsx';
import { watchTaps } from './photoPicker.ts';
import { ProgressChip } from './ProgressChip.tsx';
import { SheetOverviewDialog } from './SheetOverviewDialog.tsx';
import { SheetStage } from './SheetStage.tsx';
import { SheetStrip } from './SheetStrip.tsx';
import { TabBar } from './TabBar.tsx';
import { TemplatesDialog } from './TemplatesDialog.tsx';
import { Toast } from './Toast.tsx';
import { Toolbar } from './Toolbar.tsx';
import { TopBar } from './TopBar.tsx';

export function App() {
  useEffect(watchTaps, []);
  return (
    <>
      <TopBar />
      <ProgressChip />
      <SheetStage />
      <aside className="rail">
        <SheetStrip />
        <Toolbar />
        <TabBar />
      </aside>
      <Menu />
      <ExportDialog />
      <EdgeAllowanceDialog />
      <SheetOverviewDialog />
      <TemplatesDialog />
      <ImageViewer />
      {/* Last, so that it is over everything and is the last status in the document. */}
      <Toast />
      <HiddenPhotoInput />
    </>
  );
}
