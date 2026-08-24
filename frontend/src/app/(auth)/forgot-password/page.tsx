import { Suspense } from "react";

import { AccountRecovery } from "@/components/gui/account-recovery";

export default function Page() {
  return <Suspense fallback={<div className="min-h-screen bg-background" />}><AccountRecovery mode="forgot" /></Suspense>;
}
