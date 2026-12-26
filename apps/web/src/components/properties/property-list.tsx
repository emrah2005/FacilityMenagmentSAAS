"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import type { BadgeTone } from "@/components/ui/badge";
import { controlClass } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { staffTexts } from "@/lib/i18n/staff";
import { filterProperties, type Property } from "./filter";
import { PropertyCard } from "./property-card";

// Shows invented data in the design preview, which is only in English.
const t = staffTexts("en");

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
          options={t.properties.types}
        />
        <Filter
          label="Status"
          value={status}
          onChange={setStatus}
          options={Object.fromEntries(
            Object.entries(statuses).map(([key, { label }]) => [key, label]),
          )}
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
            <PropertyCard
              key={property.id}
              property={property}
              summary={`${t.properties.types[property.type]} · ${t.buildings.count(property.buildings)}`}
              badge={statuses[property.status]}
              figures={{
                Units: property.units,
                Occupancy: property.units
                  ? `${Math.round((property.occupiedUnits / property.units) * 100)}%`
                  : "None",
                "Open requests": property.openRequests,
              }}
            />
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
  options: Record<string, string>;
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
          {option}
        </option>
      ))}
    </select>
  );
}
