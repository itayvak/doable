"use client";

import Link from "next/link";
import { startTransition, useOptimistic, useRef, useState, type ReactNode } from "react";
import {
  PointerActivationConstraints,
  PointerSensor,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/dom";
import { SortableKeyboardPlugin } from "@dnd-kit/dom/sortable";
import { DragDropProvider, useDroppable } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import {
  Button,
  Card,
  CardContent,
  CardTitle,
  Checkbox,
  Icon,
  IconButton,
  InputChip,
  List,
  ListItem,
  Typography,
  useSnackbar,
} from "anvilui";
import { setTaskValue } from "@/app/actions/tasks";
import { activeCount, applyFilters, hiddenChips, type Filter } from "@/lib/filters";
import {
  canDropInto,
  canGroupBy,
  defaultBoardGroup,
  groupTasks,
  movedValue,
  newTaskValues,
  type TaskGroup,
} from "@/lib/grouping";
import { activeSortCount, sortTasks, type SortRule } from "@/lib/sorting";
import {
  chipPrefix,
  optionIds,
  type PropertyValue,
  type Task,
  type TaskProperty,
  type TaskView,
} from "@/lib/types";
import { formatValue } from "@/lib/format-value";
import { useDragScroll } from "@/lib/use-drag-scroll";
import { useSaveViewSettings } from "@/lib/use-save-view-settings";
import { useSetTaskDone } from "@/lib/use-set-task-done";
import { FilterDialog } from "./filter-dialog";
import { GroupDialog } from "./group-dialog";
import { OptionChip, OptionDot } from "./option-chip";
import { useRtlTasks } from "./rtl-tasks";
import { SortDialog } from "./sort-dialog";
import { TaskSheet } from "./task-sheet";
import { ViewMenu } from "./views";

/**
 * The user's tasks, with a checkbox each and their property values as chips,
 * narrowed down by the filters, ordered by the sort rules, and optionally
 * grouped by a property's value; or, for a view with the board layout, in a
 * column per value. Completed tasks are hidden unless the filter dialog's
 * switch shows them.
 *
 * On the tasks page the filters, sort and grouping last until the page is
 * left. In a view they start from the view's and are saved as they change; give it a
 * `key` of the view's id, since they're only read when it mounts.
 */
export function TaskList({
  tasks,
  properties,
  view,
}: {
  tasks: Task[];
  properties: TaskProperty[];
  view?: TaskView;
}) {
  const [filters, setFilters] = useState<Filter[]>(view?.filters ?? []);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showCompleted, setShowCompleted] = useState(view?.showCompleted ?? false);
  const toDo = showCompleted ? tasks : tasks.filter((task) => !task.done);
  const filtered = applyFilters(toDo, properties, filters);
  const filterCount = activeCount(properties, filters);
  const [sorts, setSorts] = useState<SortRule[]>(view?.sorts ?? []);
  const [sortOpen, setSortOpen] = useState(false);
  const sortCount = activeSortCount(properties, sorts);
  const [groupBy, setGroupBy] = useState<string | null>(view?.groupBy ?? null);
  const [unsetGroup, setUnsetGroup] = useState(view?.unsetGroup ?? true);
  const [showEmptyGroups, setShowEmptyGroups] = useState(view?.showEmptyGroups ?? false);
  const [emptyGroupExceptions, setEmptyGroupExceptions] = useState<string[]>(
    view?.emptyGroupExceptions ?? [],
  );
  // The exceptions are the old property's groups, so they go with it.
  const changeGroupBy = (id: string | null) => {
    setGroupBy(id);
    setEmptyGroupExceptions([]);
  };
  const [groupOpen, setGroupOpen] = useState(false);
  const board = view?.layout === "board";
  // None while the property is deleted or can't group anymore. A board is
  // always grouped: until a property is chosen it picks one, which is saved.
  const chosenGroup = properties.find((p) => p.id === groupBy && canGroupBy(p));
  const groupProperty = chosenGroup ?? (board ? defaultBoardGroup(properties) : undefined);
  useSaveViewSettings(view?.id ?? null, {
    filters,
    sorts,
    showCompleted,
    groupBy: chosenGroup ? groupBy : (groupProperty?.id ?? groupBy),
    unsetGroup,
    showEmptyGroups,
    emptyGroupExceptions,
  });

  let content;
  if (board && !groupProperty) {
    content = (
      <Card>
        <CardContent className="empty-filtered">
          A board has a column for each value of a property. Add a select, checkbox, text, number or
          date property to use one.
          <Button fillType="text" nativeButton={false} render={<Link href="/properties" />}>
            Go to properties
          </Button>
        </CardContent>
      </Card>
    );
  } else if (tasks.length === 0) {
    content = (
      <Card>
        <CardContent>No tasks yet. Add one with the + button.</CardContent>
      </Card>
    );
  } else if (toDo.length === 0) {
    content = (
      <Card>
        <CardContent className="empty-filtered">
          All tasks are done.
          <Button fillType="text" onClick={() => setShowCompleted(true)}>
            Show completed tasks
          </Button>
        </CardContent>
      </Card>
    );
  } else if (filtered.length === 0) {
    content = (
      <Card>
        <CardContent className="empty-filtered">
          No tasks match the filters.
          <Button fillType="text" onClick={() => setFilters([])}>
            Clear filters
          </Button>
        </CardContent>
      </Card>
    );
  } else {
    content = (
      <Tasks
        tasks={sortTasks(filtered, properties, sorts)}
        properties={properties}
        filters={filters}
        hiddenChips={hiddenChips(properties, filters)}
        groupBy={groupProperty}
        unsetGroup={unsetGroup}
        showEmptyGroups={showEmptyGroups}
        emptyGroupExceptions={emptyGroupExceptions}
        board={board}
      />
    );
  }

  return (
    <div className="page">
      <div className="view-header">
        <Typography type="h4" as="h1" className="page-title view-header-title">
          {view?.name ?? "All Tasks"}
        </Typography>
        <div className="view-header-controls">
          <Button
            fillType={filterCount ? "filled" : "outlined"}
            color={filterCount ? "tonal" : "primary"}
            startIcon="filter_list"
            onClick={() => setFiltersOpen(true)}
          >
            {filterCount ? `Filters (${filterCount})` : "Filters"}
          </Button>
          <Button
            fillType={sortCount ? "filled" : "outlined"}
            color={sortCount ? "tonal" : "primary"}
            startIcon="sort"
            onClick={() => setSortOpen(true)}
          >
            {sortCount ? `Sort (${sortCount})` : "Sort"}
          </Button>
          <Button
            fillType={groupProperty ? "filled" : "outlined"}
            color={groupProperty ? "tonal" : "primary"}
            startIcon="view_agenda"
            onClick={() => setGroupOpen(true)}
          >
            {groupProperty ? `${board ? "Columns" : "Group"}: ${groupProperty.name}` : "Group by"}
          </Button>
        </div>
        {view && (
          <ViewMenu
            view={view}
            align="end"
            trigger={
              <IconButton
                icon="more_vert"
                aria-label={`Actions for ${view.name}`}
                fillType="text"
                color="container"
              />
            }
          />
        )}
      </div>
      {content}
      <FilterDialog
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        properties={properties}
        filters={filters}
        onFiltersChange={setFilters}
        showCompleted={showCompleted}
        onShowCompletedChange={setShowCompleted}
      />
      <SortDialog
        open={sortOpen}
        onOpenChange={setSortOpen}
        properties={properties}
        rules={sorts}
        onRulesChange={setSorts}
      />
      <GroupDialog
        open={groupOpen}
        onOpenChange={setGroupOpen}
        properties={properties}
        groupBy={groupProperty?.id ?? null}
        onGroupByChange={changeGroupBy}
        board={board}
        unsetGroup={unsetGroup}
        onUnsetGroupChange={setUnsetGroup}
        showEmptyGroups={showEmptyGroups}
        onShowEmptyGroupsChange={setShowEmptyGroups}
        emptyGroupExceptions={emptyGroupExceptions}
        onEmptyGroupExceptionsChange={setEmptyGroupExceptions}
      />
    </div>
  );
}

