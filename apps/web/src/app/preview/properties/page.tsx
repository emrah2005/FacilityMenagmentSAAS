import { PropertyList } from "@/components/properties/property-list";
import { PageHeader } from "@/components/ui/page-header";
import { properties } from "../sample-data";

export default function PropertiesPreview() {
  return (
    <>
      <PageHeader
        title="Properties"
        description="Every property your company manages"
      />
      <PropertyList properties={properties} />
    </>
  );
}
