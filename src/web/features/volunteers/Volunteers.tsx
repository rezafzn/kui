"use client";

import { useState, type ReactNode } from "react";
import {
  Avatar,
  Button,
  DataTable,
  DivisionTag,
  IconButton,
  Menu,
  MenuItem,
  Meter,
  Pagination,
  Panel,
  PanelHeader,
  SearchField,
  SegmentedControl,
  SelectionBar,
  TableFooter,
  Text,
  type DataColumn,
  type DataRow,
  type PanelState,
} from "../../design-system";
import {
  divisionCounts,
  divisionName,
  divisions,
  divisionTone,
  draftOf,
  emptyDraft,
  exportFormats,
  filterSummary,
  filterVolunteers,
  isFiltered,
  lastActiveLabel,
  noFilters,
  pageCount,
  pageOf,
  pageSummary,
  pointsShare,
  roleName,
  roleOf,
  roles,
  sortByPoints,
  type DivisionFilter,
  type ExportFormat,
  type Outcome,
  type PointsOrder,
  type RoleFilter,
  type Volunteer,
  type VolunteerDraft,
  type VolunteerFilters,
  type VolunteersLoad,
} from "./model";
import { RemoveDialog } from "./RemoveDialog";
import { VolunteerDialog } from "./VolunteerDialog";
import styles from "./volunteers.module.css";

export interface VolunteersProps {
  readonly load: VolunteersLoad;
  readonly onReload: () => void;
  readonly onAdd: (draft: VolunteerDraft) => Promise<Outcome>;
  readonly onEdit: (id: string, draft: VolunteerDraft) => Promise<Outcome>;
  readonly onRemove: (ids: readonly string[]) => Promise<Outcome>;
  readonly onExport?: ((format: ExportFormat, filters: VolunteerFilters) => void) | undefined;
}

type Editing =
  | { readonly kind: "none" }
  | { readonly kind: "add" }
  | { readonly kind: "edit"; readonly volunteer: Volunteer }
  | { readonly kind: "remove"; readonly volunteers: readonly Volunteer[] };

const exportLabel: Readonly<Record<ExportFormat, string>> = { csv: "CSV", xlsx: "XLSX", pdf: "PDF" };

const isDivisionFilter = (value: string): value is DivisionFilter =>
  value === "all" || divisions.some((division) => division === value);

const roleOptions: readonly { readonly value: RoleFilter; readonly label: string }[] = [
  { value: "all", label: "All roles" },
  ...roles.map((role) => ({ value: role, label: roleName[role] })),
];

const columns = (order: PointsOrder, onSort: () => void): readonly DataColumn[] => [
  { key: "volunteer", header: "Volunteer", width: "fill" },
  { key: "division", header: "Division", width: "division" },
  { key: "role", header: "Role", width: "role" },
  { key: "points", header: "Points", width: "points", sort: order, onSort },
  { key: "active", header: "Active tasks", width: "count", align: "end" },
  { key: "lastActive", header: "Last active", width: "date" },
  { key: "actions", header: "Actions", width: "actions", align: "end" },
];

interface RowContext {
  readonly top: number;
  readonly today: string;
  readonly now: string;
  readonly onEdit: (volunteer: Volunteer) => void;
  readonly onRemove: (volunteer: Volunteer) => void;
}

const toRow = (volunteer: Volunteer, context: RowContext): DataRow => ({
  id: volunteer.id,
  label: volunteer.name,
  cells: {
    volunteer: (
      <span className={styles["identity"]}>
        <Avatar name={volunteer.name} division={divisionTone[volunteer.division]} />
        <span className={styles["identity-text"]}>
          <Text variant="ui-body-medium" tone="primary" className={styles["cell-text"]}>
            {volunteer.name}
          </Text>
          <Text variant="ui-caption" tone="muted" className={styles["cell-caption"]}>
            {volunteer.email}
          </Text>
        </span>
      </span>
    ),
    division: <DivisionTag division={divisionTone[volunteer.division]} />,
    role: (
      <Text as="span" variant="ui-body" tone="subtle" className={styles["cell-text"]}>
        {roleName[roleOf(volunteer.position)]}
      </Text>
    ),
    points: (
      <span className={styles["points"]}>
        <Text as="span" variant="ui-body-medium" tone="primary" className={styles["cell-text"]}>
          {volunteer.points}
        </Text>
        <Meter
          label={`${volunteer.name} points against the top scorer`}
          value={pointsShare(volunteer.points, context.top)}
          tone={context.top > 0 && volunteer.points === context.top ? "accent" : "neutral"}
        />
      </span>
    ),
    active: (
      <Text as="span" variant="ui-body" tone="secondary" className={styles["cell-text"]}>
        {volunteer.activeTasks}
      </Text>
    ),
    lastActive: (
      <Text as="span" variant="ui-body" tone="subtle" className={styles["cell-text"]}>
        {lastActiveLabel(volunteer.lastActiveAt, context.now, context.today)}
      </Text>
    ),
    actions: (
      <span className={styles["actions"]}>
        <IconButton
          icon="line-pencil"
          label={`Edit ${volunteer.name}`}
          onClick={() => {
            context.onEdit(volunteer);
          }}
        />
        <IconButton
          icon="line-trash"
          label={`Remove ${volunteer.name}`}
          tone="danger"
          onClick={() => {
            context.onRemove(volunteer);
          }}
        />
      </span>
    ),
  },
});

