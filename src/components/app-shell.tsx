"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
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

const COLOR_MODES: { value: ColorModeSetting; label: string; icon: MaterialSymbol }[] = [
  { value: "system", label: "System", icon: "brightness_auto" },
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
];

/**
 * The frame around every logged-in page: a sidebar on wide screens, and on
 * narrow ones an app bar whose menu button opens the same list in a drawer
 * (CSS shows one). The list has the pages, then the user's views, and ends
 * with the user's menu.
 */
export function AppShell({
  user,
  properties,
  views,
  taskCounts,
  children,
}: {
  user: PublicUser;
  properties: TaskProperty[];
  views: TaskView[];
  /** By view id, for the views whose count shows in the sidebar. */
  taskCounts: Record<string, number>;
  children: React.ReactNode;
}) {
  return (
    <ViewsProvider views={views}>
      <Frame user={user} properties={properties} taskCounts={taskCounts}>
        {children}
      </Frame>
    </ViewsProvider>
  );
}

function Frame({
  user,
  properties,
  taskCounts,
  children,
}: {
  user: PublicUser;
  properties: TaskProperty[];
  taskCounts: Record<string, number>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { views, open: openView } = useViews();
  const { colorModeSetting, setColorMode } = useAnvil();
  const [dialog, setDialog] = useState<"settings" | "users" | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const avatarSrc = user.avatarUrl ?? undefined;
  const openDialog = (name: "settings" | "users") => {
    setDrawerOpen(false);
    setDialog(name);
  };

  const userMenu = (
    <Menu>
      <MenuTrigger
        render={
          <NavigationListItem
            label={user.username}
            start={<Avatar name={user.username} src={avatarSrc} size="small" aria-hidden />}
            render={<button type="button" />}
          />
        }
      />
      <MenuPopup side="top" align="start">
        <MenuGroup>
          <MenuItem startIcon="account_circle" onClick={() => openDialog("settings")}>
            Account
          </MenuItem>
          {user.isAdmin && (
            <MenuItem startIcon="group" onClick={() => openDialog("users")}>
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
      header={header}
      footer={userMenu}
      resizable={sidebar}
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
    <div className="shell">
      <AppBar
        label="Doable"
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
      />

      {navigation(
        <Typography type="h6" as="span" className="shell-brand">
          Doable
        </Typography>,
        true,
      )}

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
