import { RouteSkeleton } from "@/features/loader/RouteSkeleton";

// While the page loads: the skeleton shaped like it (never a bare spinner).
export default function Loading() { return <RouteSkeleton />; }