export function Volunteers({ load, onReload, onAdd, onEdit, onRemove, onExport }: VolunteersProps) {
  const [filters, setFilters] = useState<VolunteerFilters>(noFilters);
  const [order, setOrder] = useState<PointsOrder>("descending");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<Editing>({ kind: "none" });

  const all = load.kind === "ready" ? load.volunteers : [];
  const visible = sortByPoints(filterVolunteers(all, filters), order);
  const pages = pageCount(visible.length);
  const current = Math.min(page, pages);
  const shown = pageOf(visible, current);
  const counts = divisionCounts(all);
  const countOf = (count: number) => (load.kind === "ready" ? { count } : {});
  const chosen = all.filter((volunteer) => selected.has(volunteer.id));

  const changeFilters = (next: VolunteerFilters) => {
    setFilters(next);
    setPage(1);
    setSelected(new Set());
  };

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const toggleAll = () => {
    const ids = shown.map((volunteer) => volunteer.id);
    const allShown = ids.every((id) => selected.has(id));
    const next = new Set(selected);
    for (const id of ids) {
      if (allShown) next.delete(id);
      else next.add(id);
    }
    setSelected(next);
  };

  const close = () => {
    setEditing({ kind: "none" });
  };

  const remove = async (ids: readonly string[]): Promise<Outcome> => {
    const outcome = await onRemove(ids);
    if (outcome.ok) {
      const next = new Set(selected);
      for (const id of ids) next.delete(id);
      setSelected(next);
    }
    return outcome;
  };

  const addButton = (
    <Button
      size="compact"
      icon="line-user-plus"
      onClick={() => {
        setEditing({ kind: "add" });
      }}
    >
      Add volunteer
    </Button>
  );

  const state = panelState({
    load,
    visibleCount: visible.length,
    filters,
    onReload,
    onClear: () => {
      changeFilters(noFilters);
    },
    onAdd: () => {
      setEditing({ kind: "add" });
    },
  });

  const table: ReactNode =
    load.kind === "ready" ? (
      <DataTable
        caption="Volunteers"
        columns={columns(order, () => {
          setOrder(order === "descending" ? "ascending" : "descending");
        })}
        rows={shown.map((volunteer) =>
          toRow(volunteer, {
            top: load.topPoints,
            today: load.today,
            now: load.now,
            onEdit: (target) => {
              setEditing({ kind: "edit", volunteer: target });
            },
            onRemove: (target) => {
              setEditing({ kind: "remove", volunteers: [target] });
            },
          }),
        )}
        selection={{ selected, onToggle: toggle, onToggleAll: toggleAll }}
        footer={
          <TableFooter summary={pageSummary(current, visible.length)}>
            <Pagination page={current} pageCount={pages} onPageChange={setPage} />
          </TableFooter>
        }
      />
    ) : null;

  return (
    <fieldset className={styles["page"]}>
      <div className={styles["header"]}>
        <Text as="h1" variant="heading-h2" tone="primary">
          Volunteers
        </Text>
        <div className={styles["header-actions"]}>
          <Button
            size="compact"
            variant="secondary"
            icon="line-download"
            popoverTarget="volunteers-export"
            disabled={onExport === undefined || load.kind !== "ready"}
          >
            Export
          </Button>
          {onExport !== undefined && (
            <Menu id="volunteers-export" label="Export volunteers">
              {exportFormats.map((format) => (
                <MenuItem
                  key={format}
                  onSelect={() => {
                    onExport(format, filters);
                  }}
                >
                  {exportLabel[format]}
                </MenuItem>
              ))}
            </Menu>
          )}
          {addButton}
        </div>
      </div>
      <div className={styles["controls"]}>
        <div className={styles["filters"]}>
          <div className={styles["search"]}>
            <SearchField
              label="Search volunteers by name or email"
              placeholder="Search by name or email"
              value={filters.search}
              onChange={(event) => {
                changeFilters({ ...filters, search: event.currentTarget.value });
              }}
            />
          </div>
          <SegmentedControl
            label="Division"
            name="volunteers-division"
            value={filters.division}
            segments={[
              { value: "all", label: "All", ...countOf(counts.all) },
              ...divisions.map((division) => ({
                value: division,
                label: divisionName[division],
                ...countOf(counts[division]),
              })),
            ]}
            onChange={(value) => {
              if (isDivisionFilter(value)) changeFilters({ ...filters, division: value });
            }}
          />
          <div className={styles["role"]}>
            <Button
              variant="secondary"
              icon="line-chevron-down"
              iconPosition="end"
              popoverTarget="volunteers-role"
            >
              {filters.role === "all" ? "All roles" : roleName[filters.role]}
            </Button>
            <Menu id="volunteers-role" label="Filter by role">
              {roleOptions.map((option) => (
                <MenuItem
                  key={option.value}
                  selected={filters.role === option.value}
                  onSelect={() => {
                    changeFilters({ ...filters, role: option.value });
                  }}
                >
                  {option.label}
                </MenuItem>
              ))}
            </Menu>
          </div>
        </div>
        {chosen.length > 0 && (
          <SelectionBar summary={`${String(chosen.length)} selected`}>
            <Button
              size="compact"
              variant="secondary"
              onClick={() => {
                setSelected(new Set());
              }}
            >
              Clear
            </Button>
            <Button
              size="compact"
              variant="danger"
              onClick={() => {
                setEditing({ kind: "remove", volunteers: chosen });
              }}
            >
              {`Delete ${String(chosen.length)} ${chosen.length === 1 ? "volunteer" : "volunteers"}`}
            </Button>
          </SelectionBar>
        )}
      </div>
      <Panel
        label="Volunteers"
        header={state.kind === "content" ? undefined : <PanelHeader title="Volunteers" />}
        state={state}
      >
        {table}
      </Panel>
      {editing.kind === "add" && (
        <VolunteerDialog mode="add" initial={emptyDraft} onSave={onAdd} onClose={close} />
      )}
      {editing.kind === "edit" && (
        <VolunteerDialog
          mode="edit"
          initial={draftOf(editing.volunteer)}
          onSave={(draft) => onEdit(editing.volunteer.id, draft)}
          onClose={close}
        />
      )}
      {editing.kind === "remove" && (
        <RemoveDialog
          names={editing.volunteers.map((volunteer) => volunteer.name)}
          onConfirm={() => remove(editing.volunteers.map((volunteer) => volunteer.id))}
          onClose={close}
        />
      )}
    </fieldset>
  );
}

