"use client";

import { Building2, Search } from "lucide-react";
import { useState } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { controlClass } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { filterProperties, type Property } from "./filter";

const types: Record<Property["type"], { label: string; header: string }> = {
  residential: { label: "Residential", header: "bg-primary-soft text-primary" },
  commercial: { label: "Commercial", header: "bg-success-soft text-success" },
  mixed: { label: "Mixed use", header: "bg-progress-soft text-progress" },
  industrial: { label: "Industrial", header: "bg-warning-soft text-warning" },
};

const statuses: Record<Property["status"], { label: string; tone: BadgeTone }> =
  {
    active: { label: "Active", tone: "success" },
    attention: { label: "Needs attention", tone: "warning" },
  };

export function PropertyList({ properties }: { properties: Property[] }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const shown = filterProperties(properties, { search, type, status });

  return (
    <>
      <div className="mb-3 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-3 left-3 size-4 text-muted"
            aria-hidden
          />
          <input
            type="search"
            aria-label="Search properties"
            placeholder="Search by name or address"
            className={cn(controlClass, "pl-9")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Filter
          label="Property type"
          value={type}
          onChange={setType}
          options={types}
        />
        <Filter
          label="Status"
          value={status}
          onChange={setStatus}
          options={statuses}
        />
      </div>
      <p className="mb-4 text-muted" role="status">
        {shown.length} of {properties.length} properties
      </p>
      {shown.length === 0 ? (
        <EmptyState title="No property matches">
          Change the search or the filters.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </ul>
      )}
    </>
  );
}

function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Record<string, { label: string }>;
}) {
  return (
    <select
      aria-label={label}
      className={cn(controlClass, "sm:w-44")}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{label}: all</option>
      {Object.entries(options).map(([key, option]) => (
        <option key={key} value={key}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function PropertyCard({ property }: { property: Property }) {
  const type = types[property.type];
  const status = statuses[property.status];
  const occupancy = property.units
    ? Math.round((property.occupiedUnits / property.units) * 100)
    : null;

  return (
    <li className="overflow-hidden rounded-card border border-line bg-surface">
      <div
        className={cn("flex h-24 items-start justify-between p-4", type.header)}
      >
        <Building2 className="size-7" aria-hidden />
        <span className="flex rounded-full ring-2 ring-surface">
          <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      </div>
      <div className="p-5">
        <h2 className="text-base font-semibold">{property.name}</h2>
        <p className="mt-0.5 text-muted">{property.address}</p>
        <p className="mt-2 text-xs text-muted">
          {type.label} · {property.buildings}{" "}
          {property.buildings === 1 ? "building" : "buildings"}
        </p>
        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4">
          <Figure label="Units" value={property.units} />
          <Figure
            label="Occupancy"
            value={occupancy === null ? "None" : `${occupancy}%`}
          />
          <Figure label="Open requests" value={property.openRequests} />
        </dl>
      </div>
    </li>
  );
}

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-base font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
