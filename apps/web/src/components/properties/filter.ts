export type Property = {
  id: string;
  name: string;
  address: string;
  type: "residential" | "commercial" | "mixed" | "industrial";
  status: "active" | "attention";
  buildings: number;
  units: number;
  occupiedUnits: number;
  openRequests: number;
};

export type PropertyFilter = { search: string; type: string; status: string };

// An empty filter value means "all".
export function filterProperties(
  properties: Property[],
  { search, type, status }: PropertyFilter,
) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return properties.filter((property) => {
    const text = `${property.name} ${property.address}`.toLowerCase();
    return (
      words.every((word) => text.includes(word)) &&
      (!type || property.type === type) &&
      (!status || property.status === status)
    );
  });
}
