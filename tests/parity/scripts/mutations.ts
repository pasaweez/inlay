export interface Mutation {
  id: string;
  area: string;
  /** What a careless rewrite might get wrong. */
  change: string;
  /** Each pair is a piece of index.html, found exactly once, and its broken form. */
  replacements: [from: string, to: string][];
}

export const mutations: Mutation[] = [
  {
    id: 'geometry-gap',
    area: 'geometry',
    change: 'cells start one export pixel lower',
    replacements: [['y:ay+c[1]*ah+g/2,', 'y:ay+c[1]*ah+g/2+1,']],
  },
  {
    id: 'geometry-pure-clamp',
    area: 'geometry',
    change:
      'the offset is clamped for drawing but not written back, as a pure function would do',
    replacements: [
      [
        'cell.ox=clamp(cell.ox,-mx,mx); cell.oy=clamp(cell.oy,-my,my); return {im,',
        'const ox=clamp(cell.ox,-mx,mx), oy=clamp(cell.oy,-my,my); return {ox,oy,im,',
      ],
      [
        'v=v||{ox:cell.ox,oy:cell.oy,k:g.k,rot:cell.rot,sx:cell.fx?-1:1,sy:cell.fy?-1:1};',
        'v=v||{ox:g.ox,oy:g.oy,k:g.k,rot:cell.rot,sx:cell.fx?-1:1,sy:cell.fy?-1:1};',
      ],
      ['let v={ox:cell.ox,oy:cell.oy,k:g.k,', 'let v={ox:g.ox,oy:g.oy,k:g.k,'],
    ],
  },
  {
    id: 'snap-distance',
    area: 'snap',
    change: 'the snap distance is 8 screen pixels, not 6',
    replacements: [['thr=6*cv.width/', 'thr=8*cv.width/']],
  },
  {
    id: 'undo-adjustments',
    area: 'undo',
    change: 'Undo does not restore the adjustments',
    replacements: [['P={...P,...o};', 'P={...P,...o,adj:P.adj};']],
  },
  {
    id: 'history-length',
    area: 'undo',
    change: 'history keeps 60 states, not 80',
    replacements: [
      ['if(hist.length>80) hist.shift()', 'if(hist.length>60) hist.shift()'],
    ],
  },
  {
    id: 'storage-adjustments',
    area: 'storage',
    change: 'the saved project loses the adjustments',
    replacements: [
      ['style:P.style,adj:P.adj}).catch', 'style:P.style,adj:{}}).catch'],
    ],
  },
  {
    id: 'wheel-speed',
    area: 'wheel',
    change: 'the wheel zooms a little faster',
    replacements: [['Math.exp(-e.deltaY*.0015)', 'Math.exp(-e.deltaY*.0016)']],
  },
  {
    id: 'wheel-passive',
    area: 'wheel',
    change: 'the wheel listener is passive, as React adds it',
    replacements: [
      ['commit()},300)},{passive:false});', 'commit()},300)},{passive:true});'],
    ],
  },
  {
    id: 'color-contrast',
    area: 'color adjust',
    change: 'the contrast curve is slightly steeper',
    replacements: [['C=a.contrast*1.2,', 'C=a.contrast*1.21,']],
  },
  {
    id: 'density-double',
    area: 'DPI',
    change: 'the double size claims 601 dpi',
    replacements: [['selectedIndex?600:300)', 'selectedIndex?601:300)']],
  },
  {
    id: 'layout-shape',
    area: 'layout list',
    change: 'one layout has a slightly wider first cell',
    replacements: [
      ['c:[[0,0,.6,1],[.6,0,.4,1/3]', 'c:[[0,0,.61,1],[.6,0,.4,1/3]'],
    ],
  },
  {
    id: 'layout-order',
    area: 'layout list',
    change: 'the layouts are not sorted by how well they fit the photos',
    replacements: [['.sort((a,b)=>sc(a)-sc(b))', '']],
  },
  {
    id: 'css-spacing',
    area: 'CSS',
    change: 'the tool keys are one pixel further apart',
    replacements: [
      [
        'justify-content:center;gap:6px;height:62px}',
        'justify-content:center;gap:7px;height:62px}',
      ],
    ],
  },
  {
    id: 'css-dark-color',
    area: 'CSS',
    change: 'one dark mode color is one level off',
    replacements: [
      [
        '--mute:light-dark(#6b6358,#a0978a)',
        '--mute:light-dark(#6b6358,#a0978b)',
      ],
    ],
  },
  {
    id: 'css-phone-only',
    area: 'CSS',
    change: 'a rule for narrow screens only is off by one pixel',
    replacements: [
      [
        'width:100%;height:24px;color:var(--mute);touch-action:none;',
        'width:100%;height:25px;color:var(--mute);touch-action:none;',
      ],
    ],
  },
  {
    id: 'template-import-padding',
    area: 'template import',
    change: 'old padding in a template file is not turned into margins',
    replacements: [['const p=st?.pad??3.5;', 'const p=3.5;']],
  },
  {
    id: 'template-import-count',
    area: 'template import',
    change: 'the first template of a file is skipped',
    replacements: [['const ok=a.filter(', 'const ok=a.slice(1).filter(']],
  },
  {
    id: 'export-size',
    area: 'export size',
    change: 'the pixel width is worked out at 299 dpi',
    replacements: [
      ['Math.round(WMM()/25.4*300)', 'Math.round(WMM()/25.4*299)'],
    ],
  },
  {
    id: 'keyboard-redo',
    area: 'keyboard',
    change: 'Shift + Ctrl + Z undoes instead of redoing',
    replacements: [['e.shiftKey?redo():undo()', 'undo()']],
  },
  {
    id: 'animation-clamp',
    area: 'geometry',
    change: 'a photo that is moving to a new layout is not clamped on the way',
    replacements: [
      [
        'const g=o.preview&&geo(cell,r); let v; if(g){v=viewOf(cell,r,g,i,s,now); if(v.busy) busy=true} drawCell(lc,cell,r,W,o.src,v)',
        'const mc=r!==r0?{...cell}:cell, g=o.preview&&geo(mc,r); let v; if(g){v=viewOf(mc,r,g,i,s,now); if(v.busy) busy=true} drawCell(lc,mc,r,W,o.src,v)',
      ],
    ],
  },
  {
    id: 'thumbnail-clamp',
    area: 'geometry',
    change: 'the sheet strip draws a copy, so it no longer clamps the photo',
    replacements: [
      [
        "#strip .sh canvas').forEach((c,i)=>renderSheet(c,P.sheets[i],",
        "#strip .sh canvas').forEach((c,i)=>renderSheet(c,structuredClone(P.sheets[i]),",
      ],
    ],
  },
  {
    id: 'hover-menu',
    area: 'hover',
    change: 'menu items have no hover color',
    replacements: [['.menu button:hover{background:var(--s2)}', '']],
  },
  {
    id: 'hover-value',
    area: 'hover',
    change: 'the ruler value has no hover color',
    replacements: [['.ruler .bub:hover{background:var(--s2)}', '']],
  },
  {
    id: 'transition-toast',
    area: 'motion',
    change: 'the Toast appears with no motion',
    replacements: [
      [
        'transform:translate(-50%,-8px);transition:opacity .2s var(--e),transform .2s var(--e)}\n.fileIn',
        'transform:translate(-50%,-8px);transition:none}\n.fileIn',
      ],
    ],
  },
  {
    id: 'sheet-switch-slide',
    area: 'motion',
    change: 'no slide when the user goes to another Sheet',
    replacements: [
      [
        'if(!RM.matches) paper.animate([{opacity:.3',
        'if(false) paper.animate([{opacity:.3',
      ],
    ],
  },
  {
    id: 'ruler-name',
    area: 'roles and names',
    change: 'the ruler has no name for screen readers',
    replacements: [
      [
        'tabindex="0" aria-label="${cfg.name}" aria-valuemin',
        'tabindex="0" aria-valuemin',
      ],
    ],
  },
  {
    id: 'ruler-value-text',
    area: 'roles and names',
    change: 'the ruler does not say its value with the unit',
    replacements: [["this.el.setAttribute('aria-valuetext',c.fmt(v)); ", '']],
  },
  {
    id: 'store-blob',
    area: 'storage',
    change: 'photos are stored as Blob, which iOS loses',
    replacements: [
      ['{w:rec.w,h:rec.h,buf,type:', '{w:rec.w,h:rec.h,blob:rec.blob,type:'],
    ],
  },
  {
    id: 'stored-size-exact',
    area: 'photos',
    change: 'the stored size is the real one, not the one from the thumbnail',
    replacements: [
      [
        'c.width=c.height=1; return {w:Math.round(t.width/ts),h:Math.round(t.height/ts),',
        'const rw=c.width,rh=c.height; c.width=c.height=1; return {w:rw,h:rh,',
      ],
    ],
  },
  {
    id: 'max-side',
    area: 'photos',
    change: 'photos are shrunk to 2000 pixels, not 3000',
    replacements: [['MAXPX=3000', 'MAXPX=2000']],
  },
];