interface PanelInput {
  readonly load: VolunteersLoad;
  readonly visibleCount: number;
  readonly filters: VolunteerFilters;
  readonly onReload: () => void;
  readonly onClear: () => void;
  readonly onAdd: () => void;
}

const panelState = ({ load, visibleCount, filters, onReload, onClear, onAdd }: PanelInput): PanelState => {
  switch (load.kind) {
    case "loading":
      return { kind: "loading", layout: "table", count: 4 };
    case "error":
      return {
        kind: "error",
        title: "Couldn't load volunteers",
        body: "Something went wrong while loading. Your data is safe. Try again.",
        action: (
          <Button size="compact" variant="secondary" onClick={onReload}>
            Try again
          </Button>
        ),
      };
    case "ready":
      if (load.volunteers.length === 0)
        return {
          kind: "empty",
          title: "No volunteers yet",
          body: "Add volunteers to assign them to tasks and track their points.",
          icon: "volunteers",
          action: (
            <Button size="compact" variant="secondary" onClick={onAdd}>
              Add volunteer
            </Button>
          ),
        };
      if (visibleCount === 0 && isFiltered(filters))
        return {
          kind: "no-results",
          title: "No volunteers match these filters",
          body: filterSummary(filters),
          action: (
            <Button size="compact" variant="secondary" onClick={onClear}>
              Clear filters
            </Button>
          ),
        };
      return { kind: "content" };
  }
};