/** What a row or a group's card says about the group it's in, as a drop target. */
type DropData = { groupKey: string };
type RowData = DropData & { taskId: string };

/** The task being dragged, and the group it's over: `from` until it leaves its own. */
type Preview = { taskId: string; rowId: string; from: string; to: string };

/**
 * A drag starts anywhere on a row (the title included: a drag doesn't click
 * it), except on the checkbox, which only marks it done. With a mouse once
 * it moves, so a slow click still opens the task; on touch after a long
 * press, so swiping still scrolls.
 */
const ROW_SENSOR = PointerSensor.configure({
  activationConstraints: (event) =>
    event.pointerType === "touch"
      ? [new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })]
      : [new PointerActivationConstraints.Distance({ value: 5 })],
  preventActivation: (event) => event.target instanceof Element && !!event.target.closest(".task-check"),
});

/**
 * The tasks in one list, or with `groupBy`, in a card for each of its values.
 * Dragging a task into another group's card gives it that group's value.
 */
function Tasks({
  tasks,
  properties,
  filters,
  hiddenChips,
  groupBy,
  unsetGroup,
  showEmptyGroups,
  emptyGroupExceptions,
  board = false,
}: {
  tasks: Task[];
  properties: TaskProperty[];
  /** The list's filters, which tasks added to a board's column are given values to match. */
  filters: Filter[];
  /** Chips that aren't shown, as the filters make them the same on every task (see `hiddenChips`). */
  hiddenChips: Set<string>;
  groupBy?: TaskProperty;
  unsetGroup: boolean;
  /** Every option's group, even with no tasks (see groupTasks' `allGroups`). */
  showEmptyGroups: boolean;
  /** Groups that still only show with tasks (see groupTasks' `except`). */
  emptyGroupExceptions: string[];
  /** A column per group, side by side. */
  board?: boolean;
}) {
  const snackbar = useSnackbar();
  const setDone = useSetTaskDone();
  // On a board, dragging its empty space with the mouse scrolls the columns.
  const dragScroll = useDragScroll<HTMLDivElement>();
  // Each task's checkbox, so the confetti bursts from the one that was ticked.
  const checkboxes = useRef(new Map<string, HTMLElement>());
  const [optimisticDone, setOptimisticDone] = useOptimistic(
    new Map(tasks.map((t) => [t.id, t.done])),
    (current, { id, done }: { id: string; done: boolean }) => new Map(current).set(id, done),
  );
  // A task dragged to another group shows there at once, and goes back if saving fails.
  const [shown, setOptimisticValue] = useOptimistic(
    tasks,
    (current, { id, propertyId, value }: { id: string; propertyId: string; value: PropertyValue | null }) =>
      current.map((task) => (task.id === id ? withValue(task, propertyId, value) : task)),
  );
  const [preview, setPreview] = useState<Preview | null>(null);
  // Kept apart from `editOpen`, so the sheet's content stays put while it animates closed.
  const [editing, setEditing] = useState<Task | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const edit = (task: Task) => {
    setEditing(task);
    setEditOpen(true);
  };
  // A board column's "Add task": a new task with the values that put it in that column.
  const [newValues, setNewValues] = useState<Record<string, PropertyValue | null>>({});
  const [addOpen, setAddOpen] = useState(false);
  const add = (property: TaskProperty, group: TaskGroup) => {
    setNewValues(newTaskValues(properties, filters, property, group));
    setAddOpen(true);
  };

  const toggle = (task: Task, done: boolean) => {
    startTransition(async () => {
      setOptimisticDone({ id: task.id, done });
      await setDone(task.id, done, checkboxes.current.get(task.id));
    });
  };

  const { rtlTasks } = useRtlTasks();
  const row = (task: Task, ref?: (element: Element | null) => void, dragging = false) => {
    const done = optimisticDone.get(task.id) ?? task.done;
    // The grouped property's value is already in the group's heading, and
    // an exactly matched one's is the same on every task.
    const chips = properties.flatMap((property) => {
      const value = task.values[property.id];
      return value === undefined || property === groupBy || hiddenChips.has(property.id)
        ? []
        : [valueChips(property, value, hiddenChips)].flat();
    });
    return (
      // Clicking anywhere on the row edits the task; the title is the
      // button for keyboard users. The checkbox only marks it done.
      <ListItem
        key={task.id}
        ref={ref}
        dir={rtlTasks ? "rtl" : undefined}
        className={["task-row", done && "task-done", dragging && "task-dragging"].filter(Boolean).join(" ")}
        onClick={() => edit(task)}
        label={
          <button type="button" className="task-title" aria-label={`Edit ${task.title}`}>
            <span className="task-title-text">{task.title}</span>
          </button>
        }
        description={chips.length ? <span className="value-chips">{chips}</span> : undefined}
        start={
          <span className="task-check" onClick={(event) => event.stopPropagation()}>
            <Checkbox
              ref={(element) => {
                if (element) checkboxes.current.set(task.id, element);
                else checkboxes.current.delete(task.id);
              }}
              checked={done}
              onCheckedChange={(checked) => toggle(task, checked)}
              aria-label={`Done: ${task.title}`}
            />
          </span>
        }
      />
    );
  };

  const grouping = { unsetGroup, allGroups: showEmptyGroups, except: emptyGroupExceptions };
  const baseGroups = groupBy ? groupTasks(shown, groupBy, grouping) : null;
  const groups =
    groupBy && baseGroups && preview
      ? previewGroups(baseGroups, shown, groupBy, grouping, preview)
      : baseGroups;
  if (groupBy && groups?.length === 0) {
    return (
      <Card>
        <CardContent>No tasks have a {groupBy.name}. Turn on the Unset group to see the rest.</CardContent>
      </Card>
    );
  }

  /** A multi-select task can be in several groups, so its id there has the group's too. */
  const rowId = (group: TaskGroup, task: Task) => {
    // The dragged row keeps its id in the group it's shown in, so the drag goes on.
    if (preview && task.id === preview.taskId && group.key === preview.to) return preview.rowId;
    return groupBy?.type === "multi_select" ? `${group.key}/${task.id}` : task.id;
  };

  const dragStart = (event: DragStartEvent) => {
    const { source } = event.operation;
    const data = source?.data as RowData | undefined;
    if (!source || !data) return;
    setPreview({ taskId: data.taskId, rowId: String(source.id), from: data.groupKey, to: data.groupKey });
  };

  // Over another group, the task shows there already, where the sort puts it.
  const dragOver = (event: DragOverEvent) => {
    const to = (event.operation.target?.data as DropData | undefined)?.groupKey;
    if (!groupBy || !baseGroups || !to) return;
    setPreview((current) => {
      if (!current || current.to === to) return current;
      if (to !== current.from) {
        const group = baseGroups.find((g) => g.key === to);
        if (!group || !canDropInto(groupBy, group)) return current;
      }
      return { ...current, to };
    });
  };

  const dragEnd = (event: DragEndEvent) => {
    const from = baseGroups?.find((g) => g.key === preview?.from);
    const to = baseGroups?.find((g) => g.key === preview?.to);
    const task = shown.find((t) => t.id === preview?.taskId);
    if (event.canceled || !groupBy || !from || !to || !task || from === to) {
      setPreview(null);
      return;
    }
    const value = movedValue(groupBy, task.values[groupBy.id], from, to);
    startTransition(async () => {
      setOptimisticValue({ id: task.id, propertyId: groupBy.id, value });
      // Part of the transition, so the row stays put until the saved value replaces the preview.
      setPreview(null);
      const result = await setTaskValue(task.id, groupBy.id, value);
      if (!result.ok) snackbar.show({ message: result.message ?? "Couldn't move the task." });
    });
  };

  const groupCards = (property: TaskProperty, groups: TaskGroup[]) =>
    groups.map((group) => (
      <GroupCard
        key={group.key}
        property={property}
        group={group}
        board={board}
        highlighted={!!preview && preview.to !== preview.from && preview.to === group.key}
        onAdd={board ? () => add(property, group) : undefined}
      >
        {group.tasks.map((task, index) => {
          const id = rowId(group, task);
          return (
            <SortableTask key={id} id={id} index={index} data={{ taskId: task.id, groupKey: group.key }}>
              {(ref, dragging) => row(task, ref, dragging)}
            </SortableTask>
          );
        })}
      </GroupCard>
    ));

  return (
    <>
      {groupBy && groups ? (
        <DragDropProvider
          sensors={(defaults) => [...defaults, ROW_SENSOR]}
          onDragStart={dragStart}
          onDragOver={dragOver}
          onDragEnd={dragEnd}
        >
          <div className={board ? "task-board" : "task-groups list-layout"} {...(board && dragScroll)}>
            {groupCards(groupBy, groups)}
          </div>
        </DragDropProvider>
      ) : (
        <List divided aria-label="Tasks" className="task-list list-layout">
          {shown.map((task) => row(task))}
        </List>
      )}
      <TaskSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        properties={properties}
        task={editing}
      />
      {board && (
        <TaskSheet open={addOpen} onOpenChange={setAddOpen} properties={properties} values={newValues} />
      )}
    </>
  );
}

