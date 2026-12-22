"use client";

// GDS components for server components. gds-react 1.0 ships without
// "use client", so its components cross the server/client line here, as in
// the Digital Service's shell. Namespaced parts (Table.Root…) are re-exported
// one by one, because a server component can't reach into a client module's
// objects.
import { AppShell, Table } from "@open-earth-foundation/gds-react";

export { Alert, Badge, Button, Card, PageHeader } from "@open-earth-foundation/gds-react";

export const AppShellEmpty = AppShell.Empty;
export const TableRoot = Table.Root;
export const TableHead = Table.Head;
export const TableBody = Table.Body;
export const TableRow = Table.Row;
export const TableHeaderCell = Table.HeaderCell;
export const TableCell = Table.Cell;
