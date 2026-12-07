"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import {
  AppBar,
  Avatar,
  IconButton,
  Menu,
  MenuGroup,
  MenuItem,
  MenuPopup,
  MenuSubmenu,
  MenuSubmenuTrigger,
  MenuTrigger,
  NavigationDrawer,
  NavigationDrawerPopup,
  NavigationDrawerTitle,
  NavigationDrawerTrigger,
  NavigationList,
  NavigationListItem,
  NavigationListSection,
  Typography,
  useAnvil,
  type ColorModeSetting,
  type MaterialSymbol,
} from "anvilui";
import { logout } from "@/app/actions/auth";
import type { PublicUser, TaskProperty, TaskView } from "@/lib/types";
import { NewTaskSheet } from "./new-task-sheet";
import { OfflineBanner } from "./offline-banner";
import { SettingsDialog } from "./settings-dialog";
import { UsersDialog } from "./users-dialog";
import { useViews, ViewMenu, ViewsProvider } from "./views";

/** The app's pages, shown in the sidebar and the drawer. */
const PAGES: { href: string; label: string; icon: MaterialSymbol }[] = [
  { href: "/", label: "All Tasks", icon: "check_circle" },
  { href: "/properties", label: "Properties", icon: "tune" },
];

/**
 * The current page's title, which the app bar shows on narrow screens in place
 * of the page's own heading.
 */
function pageTitle(pathname: string, views: TaskView[]): string {
  if (pathname === "/") return "All Tasks";
  if (pathname === "/properties") return "Task Properties";
  const viewId = pathname.match(/^\/views\/([^/]+)$/)?.[1];
  if (viewId) return views.find((view) => view.id === viewId)?.name ?? "View not found";
  return "Doable";
}

/** Remembers whether the sidebar is hidden on wide screens, so it's drawn that way from the server. */
export const SIDEBAR_COOKIE = "sidebar";
/** The sidebar's width until it's dragged, in px (NavigationList's default). */
const SIDEBAR_WIDTH = 280;

const COLOR_MODES: { value: ColorModeSetting; label: string; icon: MaterialSymbol }[] = [
  { value: "system", label: "System", icon: "brightness_auto" },
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
];

/**
 * The frame around every logged-in page: a sidebar on wide screens, and on
 * narrow ones an app bar with the page's title, whose menu button opens the
 * same list in a drawer (CSS shows one). The list has the pages, then the
 * user's views; the user's menu ends the sidebar, and on narrow screens is
 * behind their picture at the end of the app bar. The sidebar can be hidden,
 * leaving a button to bring it back.
 */
export function AppShell({
  user,
  properties,
  views,
  taskCounts,
  sidebarCollapsed,
  children,
}: {
  user: PublicUser;
  properties: TaskProperty[];
  views: TaskView[];
  /** By view id, for the views whose count shows in the sidebar. */
  taskCounts: Record<string, number>;
  /** The sidebar starts hidden (from SIDEBAR_COOKIE). */
  sidebarCollapsed: boolean;
  children: React.ReactNode;
}) {
  return (
    <ViewsProvider views={views}>
      <Frame
        user={user}
        properties={properties}
        taskCounts={taskCounts}
        sidebarCollapsed={sidebarCollapsed}
      >
        {children}
      </Frame>
    </ViewsProvider>
  );
}