/** The task with one property's value changed, or removed for null. */
function withValue(task: Task, propertyId: string, value: PropertyValue | null): Task {
  const values = { ...task.values };
  if (value === null) delete values[propertyId];
  else values[propertyId] = value;
  return { ...task, values };
}

/**
 * The groups while a task is dragged: with the task in the group it's over,
 * as if it had that value. The group it came from stays, even when that
 * leaves it empty, so it can be dragged back.
 */
function previewGroups(
  groups: TaskGroup[],
  tasks: Task[],
  property: TaskProperty,
  grouping: { unsetGroup: boolean; allGroups: boolean; except: string[] },
  preview: Preview,
): TaskGroup[] {
  const from = groups.find((g) => g.key === preview.from);
  const to = groups.find((g) => g.key === preview.to);
  const task = tasks.find((t) => t.id === preview.taskId);
  if (!from || !to || !task || from === to) return groups;
  const value = movedValue(property, task.values[property.id], from, to);
  const moved = groupTasks(
    tasks.map((t) => (t === task ? withValue(t, property.id, value) : t)),
    property,
    grouping,
  );
  if (!moved.some((g) => g.key === from.key)) {
    moved.splice(Math.min(groups.indexOf(from), moved.length), 0, { ...from, tasks: [] });
  }
  return moved;
}

