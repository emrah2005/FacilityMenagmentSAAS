import type {
  Activity,
  DayVolume,
  PriorityCount,
  Stat,
  WorkOrderRow,
} from "@/components/overview/types";
import type { Property } from "@/components/properties/filter";

// Invented data for the design preview. Real pages never import this file.
export const stats: Stat[] = [
  { label: "Open work orders", value: "24", note: "3 critical" },
  { label: "Resolved this week", value: "31", note: "6 more than last week" },
  { label: "Average response", value: "2 h 10 min", note: "Last 7 days" },
  { label: "Waiting for approval", value: "4", note: "Oldest: 2 days" },
];

export const volume: DayVolume[] = [
  { day: "Mon", received: 7, resolved: 5 },
  { day: "Tue", received: 5, resolved: 6 },
  { day: "Wed", received: 8, resolved: 4 },
  { day: "Thu", received: 4, resolved: 7 },
  { day: "Fri", received: 6, resolved: 5 },
  { day: "Sat", received: 2, resolved: 3 },
  { day: "Sun", received: 1, resolved: 1 },
];

export const priorities: PriorityCount[] = [
  { label: "Critical", count: 3, tone: "danger" },
  { label: "High", count: 6, tone: "warning" },
  { label: "Normal", count: 11, tone: "info" },
  { label: "Low", count: 4, tone: "neutral" },
];

const [critical, high, normal] = priorities;

export const workOrders: WorkOrderRow[] = [
  {
    number: "WO-1048",
    title: "Lift stopped between floors",
    property: "Sample Residence",
    priority: critical,
    status: { label: "In progress", tone: "progress" },
    assignee: "Sample Lift Service",
  },
  {
    number: "WO-1047",
    title: "Water leak in the garage",
    property: "Sample Towers",
    priority: high,
    status: { label: "Assigned", tone: "info" },
    assignee: "Technician One",
  },
  {
    number: "WO-1046",
    title: "Entrance light does not work",
    property: "Sample Residence",
    priority: normal,
    status: { label: "New", tone: "neutral" },
    assignee: null,
  },
  {
    number: "WO-1045",
    title: "Intercom has no sound",
    property: "Sample Court",
    priority: normal,
    status: { label: "Resolved", tone: "success" },
    assignee: "Technician Two",
  },
];

export const activity: Activity[] = [
  {
    id: "1",
    text: "Technician One accepted WO-1047",
    time: "12 minutes ago",
  },
  {
    id: "2",
    text: "A resident of Sample Residence reported WO-1048",
    time: "35 minutes ago",
  },
  { id: "3", text: "Technician Two resolved WO-1045", time: "2 hours ago" },
];

export const properties: Property[] = [
  {
    id: "1",
    name: "Sample Residence",
    address: "Example Street 1, Skopje",
    type: "residential",
    status: "active",
    buildings: 3,
    units: 186,
    occupiedUnits: 175,
    openRequests: 8,
  },
  {
    id: "2",
    name: "Sample Towers",
    address: "Example Street 24, Skopje",
    type: "residential",
    status: "attention",
    buildings: 2,
    units: 120,
    occupiedUnits: 104,
    openRequests: 11,
  },
  {
    id: "3",
    name: "Sample Court",
    address: "Example Street 7, Bitola",
    type: "residential",
    status: "active",
    buildings: 1,
    units: 42,
    occupiedUnits: 40,
    openRequests: 2,
  },
  {
    id: "4",
    name: "Sample Office Centre",
    address: "Example Square 3, Skopje",
    type: "commercial",
    status: "active",
    buildings: 1,
    units: 28,
    occupiedUnits: 21,
    openRequests: 1,
  },
  {
    id: "5",
    name: "Sample Quarter",
    address: "Example Street 15, Tetovo",
    type: "mixed",
    status: "active",
    buildings: 4,
    units: 96,
    occupiedUnits: 88,
    openRequests: 2,
  },
  {
    id: "6",
    name: "Sample Logistics Park",
    address: "Example Road 9, Kumanovo",
    type: "industrial",
    status: "active",
    buildings: 2,
    units: 6,
    occupiedUnits: 6,
    openRequests: 0,
  },
];
