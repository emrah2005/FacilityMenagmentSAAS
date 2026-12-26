import { LatestWorkOrders } from "@/components/overview/latest-work-orders";
import { PriorityBreakdown } from "@/components/overview/priority-breakdown";
import { StatCards } from "@/components/overview/stat-cards";
import { TeamActivity } from "@/components/overview/team-activity";
import { VolumeChart } from "@/components/overview/volume-chart";
import { PageHeader } from "@/components/ui/page-header";
import {
  activity,
  priorities,
  stats,
  volume,
  workOrders,
} from "../sample-data";

export default function OverviewPreview() {
  return (
    <>
      <PageHeader
        title="Overview"
        description="What needs attention at Sample Company"
      />
      <div className="space-y-4">
        <StatCards stats={stats} />
        <div className="grid gap-4 xl:grid-cols-3">
          <div className="grid xl:col-span-2">
            <VolumeChart days={volume} />
          </div>
          <PriorityBreakdown priorities={priorities} />
          <div className="grid min-w-0 xl:col-span-2">
            <LatestWorkOrders rows={workOrders} />
          </div>
          <TeamActivity items={activity} />
        </div>
      </div>
    </>
  );
}