/** One group, or a board's column: its value as a heading over its tasks. Tasks can be dropped on it, unless it can't take them. */
function GroupCard({
  property,
  group,
  board,
  highlighted,
  onAdd,
  children,
}: {
  property: TaskProperty;
  group: TaskGroup;
  /** A board's column: its tasks are separate cards rather than a divided list. */
  board: boolean;
  /** A task is being dragged into it. */
  highlighted: boolean;
  /** A board's column: adds a task to it, from a button below the card. Not for an Unset group a required property can't have. */
  onAdd?: () => void;
  children: ReactNode;
}) {
  // Rows are drop targets too; this catches the heading and an empty group.
  const { ref } = useDroppable({
    id: group.key,
    type: "group",
    accept: "task",
    data: { groupKey: group.key } satisfies DropData,
    disabled: !canDropInto(property, group),
  });
  const card = (
    <Card ref={ref} className={highlighted ? "task-group task-group-target" : "task-group"}>
      <CardTitle as="h2" type="body" className="task-group-heading">
        {group.option ? <OptionDot color={group.option.color} /> : <Icon name={property.icon} />}
        {/* Dates are formatted in the viewer's locale, which the server can't know. */}
        <span className="grow" suppressHydrationWarning>
          {group.label}
        </span>
        <span className="muted">{group.tasks.length}</span>
      </CardTitle>
      <List divided={!board} aria-label={group.label} className="task-list">
        {children}
      </List>
    </Card>
  );
  if (!board) return card;
  // A board's column: the card, with "Add task" below it.
  return (
    <div className="task-column">
      {card}
      {onAdd && canDropInto(property, group) && (
        <Button
          fillType="text"
          startIcon="add"
          color="container"
          onClick={onAdd}
          className="task-group-add"
          aria-label={`Add task to ${group.label}`}
        >
          Add task
        </Button>
      )}
    </div>
  );
}

