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
  Typography,
  useAnvil,
  type ColorModeSetting,
  type MaterialSymbol,
} from "anvilui";
import { logout } from "@/app/actions/auth";
import type { PublicUser, TaskProperty } from "@/lib/types";
import { NewTaskSheet } from "./new-task-sheet";
import { SettingsDialog } from "./settings-dialog";
import { UsersDialog } from "./users-dialog";

/** The app's pages, shown in the sidebar and the drawer. */
const PAGES: { href: string; label: string; icon: MaterialSymbol }[] = [
  { href: "/", label: "Tasks", icon: "check_circle" },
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
 * (CSS shows one). The list ends with the user's menu.
 */
export function AppShell({
  user,
  properties,
  children,
}: {
  user: PublicUser;
  properties: TaskProperty[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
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

  // The same list is the sidebar on wide screens and the drawer's content on narrow ones.
  const navigation = (header: ReactNode, className?: string) => (
    <NavigationList aria-label="Main" className={className} header={header} footer={userMenu}>
      {PAGES.map(({ href, label, icon }) => (
        <NavigationListItem
          key={href}
          icon={icon}
          label={label}
          active={pathname === href}
          render={<Link href={href} onClick={() => setDrawerOpen(false)} />}
        />
      ))}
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
        "shell-sidebar",
      )}

      <main className="shell-main">{children}</main>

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
