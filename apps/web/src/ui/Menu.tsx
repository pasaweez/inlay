// The one menu of the app. It opens at the button that asked for it.
import { useState, useSyncExternalStore } from 'react';
import { closeMenu, menuStore, type MenuRequest } from './openLayers.ts';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './shadcn/dropdown-menu.tsx';
import { useLingering, type Presence } from './useLingering.ts';

const CLOSE_DURATION_MS = 120;
const EDGE_GAP_CSS_PX = 8;
const ANCHOR_GAP_CSS_PX = 6;

/** Right edges line up. Above the anchor when there is no room below. */
function placeMenu(menu: HTMLElement, anchor: Element): void {
  const rect = anchor.getBoundingClientRect();
  const { offsetWidth, offsetHeight } = menu;
  const left = Math.min(
    innerWidth - offsetWidth - EDGE_GAP_CSS_PX,
    Math.max(EDGE_GAP_CSS_PX, rect.right - offsetWidth),
  );
  let top = rect.bottom + ANCHOR_GAP_CSS_PX;
  if (top + offsetHeight > innerHeight - EDGE_GAP_CSS_PX)
    top = Math.max(
      EDGE_GAP_CSS_PX,
      rect.top - offsetHeight - ANCHOR_GAP_CSS_PX,
    );
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

const ITEM_CLASS =
  'flex h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-surface-pressed active:bg-surface-pressed active:[transform:none] disabled:opacity-35';

function MenuItems({ request }: { request: MenuRequest }) {
  return request.items.map((item, index) => {
    if (item === 'separator')
      return (
        <DropdownMenuSeparator key={index} asChild>
          <hr className="mx-0 my-1 h-0 border-0 border-t border-line" />
        </DropdownMenuSeparator>
      );
    const Icon = item.icon;
    return (
      <DropdownMenuItem
        key={item.label}
        asChild
        disabled={item.isDisabled}
        onSelect={() => {
          closeMenu();
          item.run();
        }}
      >
        <button
          type="button"
          className={`${ITEM_CLASS} ${item.isDanger ? 'text-warning' : ''}`}
          disabled={item.isDisabled}
        >
          <Icon aria-hidden="true" className="size-[18px]" />
          {item.label}
        </button>
      </DropdownMenuItem>
    );
  });
}

function MenuBox({
  request,
  presence,
  container,
}: {
  request: MenuRequest;
  presence: Presence;
  container: HTMLElement;
}) {
  const motion =
    presence === 'closing'
      ? 'pointer-events-none [animation:popo_.12s_ease-in_forwards]'
      : '[animation:pop_.16s_var(--ease-app)]';
  return (
    <DropdownMenu key={request.requestNumber} open modal={false}>
      {/* Radix needs a trigger. The real buttons must not get its ARIA. */}
      <DropdownMenuTrigger asChild>
        <span aria-hidden="true" className="hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal container={container}>
        <DropdownMenuContent
          aria-labelledby={undefined}
          className={`fixed z-90 min-w-[230px] origin-top-right rounded-[16px] bg-surface-raised p-1.5 [box-shadow:0_0_0_1px_var(--line),0_16px_40px_-10px_rgba(0,0,0,.4)] ${motion}`}
          ref={(menu) => {
            if (!menu) return;
            placeMenu(menu, request.anchor);
            // Radix moves the focus only when a trigger opens the menu.
            const timer = setTimeout(() =>
              menu.querySelector<HTMLElement>('button:enabled')?.focus(),
            );
            return () => clearTimeout(timer);
          }}
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <MenuItems request={request} />
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenu>
  );
}

export function Menu() {
  const request = useSyncExternalStore(menuStore.subscribe, menuStore.get);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [lastRequest, setLastRequest] = useState(request);
  if (request && request !== lastRequest) setLastRequest(request);
  const presence = useLingering(request !== null, CLOSE_DURATION_MS);
  return (
    <>
      {/* Takes the tap outside the menu, so that nothing under it reacts. */}
      {request && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-85"
          onClick={closeMenu}
        />
      )}
      <div ref={setHost} className="contents" />
      {host && lastRequest && presence !== 'closed' && (
        <MenuBox request={lastRequest} presence={presence} container={host} />
      )}
    </>
  );
}
