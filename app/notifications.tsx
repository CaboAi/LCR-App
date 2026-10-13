import { Stack, useRouter } from "expo-router";
import NotificationCenter from "../src/components/NotificationCenter";
import { useSession } from "../src/providers/SessionProvider";

export default function NotificationsModal() {
  const router = useRouter();
  const { session, role } = useSession();

  if (!session) return null;

  return (
    <>
      <Stack.Screen options={{ presentation: "modal", headerShown: false }} />
      <NotificationCenter
        userId={session.user.id}
        onClose={() => router.back()}
        onAction={(type) => {
          router.back();
          // Route each notification to a tab the RECEIVING role actually has.
          // Tabs by role: renter = leases/messages (no leads); landlord/agent =
          // leads (no messages); leases exists for every role.
          if (type === "new_message") {
            // Renters have a Messages tab; landlords/agents reach chats via Leads.
            router.push(
              role === "renter" ? "/(tabs)/messages" : "/(tabs)/leads",
            );
          } else if (type === "new_lead") {
            // Landlord/agent-facing events.
            router.push("/(tabs)/leads");
          } else {
            // Renter-facing events (lead_status_update, lease_sent,
            // unknown types -> leases (all roles have it).
            router.push("/(tabs)/leases");
          }
        }}
      />
    </>
  );
}
