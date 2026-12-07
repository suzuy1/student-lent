"use client";

import { Suspense } from "react";
import ProfileView from "@/components/ProfileView";

export default function OwnProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <ProfileView />
    </Suspense>
  );
}