import { RecipientMissionTrackingView } from "@/components/recipient/recipient-mission-tracking-view";
import { createPageMetadata } from "@/lib/metadata";

type PageProps = {
  params: Promise<{ token: string }>;
};

export async function generateMetadata() {
  return createPageMetadata(
    "Delivery tracking",
    "Follow a SkySend delivery from the public recipient tracking link.",
  );
}

export default async function PublicTrackingPage({ params }: PageProps) {
  const { token } = await params;

  return <RecipientMissionTrackingView token={token} />;
}
