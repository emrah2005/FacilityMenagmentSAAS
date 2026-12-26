import type { BadgeTone } from "@/components/ui/badge";

export type Stat = { label: string; value: string; note: string };

export type DayVolume = { day: string; received: number; resolved: number };

export type PriorityCount = { label: string; count: number; tone: BadgeTone };

export type WorkOrderRow = {
  number: string;
  title: string;
  property: string;
  priority: { label: string; tone: BadgeTone };
  status: { label: string; tone: BadgeTone };
  assignee: string | null;
};

export type Activity = { id: string; text: string; time: string };