/**
 * Makes a task row sortable between the groups: rows make room for it as it
 * moves, and it animates into its place when dropped. `children` renders the
 * row with the ref to attach.
 */
function SortableTask({
  id,
  index,
  data,
  children,
}: {
  id: string;
  index: number;
  data: RowData;
  children: (ref: (element: Element | null) => void, dragging: boolean) => ReactNode;
}) {
  const { ref, isDragSource } = useSortable({
    id,
    index,
    group: data.groupKey,
    type: "task",
    accept: "task",
    data,
    // No optimistic sorting: it moves the row out of its <li>. The list moves
    // the row itself as the drag goes over the groups (see previewGroups).
    plugins: [SortableKeyboardPlugin],
  });
  return children(ref, isDragSource);
}

/**
 * One property's value as chips, each led by the property's prefix: one per
 * chosen option, or one with the formatted value.
 */
function valueChips(property: TaskProperty, value: PropertyValue, hidden?: Set<string>) {
  const prefix = chipPrefix(property);
  if (property.type === "select" || property.type === "multi_select") {
    const ids = optionIds(value);
    return property.options
      .filter((o) => ids.includes(o.id) && !hidden?.has(`${property.id}:${o.id}`))
      .map((o) => (
        <OptionChip
          key={`${property.id}:${o.id}`}
          option={o}
          icon={property.icon}
          propertyName={property.name}
          prefix={prefix}
        />
      ));
  }
  return (
    <InputChip
      key={property.id}
      size="small"
      startIcon={property.icon}
      title={property.name}
      className="value-chip"
    >
      {/* Dates are formatted in the viewer's locale, which the server can't know. */}
      <span suppressHydrationWarning>
        {prefix}
        {formatValue(property, value)}
      </span>
    </InputChip>
  );
}
