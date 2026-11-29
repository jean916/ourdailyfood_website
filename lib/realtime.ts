import { supabase } from "@/lib/supabase";

// Listens for changes in the orders table and calls onChange the moment one happens.
// The database security rules still apply: each person only receives the orders they may see.
export function listenToOrders(
  name: string,
  filter: string | null,
  onChange: () => void,
  onLive?: (live: boolean) => void
) {
  const config = {
    event: "*" as const,
    schema: "public",
    table: "orders",
    ...(filter ? { filter } : {}),
  };

  const channel = supabase
    .channel(name)
    .on("postgres_changes", config, () => onChange())
    .subscribe((status) => onLive?.(status === "SUBSCRIBED"));

  return () => {
    supabase.removeChannel(channel);
  };
}