function Frame({
  user,
  properties,
  taskCounts,
  sidebarCollapsed,
  children,
}: {
  user: PublicUser;
  properties: TaskProperty[];
  taskCounts: Record<string, number>;
  sidebarCollapsed: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { views, open: openView } = useViews();
  const { colorModeSetting, setColorMode } = useAnvil();
  const [dialog, setDialog] = useState<"settings" | "users" | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const avatarSrc = user.avatarUrl ?? undefined;

  // Hidden by sliding it off the start edge, rather than unmounted, so it keeps
  // the width it was dragged to. Its width is kept here so the CSS knows how far.
  const [collapsed, setCollapsed] = useState(sidebarCollapsed);
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_WIDTH);
  const hideButton = useRef<HTMLButtonElement>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  const setSidebarCollapsed = (next: boolean) => {
    setCollapsed(next);
    toggled.current = true;
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };
  // The button that was clicked goes away, so focus moves to the one that takes its place.
  useEffect(() => {
    if (!toggled.current) return;
    toggled.current = false;
    // Without scrolling: the button is still sliding into view.
    (collapsed ? showButton : hideButton).current?.focus({ preventScroll: true });
  }, [collapsed]);

  // The user's menu: at the foot of the sidebar on wide screens, and behind
  // their picture at the end of the app bar on narrow ones.
  const userMenu = (trigger: ReactElement, side: "top" | "bottom", align: "start" | "end") => (
    <Menu>
      <MenuTrigger render={trigger} />
      <MenuPopup side={side} align={align}>
        <MenuGroup>
          <MenuItem startIcon="account_circle" onClick={() => setDialog("settings")}>
            Account
          </MenuItem>
          {user.isAdmin && (
            <MenuItem startIcon="group" onClick={() => setDialog("users")}>
              Manage users
            </MenuItem>
          )}
          <MenuSubmenu>
            <MenuSubmenuTrigger startIcon="palette">Theme</MenuSubmenuTrigger>
            <MenuPopup>
              {COLOR_MODES.map(({ value, label, icon }) => (
                <MenuItem
                  key={value}
                  startIcon={icon}
                  endIcon={colorModeSetting === value ? "check" : undefined}
                  onClick={() => setColorMode(value)}
                >
                  {label}
                </MenuItem>
              ))}
            </MenuPopup>
          </MenuSubmenu>
        </MenuGroup>
        <MenuGroup>
          <MenuItem startIcon="logout" onClick={() => logout()}>
            Log out
          </MenuItem>
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );

  // The same list is the sidebar on wide screens and the drawer's content on
  // narrow ones. Only the sidebar is resizable: in the drawer it fills the popup.
  const navigation = (header: ReactNode, sidebar = false) => (
    <NavigationList
      aria-label="Main"
      className={sidebar ? "shell-sidebar" : undefined}
      // Out of the tab order and hidden from screen readers while slid away.
      inert={(sidebar && collapsed) || undefined}
      header={header}
      footer={
        sidebar &&
        userMenu(
          <NavigationListItem
            label={user.username}
            start={<Avatar name={user.username} src={avatarSrc} size="small" aria-hidden />}
            render={<button type="button" />}
          />,
          "top",
          "start",
        )
      }
      resizable={sidebar}
      {...(sidebar && {
        width: sidebarWidth,
        defaultWidth: SIDEBAR_WIDTH,
        onWidthChange: setSidebarWidth,
      })}
    >
      {PAGES.map(({ href, label, icon }) => (
        <NavigationListItem
          key={href}
          icon={icon}
          label={label}
          active={pathname === href}
          render={<Link href={href} onClick={() => setDrawerOpen(false)} />}
        />
      ))}
      <NavigationListSection
        label="Views"
        action={
          <IconButton
            icon="add"
            aria-label="New view"
            size="small"
            fillType="text"
            color="container"
            onClick={() => {
              setDrawerOpen(false);
              openView({ kind: "create" });
            }}
          />
        }
      >
        {views.map((view) => (
          <NavigationListItem
            key={view.id}
            icon={view.icon}
            label={view.name}
            end={view.showCount ? taskCounts[view.id]?.toLocaleString() : undefined}
            active={pathname === `/views/${view.id}`}
            render={<Link href={`/views/${view.id}`} onClick={() => setDrawerOpen(false)} />}
            action={
              <ViewMenu
                view={view}
                reorder
                onBeforeOpen={() => setDrawerOpen(false)}
                trigger={
                  <IconButton
                    icon="more_horiz"
                    aria-label={`More actions for ${view.name}`}
                    size="small"
                    fillType="text"
                    color="container"
                  />
                }
              />
            }
          />
        ))}
      </NavigationListSection>
    </NavigationList>
  );

  return (
    <div
      className="shell"
      data-sidebar-collapsed={collapsed || undefined}
      style={{ "--shell-sidebar-width": `${sidebarWidth}px` } as React.CSSProperties}
    >
      <AppBar
        label={pageTitle(pathname, views)}
        labelAs="h1"
        className="shell-app-bar"
        start={
          <NavigationDrawer open={drawerOpen} onOpenChange={setDrawerOpen}>
            <NavigationDrawerTrigger
              render={
                <IconButton
                  icon="menu"
                  aria-label="Open navigation"
                  fillType="text"
                  color="container"
                />
              }
            />
            <NavigationDrawerPopup className="shell-drawer">
              {navigation(<NavigationDrawerTitle>Doable</NavigationDrawerTitle>)}
            </NavigationDrawerPopup>
          </NavigationDrawer>
        }
        end={userMenu(
          <Avatar clickable name={user.username} src={avatarSrc} size="small" />,
          "bottom",
          "end",
        )}
      />

      {navigation(
        <div className="shell-brand">
          <Typography type="h6" as="span">
            Doable
          </Typography>
          <IconButton
            ref={hideButton}
            icon="left_panel_close"
            aria-label="Hide sidebar"
            title="Hide sidebar"
            fillType="text"
            color="container"
            onClick={() => setSidebarCollapsed(true)}
          />
        </div>,
        true,
      )}
      {/* Always there, so it can slide in as the sidebar slides out. */}
      <div className="shell-rail" inert={!collapsed || undefined}>
        <div className="shell-rail-content">
          <IconButton
            ref={showButton}
            icon="left_panel_open"
            aria-label="Show sidebar"
            title="Show sidebar"
            fillType="text"
            color="container"
            onClick={() => setSidebarCollapsed(false)}
          />
        </div>
      </div>

      <main className="shell-main">
        <OfflineBanner />
        {children}
      </main>

      {pathname !== "/properties" && <NewTaskSheet properties={properties} />}

      <SettingsDialog
        user={user}
        open={dialog === "settings"}
        onOpenChange={(open) => setDialog(open ? "settings" : null)}
      />
      {user.isAdmin && (
        <UsersDialog
          me={user}
          open={dialog === "users"}
          onOpenChange={(open) => setDialog(open ? "users" : null)}
        />
      )}
    </div>
  );
}
