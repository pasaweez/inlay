// Breaks that the behavior specs must catch. Same shape as mutations.ts.
import type { Mutation } from './mutations.ts';

export const mutations: Mutation[] = [
  {
    id: 'double-tap-no-step',
    area: 'ruler',
    change: 'a double tap resets the value but makes no undo step',
    replacements: [
      [
        'this.set(this.cfg.def); this.cfg.commit(); st=null',
        'this.set(this.cfg.def); st=null',
      ],
    ],
  },
  {
    id: 'ruler-drag-reversed',
    area: 'ruler',
    change: 'dragging the ruler goes the wrong way',
    replacements: [
      ['raw=st.v-(e.clientX-st.x)/c.pxu', 'raw=st.v+(e.clientX-st.x)/c.pxu'],
    ],
  },
  {
    id: 'ruler-capture',
    area: 'ruler',
    change: 'the ruler does not capture the pointer',
    replacements: [
      ['stopMo(); el.setPointerCapture(e.pointerId); st=', 'stopMo(); st='],
    ],
  },
  {
    id: 'hold-commits-each',
    area: 'ruler',
    change: 'each repeat of a held plus button is an undo step',
    replacements: [
      [
        'setInterval(()=>this.nudge(d),70)',
        'setInterval(()=>{this.nudge(d);this.cfg.commit()},70)',
      ],
    ],
  },
  {
    id: 'ruler-wheel-passive',
    area: 'ruler',
    change: 'the ruler wheel scrolls the page too',
    replacements: [['el.onwheel=e=>{e.preventDefault(); ', 'el.onwheel=e=>{']],
  },
  {
    id: 'ruler-detent',
    area: 'ruler',
    change: 'the ruler does not hold at 0 or 100 %',
    replacements: [['if(!exact&&c.detent!=null&&', 'if(false&&']],
  },
  {
    id: 'double-tap',
    area: 'ruler',
    change: 'double tap does not reset the ruler',
    replacements: [['if(t-lastTap<300&&', 'if(false&&']],
  },
  {
    id: 'ruler-dark-live',
    area: 'ruler',
    change: 'ruler colors stay when dark mode changes',
    replacements: [['ruler.col=null; ruler.sync()});', '});']],
  },
  {
    id: 'pad-screen-keys',
    area: 'number pad',
    change: 'the keys drawn on the Number Pad do nothing, Done included',
    replacements: [['120); press(b.dataset.pk)});', '120)});']],
  },
  {
    id: 'pad-escape-keeps',
    area: 'number pad',
    change: 'Escape in the Number Pad keeps the typed value',
    replacements: [
      ['if(!ok){if(c.get()!==was){c.set(was); draw()}}', 'if(!ok){}'],
    ],
  },
  {
    id: 'pad-outside-tap',
    area: 'number pad',
    change: 'the tap that closes the Number Pad also presses what is under it',
    replacements: [
      [
        'T.forEach(t=>document.addEventListener(t,eat,true)); setTimeout(off,700); fin(true)',
        'fin(true)',
      ],
    ],
  },
  {
    id: 'pad-focus-back',
    area: 'number pad',
    change: 'closing the Number Pad drops the focus',
    replacements: [
      ["const b=$('#rb'); if(b) b.focus({preventScroll:true})", 'const b=0'],
    ],
  },
  {
    id: 'type-0-in-pad',
    area: 'number pad',
    change: 'the Number Pad does not limit a typed value',
    replacements: [
      [
        'this.set(io.from(clamp(x,lo,hi)),true)};\n  const press',
        'this.set(io.from(x>hi?lo:x),true)};\n  const press',
      ],
    ],
  },
  {
    id: 'wheel-commit-now',
    area: 'wheel',
    change: 'each wheel turn is its own undo step',
    replacements: [
      [
        'wt=setTimeout(()=>{wraw=null; commit()},300)',
        'wt=setTimeout(()=>{wraw=null},300); commit()',
      ],
    ],
  },
  {
    id: 'wheel-raw',
    area: 'wheel',
    change: 'wheel steps add up on the snapped zoom',
    replacements: [['wraw=clamp(wraw*Math.exp', 'wraw=clamp(cell.s*Math.exp']],
  },
  {
    id: 'zoom-snap',
    area: 'wheel',
    change: 'zoom does not snap to 100 % and 200 %',
    replacements: [
      [
        'const snapZoom=s=>Math.abs(s-1)<.04?1:Math.abs(s-2)<.06?2:s;',
        'const snapZoom=s=>s;',
      ],
    ],
  },
  {
    id: 'capture-canvas',
    area: 'drag',
    change: 'canvas does not capture the pointer',
    replacements: [
      [
        'cv.setPointerCapture(e.pointerId); const p=toPt(e);',
        'const p=toPt(e);',
      ],
    ],
  },
  {
    id: 'alt-snap',
    area: 'drag',
    change: 'Alt does not turn the Snap off',
    replacements: [['if(e.altKey){cell.ox', 'if(false){cell.ox']],
  },
  {
    id: 'rubber-band',
    area: 'drag',
    change: 'no resistance past the edge',
    replacements: [['pan=dx||dy?{i:sel,dx,dy}:null', 'pan=null']],
  },
  {
    id: 'pinch-hint',
    area: 'touch',
    change: 'a small Pinch does not offer "Use Fit"',
    replacements: [['if(lo<.85&&', 'if(false&&']],
  },
  {
    id: 'toolbar-swipe',
    area: 'touch',
    change: 'a swipe down does not hide the tools',
    replacements: [
      [
        'if(dy>20) setFold(true); else if(dy<-20) setFold(false); else setFold(!folded)',
        'setFold(!folded)',
      ],
    ],
  },
  {
    id: 'preview-cap',
    area: 'sheet canvas',
    change: 'the preview canvas can be wider than 1000 pixels',
    replacements: [
      [
        'Math.min(1000,Math.round(w*(devicePixelRatio||1)))',
        'Math.round(w*(devicePixelRatio||1))',
      ],
    ],
  },
  {
    id: 'sheet-slide',
    area: 'sheet canvas',
    change: 'no slide when the user goes to another Sheet',
    replacements: [
      [
        'if(!RM.matches) paper.animate([{opacity:.3',
        'if(false) paper.animate([{opacity:.3',
      ],
    ],
  },
  {
    id: 'flip-order',
    area: 'transforms',
    change: 'the flip is applied after the turn',
    replacements: [
      [
        'c.rotate(v.rot*Math.PI/180); c.scale(v.sx,v.sy);',
        'c.scale(v.sx,v.sy); c.rotate(v.rot*Math.PI/180);',
      ],
    ],
  },
  {
    id: 'swap-photo-only',
    area: 'transforms',
    change: 'Swap moves only the photo, not Zoom, Offset, turn, and Fit',
    replacements: [
      [
        '[S.cells[sel],S.cells[i]]=[S.cells[i],S.cells[sel]];',
        '[S.cells[sel].img,S.cells[i].img]=[S.cells[i].img,S.cells[sel].img];',
      ],
    ],
  },
  {
    id: 'align-small',
    area: 'transforms',
    change: 'Align does not turn around for a photo smaller than its cell',
    replacements: [
      ['a[2]*g.mx*(g.overX?1:-1)', 'a[2]*g.mx'],
      ['a[3]*g.my*(g.overY?1:-1)', 'a[3]*g.my'],
    ],
  },
  {
    id: 'template-fit',
    area: 'transforms',
    change: 'a built-in Template does not set its Fit Mode on the cells',
    replacements: [['if(!(t.cells||[]).length) S.cells', 'if(false) S.cells']],
  },
  {
    id: 'replace-keeps-zoom',
    area: 'placing',
    change: 'Replace keeps Offset and Zoom',
    replacements: [
      [
        '?{...S.cells[i],ox:0,oy:0,s:1}:emptyLike',
        '?{...S.cells[i]}:emptyLike',
      ],
    ],
  },
  {
    id: 'place-next-sheet',
    area: 'placing',
    change: 'photos that do not fit go to the next Sheet that exists',
    replacements: [
      [
        'if(P.sheets.length>=MAXS){s=-1;break}',
        'if(s+1<P.sheets.length){s++; i=0; continue} if(P.sheets.length>=MAXS){s=-1;break}',
      ],
    ],
  },
  {
    id: 'samples-keep',
    area: 'placing',
    change: 'Samples do not empty the Sheet first',
    replacements: [
      [
        'sh().cells.forEach(c=>Object.assign(c,emptyLike(c))); place(ids',
        'place(ids',
      ],
    ],
  },
  {
    id: 'full-sheet-add',
    area: 'placing',
    change:
      '"Add photos" in the Photos tab on a full Sheet starts at the first Cell',
    replacements: [
      ['pick(e2<0?sh().cells.length:e2,false)', 'pick(e2<0?0:e2,e2<0)'],
    ],
  },
  {
    id: 'layout-keeps-holes',
    area: 'placing',
    change: 'a new Layout does not close holes',
    replacements: [
      [
        'imgs=S.cells.filter(c=>c.img),t=performance.now();',
        'imgs=S.cells,t=performance.now();',
      ],
    ],
  },
  {
    id: 'type-filter',
    area: 'placing',
    change: 'files that are not images are not skipped',
    replacements: [
      ["files=files.filter(f=>!f.type||f.type.startsWith('image/'));", ''],
    ],
  },
  {
    id: 'progress-chip',
    area: 'placing',
    change: 'the counter "Adding 2 of 4" never shows',
    replacements: [
      [
        'if(loadTotal&&loadDone<loadTotal){c.innerHTML',
        'if(false){c.innerHTML',
      ],
    ],
  },
  {
    id: 'paper-commit-first',
    area: 'undo',
    change: 'Paper Size commits before the resize clamps',
    replacements: [
      [
        'if(SZ().w===SZ().h) P.style.land=false;\n  fit();',
        'if(SZ().w===SZ().h) P.style.land=false; commit();\n  fit();',
      ],
      [
        'commit(); keys(); strip(); exCache.clear()}',
        'keys(); strip(); exCache.clear()}',
      ],
    ],
  },
  {
    id: 'template-commit-after-resize',
    area: 'undo',
    change: 'a template commits after the resize clamps',
    replacements: [
      [
        'sel=-1; commit(); ui(); draw(); toast(`Using',
        'sel=-1; ui(); commit(); draw(); toast(`Using',
      ],
    ],
  },
  {
    id: 'undo-sheet',
    area: 'undo',
    change: 'Undo does not go back to the Sheet of the change',
    replacements: [['P={...P,...o};', 'P={...P,...o,cur:P.cur};']],
  },
  {
    id: 'add-sheet-order',
    area: 'undo',
    change: 'Add sheet commits after it shows the new Sheet',
    replacements: [
      ['commit(); goSheet(P.cur+1)}', 'goSheet(P.cur+1); commit()}'],
    ],
  },
  {
    id: 'undo-keeps-editing',
    area: 'undo',
    change: 'Undo does not end Photo Editing when the Photo is gone',
    replacements: [
      [
        "if(!sh().cells[sel]?.img){sel=-1; if(tab==='cell') tab='layout'} persist()",
        'persist()',
      ],
    ],
  },
  {
    id: 'done-old-tab',
    area: 'tabs',
    change: 'Done goes back to the Tab from before',
    replacements: [
      [
        "if(tab!=='cell'){tab='cell';",
        "if(tab!=='cell'){select.p=tab; tab='cell';",
      ],
      [
        "else if(tab==='cell') tab='layout';\n  if(was",
        "else if(tab==='cell') tab=select.p||'layout';\n  if(was",
      ],
    ],
  },
  {
    id: 'tab-keeps-selection',
    area: 'tabs',
    change: 'a tap on a Tab leaves the Cell selected',
    replacements: [
      [
        "if(tab==='cell'){sel=-1; swapMode=false} tab=b.dataset.tab",
        'tab=b.dataset.tab',
      ],
    ],
  },
  {
    id: 'delete-shows-next',
    area: 'sheets',
    change: 'deleting a Sheet shows the next one, not the one before',
    replacements: [
      [
        'P.sheets.splice(i,1); P.cur=Math.max(0,i-1)',
        'P.sheets.splice(i,1); P.cur=Math.min(i,n-2)',
      ],
    ],
  },
  {
    id: 'sheet-change-unsaved',
    area: 'autosave',
    change: 'a change of Sheet is not saved',
    replacements: [
      [
        'persist(); ui(); draw()}\nfunction addSheet',
        'ui(); draw()}\nfunction addSheet',
      ],
    ],
  },
  {
    id: 'autosave-stale',
    area: 'autosave',
    change: 'autosave stores the state from when it was scheduled',
    replacements: [
      [
        "function persist(){clearTimeout(saveT); saveT=setTimeout(()=>DB.put('kv','project',{version:4,sheets:P.sheets,cur:P.cur,style:P.style,adj:P.adj})",
        "function persist(){clearTimeout(saveT); const st=clone({version:4,sheets:P.sheets,cur:P.cur,style:P.style,adj:P.adj}); saveT=setTimeout(()=>DB.put('kv','project',st)",
      ],
    ],
  },
  {
    id: 'toast-text',
    area: 'toast',
    change: '"Template saved" says something else',
    replacements: [["toast('Template saved')", "toast('Saved')"]],
  },
  {
    id: 'toast-time',
    area: 'toast',
    change: 'a Toast stays 1 s, not 2.6 s',
    replacements: [['act?5000:2600', 'act?5000:1000']],
  },
  {
    id: 'menu-focus',
    area: 'menu',
    change: 'an open menu does not take the focus',
    replacements: [
      ["; m.querySelector('button:not([disabled])')?.focus()}", '}'],
    ],
  },
  {
    id: 'menu-clear-enabled',
    area: 'menu',
    change: '"Clear sheet" is never off in the main menu',
    replacements: [
      [
        "['eraser','Clear sheet',clearSheet,!hasPh()],\n  '-',['file-plus'",
        "['eraser','Clear sheet',clearSheet],\n  '-',['file-plus'",
      ],
    ],
  },
  {
    id: 'rename-escape',
    area: 'dialog',
    change: 'Escape while renaming a Template closes the Dialog',
    replacements: [
      [
        "if(e.key==='Escape'){e.preventDefault(); e.stopPropagation(); fin(false)}",
        "if(e.key==='Escape'){e.preventDefault(); fin(false)}",
      ],
    ],
  },
  {
    id: 'backdrop',
    area: 'dialog',
    change: 'a click beside a Dialog does not close it',
    replacements: [['if(e.target===s) closeSheet(s)', '']],
  },
  {
    id: 'f-in-dialog',
    area: 'keys',
    change: 'F works while a Dialog is open',
    replacements: [["&&cellMode()&&!$('.sheet.on')", '&&cellMode()']],
  },
  {
    id: 'original-blur',
    area: 'hold for original',
    change: 'Hold for Original stays on when the window loses focus',
    replacements: [["; addEventListener('blur',()=>setCompare(false));", ';']],
  },
  {
    id: 'file-number-sheet',
    area: 'export',
    change:
      'Save in the list uses the Sheet number, not the count of filled Sheets',
    replacements: [
      [
        'await saveBlob(bl,`inlay-${stamp()}-${String(i+1)',
        'await saveBlob(bl,`inlay-${stamp()}-${String(P.sheets.indexOf(list[i])+1)',
      ],
    ],
  },
  {
    id: 'export-cache',
    area: 'export',
    change: 'an exported file is not made again after a color change',
    replacements: [
      ['JSON.stringify([s2,P.style,P.adj,', 'JSON.stringify([s2,P.style,0,'],
    ],
  },
  {
    id: 'thumb-only-export',
    area: 'export',
    change: 'a Photo with only a thumbnail is drawn in the export',
    replacements: [
      ['src:id=>full.get(id)||null,', 'src:id=>full.get(id)||thumbSrc(id),'],
    ],
  },
  {
    id: 'color-test-edited',
    area: 'export',
    change: 'the Color Test Sheet ignores an edited template',
    replacements: [["T=allT().find(t=>t.id==='print4')||BUILTIN", 'T=BUILTIN']],
  },
  {
    id: 'dark-warning',
    area: 'export',
    change: 'the edge warning keeps its light color in dark mode',
    replacements: [
      [
        '.ewarn{font-size:12px;color:var(--warn)',
        '.ewarn{font-size:12px;color:#b4232a',
      ],
    ],
  },
  {
    id: 'thumb-after-load',
    area: 'sheet strip',
    change:
      'the Sheet Strip is not drawn again when a thumbnail is ready, so it is empty after a reload',
    replacements: [['t.onload=()=>{strip(); draw()}', 't.onload=()=>{draw()}']],
  },
  {
    id: 'ruler-no-fling',
    area: 'ruler',
    change: 'a quick release does not slide on',
    replacements: [
      ["if(Math.abs(vpx)>.35&&e.type==='pointerup')", 'if(false)'],
    ],
  },
  {
    id: 'ruler-button-step',
    area: 'ruler',
    change: 'plus and minus add one step, not up to the next round value',
    replacements: [
      [
        'this.set(io.from(d>0?Math.floor(x/q+e)*q+q:Math.ceil(x/q-e)*q-q),true)',
        'this.set(io.from(x+d*q),true)',
      ],
    ],
  },
  {
    id: 'key-commit-short',
    area: 'ruler',
    change: 'arrow keys are committed after 100 ms',
    replacements: [
      [
        'this.cfg.step*(e.shiftKey?10:1)); clearTimeout(this.kt); this.kt=setTimeout(()=>this.cfg.commit(),400)',
        'this.cfg.step*(e.shiftKey?10:1)); clearTimeout(this.kt); this.kt=setTimeout(()=>this.cfg.commit(),100)',
      ],
    ],
  },
  {
    id: 'zoom-exact-unsnapped',
    area: 'ruler',
    change: 'exact Zoom input is not snapped',
    replacements: [
      [
        'const cc=sh().cells[sel]; cc.s=snapZoom(v/100)',
        'const cc=sh().cells[sel]; cc.s=v/100',
      ],
    ],
  },
  {
    id: 'pad-no-first',
    area: 'number pad',
    change: 'the Number Pad does not stop the keys from the sheet',
    replacements: [
      [
        'if(!k) return; e.preventDefault(); e.stopPropagation(); press(k)}',
        'if(!k) return; e.preventDefault(); press(k)}',
      ],
      [
        "addEventListener('keydown',kd,true); setTimeout",
        "addEventListener('keydown',kd); setTimeout",
      ],
      [
        "done=true; removeEventListener('keydown',kd,true)",
        "done=true; removeEventListener('keydown',kd)",
      ],
    ],
  },
  {
    id: 'select-on-release',
    area: 'drag',
    change: 'a cell is selected on release',
    replacements: [
      [
        "if(i!==sel&&c?.img&&images.get(c.img)?.status==='ready') select(i); else",
        'if(false) select(i); else',
      ],
      [
        'if(drag.moved) commit(); else if',
        'if(drag.moved) commit(); else if(drag.i>=0&&sh().cells[drag.i].img&&drag.i!==sel) select(drag.i); else if',
      ],
    ],
  },
  {
    id: 'drag-threshold-css',
    area: 'drag',
    change: 'a drag starts after 6 screen pixels',
    replacements: [
      [
        'drag.start.y)>6)',
        'drag.start.y)>6*cv.width/cv.getBoundingClientRect().width)',
      ],
    ],
  },
  {
    id: 'wheel-only-selected-cell',
    area: 'wheel',
    change: 'the wheel zooms only over the selected cell',
    replacements: [
      [
        'if(!cellMode()) return; e.preventDefault(); const cell',
        'if(!cellMode()||hit(toPt(e))!==sel) return; e.preventDefault(); const cell',
      ],
    ],
  },
  {
    id: 'second-finger-tap',
    area: 'touch',
    change: 'a second finger does not cancel the tap',
    replacements: [['min:9}; if(drag) drag.moved=true}', 'min:9}}']],
  },
  {
    id: 'cancel-ignored',
    area: 'touch',
    change: 'a pointer cancel is ignored',
    replacements: [["cv.addEventListener('pointercancel',up);", '']],
  },
  {
    id: 'pinch-resets-drag',
    area: 'touch',
    change: 'the drag starts again from the finger that stays after a pinch',
    replacements: [
      [
        'springBack(); commit(); if(lo<.85',
        'springBack(); commit(); if(drag&&ptrs.size===1) drag.last=[...ptrs.values()][0]; if(lo<.85',
      ],
    ],
  },
  {
    id: 'touch-action',
    area: 'touch',
    change: 'the sheet lets the browser take touch gestures',
    replacements: [
      [
        'height:100%;touch-action:none;display:block}',
        'height:100%;touch-action:auto;display:block}',
      ],
    ],
  },
  {
    id: 'fold-stays-on-tap',
    area: 'touch',
    change: 'a tap on a cell leaves the tools hidden',
    replacements: [['if(i>=0&&folded) setFold(false); ', '']],
  },
  {
    id: 'resize-next-frame',
    area: 'sheet canvas',
    change: 'after a size change the canvas waits for the next frame',
    replacements: [
      [
        'try{renderSheet(cv,sh(),{preview:true,src:previewSrc,layer})}catch(e){}}',
        '}',
      ],
    ],
  },
  {
    id: 'crossfade-moves',
    area: 'sheet canvas',
    change: 'crossfades run with reduced motion',
    replacements: [
      [
        'if(RM.matches||!cv.width) return; ghost',
        'if(!cv.width) return; ghost',
      ],
    ],
  },
  {
    id: 'highlight-jumps',
    area: 'sheet canvas',
    change: 'the selection highlight jumps to the new tool',
    replacements: [['if(fresh&&moved&&!RM.matches){', 'if(false){']],
  },
  {
    id: 'layout-commit-after-draw',
    area: 'undo',
    change: 'a new layout is committed after the draw has clamped',
    replacements: [
      [
        "if(sel>=S.cells.length) sel=-1; commit(); $$('.lt')",
        "if(sel>=S.cells.length) sel=-1; renderSheet(cv,sh(),{preview:true,src:previewSrc,layer}); commit(); $$('.lt')",
      ],
    ],
  },
  {
    id: 'rotate-no-step',
    area: 'undo',
    change: 'Rotate makes no undo step',
    replacements: [['animTf(sel,f,260); commit()}', 'animTf(sel,f,260)}']],
  },
  {
    id: 'autosave-slow',
    area: 'autosave',
    change: 'autosave waits 900 ms',
    replacements: [
      [
        'adj:P.adj}).catch(()=>{if(!saveWarned){saveWarned=true;toast("Couldn\'t save your work in this browser.")}}),500)',
        'adj:P.adj}).catch(()=>{if(!saveWarned){saveWarned=true;toast("Couldn\'t save your work in this browser.")}}),900)',
      ],
    ],
  },
  {
    id: 'save-warns-every-time',
    area: 'autosave',
    change: 'a failed save warns every time',
    replacements: [['if(!saveWarned){saveWarned=true;', 'if(true){']],
  },
  {
    id: 'clear-undo-current-sheet',
    area: 'sheets',
    change: 'the Undo of Clear sheet fills the current sheet',
    replacements: [
      ['const T=P.sheets.find(x=>x.id===S.id); if', 'const T=sh(); if'],
    ],
  },
  {
    id: 'apply-all-silent',
    area: 'sheets',
    change: 'Apply to all with nothing to change says nothing',
    replacements: [
      [
        'if(!any&&was===mode){toast(`All photos already use ${N}`); return}',
        'if(!any&&was===mode) return',
      ],
    ],
  },
  {
    id: 'delete-keeps-selection',
    area: 'tabs',
    change: 'deleting a sheet keeps the selected cell',
    replacements: [
      [
        'sel=-1; commit(); ui(); draw()},false,true]]}',
        'commit(); ui(); draw()},false,true]]}',
      ],
    ],
  },
  {
    id: 'adding-per-photo-step',
    area: 'placing',
    change: 'each placed photo is its own undo step',
    replacements: [
      [
        'start:performance.now()+1e9,dur:220,fade:true,wait:id}); i++; replace=false}',
        'start:performance.now()+1e9,dur:220,fade:true,wait:id}); commit(); i++; replace=false}',
      ],
    ],
  },
  {
    id: 'cells-after-decode',
    area: 'placing',
    change: 'cells are not saved as taken until every file is decoded',
    replacements: [
      [
        'place(ids,start,replace); loadTotal+=files.length; chip(); ui(); draw();',
        'loadTotal+=files.length; chip(); ui(); draw();',
      ],
      [
        'loadDone++; chip(); draw(); await new Promise(r=>setTimeout(r,0))}\n  commit(); ui()}',
        'loadDone++; chip(); draw(); await new Promise(r=>setTimeout(r,0))}\n  place(ids,start,replace); commit(); ui()}',
      ],
    ],
  },
  {
    id: 'still-loading-light',
    area: 'placing',
    change: 'the loading light stands still with reduced motion',
    replacements: [
      ['const ph=(now/900)%1', 'const ph=RM.matches?0:(now/900)%1'],
    ],
  },
  {
    id: 'remove-drops-fit',
    area: 'placing',
    change: 'Remove photo also resets the fit',
    replacements: [
      [
        'sh().cells[sel]=emptyLike(sh().cells[sel]); commit()',
        'sh().cells[sel]=newCell(); commit()',
      ],
    ],
  },
  {
    id: 'resort-on-choose',
    area: 'placing',
    change: 'the layout list is sorted again on the click that chooses',
    replacements: [
      [
        "$$('.lt').forEach(b=>b.setAttribute('aria-pressed',b.dataset.l===id)); selRings(); draw()}",
        'keys(); draw()}',
      ],
    ],
  },
  {
    id: 'stage-input-size',
    area: 'file input',
    change: 'the input over a cell is smaller than the cell',
    replacements: [
      [
        'width:${R[i].w*k}px;height:${R[i].h*k}px',
        'width:${R[i].w*k/2}px;height:${R[i].h*k/2}px',
      ],
    ],
  },
  {
    id: 'input-not-anchored',
    area: 'file input',
    change: 'the hidden input stays in the corner',
    replacements: [
      [
        'function anchorInput(el,r){r=r||lastTap',
        'function anchorInput(el,r){return; r=r||lastTap',
      ],
    ],
  },
  {
    id: 'pickers-stay-editing',
    area: 'file input',
    change: 'the cell inputs stay in photo editing and swap mode',
    replacements: [
      [
        'const on=!cellMode()&&!swapMode&&!isView()&&cv.width',
        'const on=!isView()&&cv.width',
      ],
    ],
  },
  {
    id: 'double-dialog',
    area: 'file input',
    change: 'a tap on the input also reaches the button around it',
    replacements: [["$('#emptyIn').onclick=e=>e.stopPropagation();", '']],
  },
  {
    id: 'no-thumbnail-preview',
    area: 'decoding',
    change: 'nothing is drawn until the photo is decoded',
    replacements: [
      [
        'return im.timg&&im.timg.complete?im.timg:null}\nlet raf',
        'return null}\nlet raf',
      ],
    ],
  },
  {
    id: 'no-img-fallback',
    area: 'decoding',
    change: 'there is no way to decode without createImageBitmap',
    replacements: [
      [
        'const u=URL.createObjectURL(blob); try{const i=new Image()',
        'return null; const u=URL.createObjectURL(blob); try{const i=new Image()',
      ],
    ],
  },
  {
    id: 'boot-waits',
    area: 'start',
    change: 'nothing shows until storage has answered',
    replacements: [
      [
        '(async()=>{ui(); draw(); const ok=await DB.open();',
        '(async()=>{const ok=await DB.open();',
      ],
    ],
  },
  {
    id: 'escape-dialog-first',
    area: 'keys',
    change: 'Escape closes the dialog before the menu',
    replacements: [
      [
        "if($('#menu').classList.contains('on')) closeMenu(); else if",
        "if($('#menu').classList.contains('on')&&!$('.sheet.on')) closeMenu(); else if",
      ],
    ],
  },
  {
    id: 'undo-while-typing',
    area: 'keys',
    change: 'the undo keys work while typing',
    replacements: [
      ["e.key.toLowerCase()==='z'&&!typing", "e.key.toLowerCase()==='z'"],
    ],
  },
  {
    id: 'original-lost-capture',
    area: 'hold for original',
    change: 'the button does not let go when it loses focus',
    replacements: [['cb.onblur=()=>setCompare(false)}', '}']],
  },
  {
    id: 'original-context-menu',
    area: 'hold for original',
    change: 'the button allows the context menu',
    replacements: [['cb.oncontextmenu=e=>e.preventDefault(); ', '']],
  },
  {
    id: 'share-after-await',
    area: 'export',
    change: 'something is awaited before the share sheet opens',
    replacements: [
      [
        'try{await navigator.share({files})',
        'try{await new Promise(r=>setTimeout(r,0)); await navigator.share({files})',
      ],
    ],
  },
  {
    id: 'share-abort-message',
    area: 'export',
    change: 'closing the share sheet shows a message',
    replacements: [["if(e&&e.name==='AbortError') return; ", '']],
  },
  {
    id: 'export-cache-size',
    area: 'export',
    change: 'an exported file is not made again after a new size or format',
    replacements: [
      [
        "JSON.stringify([s2,P.style,P.adj,$('#size').value,fmt,",
        'JSON.stringify([s2,P.style,P.adj,',
      ],
    ],
  },
  {
    id: 'value-not-cleared',
    area: 'file input',
    change: 'the file input is not cleared between picks',
    replacements: [["const f=$('#file'); f.value='';", "const f=$('#file');"]],
  },
  {
    id: 'empty-cell-no-dialog',
    area: 'file input',
    change: 'an empty cell in photo editing opens no dialog',
    replacements: [
      [
        'else if(drag.i>=0&&!sh().cells[drag.i].img) pick(drag.i,false); drag=null',
        'drag=null',
      ],
    ],
  },
  {
    id: 'tab-keeps-fold',
    area: 'touch',
    change: 'a tap on a tab leaves the tools hidden',
    replacements: [
      ["if(folded&&e.target.closest('[data-tab]')) setFold(false);", ''],
    ],
  },
  {
    id: 'slide-on-undo',
    area: 'sheet canvas',
    change: 'the sheet also slides on Undo',
    replacements: [
      [
        'P={...P,...o}; if',
        "if(o.cur!==P.cur) paper.animate([{transform:'translateX(28px)'},{transform:'none'}],{duration:220}); P={...P,...o}; if",
      ],
    ],
  },
  {
    id: 'photos-tab-one-by-one',
    area: 'placing',
    change: 'the Photos tab shows each photo as it loads',
    replacements: [
      ['loadDone++; chip(); draw();', 'loadDone++; chip(); ctl(); draw();'],
    ],
  },
  {
    id: 'pinch-hint-every-time',
    area: 'touch',
    change: 'Fit is offered after every small pinch',
    replacements: [['if(lo<.85&&!fitHinted&&', 'if(lo<.85&&']],
  },
  {
    id: 'toast-action-short',
    area: 'toast',
    change: 'a Toast with an action stays 2.6 s',
    replacements: [['act?5000:2600', 'act?2600:2600']],
  },
  {
    id: 'prepare-not-stopped',
    area: 'export',
    change: 'an old prepare run is not stopped',
    replacements: [
      [
        'if(run!==prepRun) return; sp.textContent=`Preparing',
        'sp.textContent=`Preparing',
      ],
      [
        'await blobFor(list[i])}\n  if(run!==prepRun) return;',
        'await blobFor(list[i])}\n  ',
      ],
    ],
  },
];
