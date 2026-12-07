"use client";

import { Button, Icon, Menu, MenuItem, MenuPopup, MenuTrigger, Typography, type MaterialSymbol } from "anvilui";
import type { TaskProperty } from "@/lib/types";

// Pieces shared by the filter and sort dialogs.

/** The small caption between rules, saying how they combine: "Or", "And", "Then by". */
export function Joiner({ children }: { children: string }) {
  return (
    <Typography type="caption" className="muted">
      {children}
    </Typography>
  );
}

/** The property a rule is about: its icon and name. */
export function RuleProperty({ property }: { property: TaskProperty }) {
  return (
    <span className="rule-property" title={property.name}>
      <Icon name={property.icon} />
      <span className="rule-property-name">{property.name}</span>
    </span>
  );
}

/** A button that opens a menu of the properties, to add a rule for one. Disabled when there are none. */
export function PropertyMenu({
  label,
  icon = "add",
  properties,
  onPick,
}: {
  label: string;
  icon?: MaterialSymbol;
  properties: TaskProperty[];
  onPick: (property: TaskProperty) => void;
}) {
  return (
    <Menu>
      <MenuTrigger
        render={<Button fillType="text" startIcon={icon} />}
        disabled={properties.length === 0}
      >
        {label}
      </MenuTrigger>
      <MenuPopup align="start">
        {properties.map((property) => (
          <MenuItem key={property.id} startIcon={property.icon} onClick={() => onPick(property)}>
            {property.name}
          </MenuItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}
